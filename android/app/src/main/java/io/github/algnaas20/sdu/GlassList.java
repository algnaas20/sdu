package io.github.algnaas20.sdu;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** The tall panel, as on the Samsung: a title, the weave, and a list that glides under them. */
final class GlassList extends GlassScreen {
    private static final double PANEL_X = 388;
    private static final double PANEL_Y = 18;
    private static final double PANEL_WIDTH = 525;
    private static final double PANEL_HEIGHT = 704;
    private static final double LIST_TOP = 134;
    private static final double LIST_HEIGHT = 574;
    private static final double CARD_X = PANEL_X + 24;
    private static final double CARD_WIDTH = PANEL_WIDTH - 48;
    private static final double TEXT_X = CARD_X + CARD_WIDTH - 24;
    private static final double END_X = CARD_X + 22;
    private static final double BAR_LENGTH = CARD_WIDTH - 150;
    private static final Map<String, List<List<TvSettings.Setting>>> KEPT = new HashMap<>();

    private static final class Row {
        TvSettings.Setting setting;
        Stop stop;
        double y;
        double height;
        final List<GlassStage.Mark> marks = new ArrayList<>();
        double value;
        /** How far its bar or its switch is drawn now, and what moves on it. */
        double drawn;
        GlassStage.Mark icon;
        GlassStage.Mark lit;
        GlassStage.Mark knob;
        GlassStage.Mark dark;
    }

    private final String id;
    private final String title;
    private final boolean root;
    private List<List<TvSettings.Setting>> groups = new ArrayList<>();
    private final List<Row> rows = new ArrayList<>();
    private double tall;
    private double scroll;
    private GlassStage.Mark ground;
    private GlassStage.Mark thumb;
    /** Where the lit ground lies now: top and height. */
    private double groundY;
    private double groundHeight;
    private boolean looking;
    private int writing;
    /** On a page of the TV's own: the row the remote stands on there. */
    private TvSettings.Setting reflected;
    /** Where the row lay when the light was sent to it. */
    private double aim;

    GlassList(GlassMenu menu, String id, String title) {
        super(menu);
        this.id = id;
        this.title = title;
        root = id.equals(TvSettings.ROOT);
    }

    /** A page of the TV's own: what it says and where the remote stands comes from there, step by step. */
    GlassList(GlassMenu menu, String title, List<List<TvSettings.Setting>> groups, TvSettings.Setting focus) {
        super(menu);
        id = "";
        root = false;
        this.title = title;
        this.groups = groups;
        reflected = focus;
    }

    /** The page moved on. What stays on it stays where it was, and the light goes from the old place to the new one. */
    void reflect(List<List<TvSettings.Setting>> next, TvSettings.Setting focus) {
        reflected = focus;
        if (fits(next)) {
            renew(next);
        } else {
            double shift = 0;
            List<Row> before = new ArrayList<>(rows);
            groups = next;
            lay("", null);
            for (Row now : rows) {
                for (Row was : before) {
                    if (now.setting.id.equals(was.setting.id) && now.setting.kind == was.setting.kind) {
                        shift = now.y - was.y;
                        before.clear();
                        break;
                    }
                }
                if (before.isEmpty()) {
                    break;
                }
            }
            move(shift);
        }
        for (Row row : rows) {
            if (row.setting.id.equals(focus == null ? null : focus.id) && row.stop != null && row.setting.kind == focus.kind) {
                if (at != row.stop || Math.abs(aim - row.y) > .5) {
                    stand(row.stop, false);
                }
                return;
            }
        }
    }

    /** The whole sheet lies this much lower now; the eye is to see nothing of it. */
    private void move(double shift) {
        Motion.stop(mine("scroll"));
        Motion.stop(mine("ground"));
        scroll += shift;
        groundY += shift;
        body.shift(aside, LIST_TOP + 6 - scroll);
        if (ground != null) {
            ground.moveTo(ground.x, groundY);
        }
    }

    /** On a page of the TV's own: the row the light is on. */
    TvSettings.Setting standsOn() {
        return at == null ? null : ((Row) at.of).setting;
    }

    /** Another language, or the menu starts anew. */
    static void forget() {
        KEPT.clear();
    }

    @Override
    protected double edge() {
        return PANEL_X;
    }

    @Override
    protected void draw() {
        panel("list", PANEL_X, PANEL_Y, PANEL_WIDTH, PANEL_HEIGHT);
        double x = PANEL_X + PANEL_WIDTH - 28;
        if (!root) {
            glass.picture(frame, "back", x - 52, PANEL_Y + 22, 52, 52);
            glass.picture(frame, glass.backward(), x - 40, PANEL_Y + 34, 28, 28);
            x -= 68;
        }
        glass.line(frame, title, x, PANEL_Y + 47, root ? 35 : 30, GlassStage.CREAM, x - PANEL_X - 40, true,
                GlassStage.Side.START);
        glass.picture(frame, "weave", PANEL_X + (PANEL_WIDTH - 440) / 2, PANEL_Y + 82, 440, 24);
        body.cut(PANEL_X + 6, LIST_TOP, PANEL_WIDTH - 12, LIST_HEIGHT);
        // The first thing on the sheet, so that it lies under all words.
        ground = glass.placed(body, "plate", 0, 0, 100, 60, 24);
        ground.show(false);
        if (!id.isEmpty()) {
            List<List<TvSettings.Setting>> known = KEPT.get(id);
            if (known != null) {
                groups = known;
            }
        }
        lay(reflected == null ? "" : reflected.id, true);
        look();
    }

    @Override
    protected GlassStage.Mark swelling(Stop stop) {
        Row row = stop == null ? null : (Row) stop.of;
        return row == null ? null : row.icon != null ? row.icon
                : row.setting.kind == TvSettings.Kind.SLIDER ? row.marks.get(3) : null;
    }

    @Override
    protected double offsetY(Stop stop) {
        return LIST_TOP + 6 - scroll;
    }

    /** Brings the row into view, then sends the ring to where it will be. */
    private void stand(Stop stop, boolean jump) {
        aim = stop.y;
        double room = stop == stops.get(stops.size() - 1) ? 14 : stop == stops.get(0) ? 200 : 70;
        double top = stop.y - room;
        double end = stop.y + stop.height + room;
        double most = Math.max(0, tall - LIST_HEIGHT + 12);
        double goal = Math.max(0, Math.min(most,
                top < scroll ? top : end > scroll + LIST_HEIGHT - 12 ? end - LIST_HEIGHT + 12 : scroll));
        double from = -body.offsetY + LIST_TOP + 6;
        scroll = goal;
        java.util.function.DoubleConsumer roll = part -> {
            if (!alive()) {
                return;
            }
            double now = from + (goal - from) * part;
            body.shift(aside, LIST_TOP + 6 - now);
            if (thumb != null && most > 0) {
                thumb.moveTo(thumb.x, LIST_TOP + 10 + (LIST_HEIGHT - 20 - thumb.height) * now / most);
            }
        };
        if (jump || from == goal) {
            Motion.stop(mine("scroll"));
            roll.accept(1);
        } else {
            Motion.run(mine("scroll"), .16, roll);
        }
        double wasY = groundY;
        double wasHeight = groundHeight;
        ground.show(true);
        java.util.function.DoubleConsumer lie = part -> {
            if (!alive() || ground == null) {
                return;
            }
            groundY = wasY + (stop.y - wasY) * part;
            groundHeight = wasHeight + (stop.height - wasHeight) * part;
            ground.resize(stop.width, groundHeight);
            ground.moveTo(glass.across(stop.x, stop.width), groundY);
        };
        if (jump || wasHeight == 0) {
            Motion.stop(mine("ground"));
            lie.accept(1);
        } else {
            Motion.run(mine("ground"), .16, lie);
        }
        focus(stop, jump);
    }

    private double heightOf(TvSettings.Setting setting) {
        switch (setting.kind) {
            case SLIDER: return 118;
            case SWITCH: return 84;
            case CHOICE: return 80;
            case HEAD: return 58;
            case NOTE:
                GlassStage.Mark words = glass.paragraph(body, setting.name, 0, 0, CARD_WIDTH - 48, 22, GlassStage.SOFT);
                words.delete();
                return words.height + 40;
            default: return setting.shown.isEmpty() ? 84 : 112;
        }
    }

    private static boolean stands(TvSettings.Setting setting) {
        return setting.kind != TvSettings.Kind.NOTE && setting.kind != TvSettings.Kind.HEAD;
    }

    /** Without a jump nobody is sent anywhere: the caller knows where the remote stands. */
    private void lay(String focus, Boolean jump) {
        while (body.marks.size() > 1) {
            body.marks.remove(body.marks.size() - 1);
        }
        rows.clear();
        stops.clear();
        double y = 0;
        for (List<TvSettings.Setting> group : groups) {
            double start = y;
            GlassStage.Mark card = root ? null : glass.picture(body, "card", CARD_X, y, CARD_WIDTH, 80, 25);
            for (TvSettings.Setting setting : group) {
                Row row = new Row();
                row.setting = setting;
                row.y = y;
                row.height = root ? 80 : heightOf(setting);
                if (stands(setting)) {
                    row.stop = new Stop(CARD_X, y, CARD_WIDTH, row.height);
                    row.stop.id = setting.id;
                    row.stop.help = setting.help;
                    row.stop.of = row;
                    row.stop.press = () -> press(row);
                    if (setting.kind == TvSettings.Kind.SLIDER) {
                        row.stop.turn = (across, times) -> slide(row, across, times);
                    }
                    stops.add(row.stop);
                }
                if (!root && setting != group.get(0)) {
                    glass.picture(body, "line", CARD_X + 18, y, CARD_WIDTH - 36, 2);
                }
                paint(row);
                rows.add(row);
                y += row.height;
            }
            if (card != null) {
                card.resize(CARD_WIDTH, y - start);
                y += 16;
            }
        }
        tall = root ? y : y - 16;
        if (thumb != null) {
            thumb.delete();
            thumb = null;
        }
        if (tall > LIST_HEIGHT - 12) {
            thumb = glass.picture(over, "thumb", PANEL_X + 11, LIST_TOP + 10, 6,
                    Math.max(40, (LIST_HEIGHT - 20) * LIST_HEIGHT / tall), 3);
        }
        if (stops.isEmpty()) {
            at = null;
            ground.show(false);
            return;
        }
        if (jump == null) {
            return;
        }
        Stop goal = stops.get(0);
        boolean only = true;
        for (Row row : rows) {
            only &= !stands(row.setting) || row.setting.kind == TvSettings.Kind.CHOICE;
        }
        for (Row row : rows) {
            // A page that is one choice opens on what is chosen.
            if (row.stop != null && (focus.isEmpty() ? only && row.setting.on : focus.equals(row.stop.id))) {
                goal = row.stop;
                break;
            }
        }
        stand(goal, jump);
    }

    private void paint(Row row) {
        for (GlassStage.Mark mark : row.marks) {
            mark.delete();
        }
        row.marks.clear();
        TvSettings.Setting setting = row.setting;
        double middle = row.y + row.height / 2;
        int tone = setting.enabled ? GlassStage.CREAM : GlassStage.FAINT;
        int gold = setting.enabled ? GlassStage.GOLD : GlassStage.FAINT;
        int white = setting.enabled ? 0xFFFFFFFF : 0x59FFFFFF;
        List<GlassStage.Mark> marks = row.marks;
        if (root) {
            marks.add(glass.picture(body, "back", TEXT_X - 46, row.y + 14, 52, 52));
            row.icon = glass.picture(body, "icon-" + setting.icon, TEXT_X - 36, row.y + 24, 32, 32);
            marks.add(row.icon);
            marks.add(glass.line(body, setting.name, TEXT_X - 62, middle, 27, tone, 310));
            marks.add(setting.kind == TvSettings.Kind.AWAY && !setting.inside() ? glass.picture(body, "arrow-away", END_X + 1, middle - 13, 26, 26)
                    : glass.picture(body, glass.onward(), END_X, middle - 14, 28, 28));
            return;
        }
        switch (setting.kind) {
            case SLIDER:
                marks.add(glass.line(body, setting.name, TEXT_X, row.y + 38, 26, tone, CARD_WIDTH - 60));
                row.value = setting.number;
                marks.add(glass.placed(body, "track", bar(0), row.y + 80, BAR_LENGTH, 8, 3));
                marks.add(glass.placed(body, "fill", bar(0), row.y + 80, 8, 8, 3));
                marks.add(glass.placed(body, "knob", bar(0), row.y + 66, 36, 36, 0));
                marks.add(glass.line(body, setting.shown, END_X, row.y + 84, 24, gold, 90, false, GlassStage.Side.END));
                for (int part = 1; part < 4; part++) {
                    marks.get(part).tint(white);
                }
                measure(row, true);
                if (row.stop == at) {
                    marks.get(3).grow(SWOLLEN);
                }
                return;
            case NOTE:
                marks.add(glass.paragraph(body, setting.name, CARD_X + 24, row.y + 20, CARD_WIDTH - 48, 22, GlassStage.SOFT));
                return;
            case HEAD:
                marks.add(glass.line(body, setting.name, TEXT_X, middle + 4, 22, GlassStage.GOLD, CARD_WIDTH - 48));
                return;
            default:
                break;
        }
        boolean two = row.height > 100;
        double room = CARD_WIDTH - 46 - (setting.kind == TvSettings.Kind.SWITCH ? 92 : 46);
        marks.add(glass.line(body, setting.name, TEXT_X, two ? row.y + 39 : middle, 26, tone, room));
        if (two) {
            marks.add(glass.line(body, setting.shown, TEXT_X, row.y + 77, 22, gold, room));
        }
        switch (setting.kind) {
            case SWITCH:
                marks.add(glass.picture(body, "switch-track", END_X, middle - 20, 72, 40));
                row.lit = glass.picture(body, "switch-lit", END_X, middle - 20, 72, 40);
                double left = glass.across(END_X, 72);
                row.knob = glass.placed(body, "switch-knob", left + 3, middle - 17, 34, 34, 0);
                row.dark = glass.placed(body, "switch-knob-lit", left + 3, middle - 17, 34, 34, 0);
                marks.add(row.lit);
                marks.add(row.knob);
                marks.add(row.dark);
                turn(row, setting.on ? 1 : 0);
                return;
            case CHOICE:
                marks.add(glass.picture(body, setting.on ? "choice-on" : "choice-off", END_X, middle - 17, 34, 34));
                return;
            case FACTS:
                return;
            default:
                GlassStage.Mark arrow = glass.picture(body, setting.kind == TvSettings.Kind.AWAY && !setting.inside() ? "arrow-away" : glass.onward(),
                        END_X, middle - 14, 28, 28);
                arrow.tint(white);
                marks.add(arrow);
        }
    }

    /** The switch on its way: the knob glides, the light comes up under it, and the knob turns dark on the light. */
    private void turn(Row row, double part) {
        row.drawn = part;
        double seen = row.setting.enabled ? 255 : 102;
        double light = Motion.within(part);
        double left = glass.across(END_X, 72) + 3 + 32 * part;
        row.knob.moveTo(left, row.knob.y);
        row.dark.moveTo(left, row.dark.y);
        row.lit.tint((int) (light * seen) << 24 | 0xFFFFFF);
        row.knob.tint((int) ((1 - light) * seen) << 24 | 0xFFFFFF);
        row.dark.tint((int) (light * seen) << 24 | 0xFFFFFF);
    }

    private void flip(Row row) {
        double from = row.drawn;
        double to = row.setting.on ? 1 : 0;
        Motion.time(mine("switch"), .26, part -> turn(row, from + (to - from) * Motion.spring(part)));
    }

    // ---- The bar runs from left to right in every language: the right arrow is more. --------------------------------------

    private double bar(double part) {
        return glass.across(END_X + 100, BAR_LENGTH) + part * BAR_LENGTH;
    }

    private void measure(Row row, boolean jump) {
        TvSettings.Setting setting = row.setting;
        double part = setting.max > setting.min
                ? Math.max(0, Math.min(1, (row.value - setting.min) / (setting.max - setting.min))) : 0;
        double from = row.drawn;
        List<GlassStage.Mark> marks = new ArrayList<>(row.marks);
        java.util.function.DoubleConsumer lie = way -> {
            row.drawn = from + (part - from) * way;
            marks.get(2).resize(Math.max(8, row.drawn * BAR_LENGTH), 8);
            marks.get(3).moveTo(bar(row.drawn) - 18, marks.get(3).y);
        };
        if (jump) {
            Motion.stop(mine("bar"));
            lie.accept(1);
        } else {
            Motion.run(mine("bar"), .12, lie);
        }
    }

    private boolean slide(Row row, int across, int times) {
        TvSettings.Setting setting = row.setting;
        if (!setting.enabled) {
            if (times == 0) {
                refuse(row.stop, setting.why);
            }
            return true;
        }
        double next = Math.max(setting.min, Math.min(setting.max, row.value + across * (times > 10 ? 2 : 1)));
        if (next == row.value) {
            return true;
        }
        row.value = next;
        setting.number = next;
        setting.shown = String.valueOf((int) next);
        measure(row, false);
        glass.write(row.marks.get(4), setting.shown, END_X, row.y + 84, 90, GlassStage.Side.END);
        hideBubble();
        send(setting);
        return true;
    }

    /** A held arrow asks for more than the TV can follow: while one is on its way, only the newest value goes after it. */
    private void send(TvSettings.Setting setting) {
        if (setting.waiting) {
            return;
        }
        setting.waiting = true;
        writing++;
        menu.work(() -> {
            setting.waiting = false;
            setting.write();
            menu.later(setting.settles, () -> {
                if (--writing == 0) {
                    look();
                }
            });
        });
    }

    /** The one just chosen comes up out of its ring. */
    private void pop(Row row) {
        GlassStage.Mark mark = row.marks.get(row.marks.size() - 1);
        Motion.time(mine("pop"), .3, part -> mark.grow(.4 + .6 * Motion.spring(part)));
    }

    private void press(Row row) {
        TvSettings.Setting setting = row.setting;
        if (!setting.enabled) {
            refuse(row.stop, setting.why);
            return;
        }
        if (setting.kind == TvSettings.Kind.SWITCH || setting.kind == TvSettings.Kind.CHOICE) {
            if (setting.kind == TvSettings.Kind.CHOICE && setting.on) {
                return;
            }
            setting.next();
            for (Row other : rows) {
                if (other != row && setting.on && setting.kind == TvSettings.Kind.CHOICE
                        && other.setting.kind == TvSettings.Kind.CHOICE && other.setting.group.equals(setting.group)
                        && other.setting.on) {
                    other.setting.on = false;
                    paint(other);
                }
            }
            if (row.knob != null) {
                flip(row);
            } else {
                paint(row);
                pop(row);
            }
            send(setting);
            return;
        }
        menu.open(setting);
    }

    @Override
    void step(int across, int down, int times) {
        if (at == null) {
            if (across != 0 && times == 0 && (across > 0) == glass.rightToLeft()) {
                menu.back();
            }
            return;
        }
        if (across != 0) {
            if (at.turn != null && at.turn.by(across, times) || times > 0) {
                return;
            }
            if ((across < 0) == glass.rightToLeft()) {
                TvSettings.Setting further = ((Row) at.of).setting;
                if (further.kind == TvSettings.Kind.PAGE && !id.isEmpty()
                        || further.kind == TvSettings.Kind.AWAY && further.inside()) {
                    at.press.run();
                }
            } else {
                menu.back();
            }
            return;
        }
        int next = stops.indexOf(at) + down;
        if (next >= 0 && next < stops.size()) {
            stand(stops.get(next), false);
            if (id.isEmpty()) {
                menu.stood(((Row) at.of).setting);
            }
        }
    }

    @Override
    void look() {
        if (looking || writing > 0 || !alive() || id.isEmpty()) {
            return;
        }
        looking = true;
        menu.work(() -> {
            List<List<TvSettings.Setting>> read = menu.settings().page(id);
            menu.post(() -> {
                looking = false;
                if (writing > 0) {
                    return;
                }
                KEPT.put(id, read);
                if (!alive()) {
                    return;
                }
                if (fits(read)) {
                    renew(read);
                    return;
                }
                String focus = at == null ? "" : at.id;
                boolean empty = rows.isEmpty();
                groups = read;
                lay(focus, empty);
            });
        });
    }

    private void renew(List<List<TvSettings.Setting>> read) {
        int index = 0;
        for (List<TvSettings.Setting> group : read) {
            for (TvSettings.Setting setting : group) {
                Row row = rows.get(index++);
                TvSettings.Setting was = row.setting;
                row.setting = setting;
                if (row.stop != null) {
                    row.stop.help = setting.help;
                }
                if (setting.same(was)) {
                    continue;
                }
                boolean alike = setting.name.equals(was.name) && setting.enabled == was.enabled;
                if (row.knob != null && alike) {
                    if (setting.on != was.on) {
                        flip(row);
                    }
                } else if (setting.kind == TvSettings.Kind.SLIDER && alike && setting.max == was.max) {
                    // The TV's own page moved it: the knob goes along.
                    row.value = setting.number;
                    measure(row, false);
                    glass.write(row.marks.get(4), setting.shown, END_X, row.y + 84, 90, GlassStage.Side.END);
                } else {
                    paint(row);
                }
            }
        }
        groups = read;
    }

    /** The same rows at the same places: only what changed is painted again. */
    private boolean fits(List<List<TvSettings.Setting>> read) {
        if (read.size() != groups.size() || rows.isEmpty()) {
            return false;
        }
        int index = 0;
        for (int group = 0; group < read.size(); group++) {
            if (read.get(group).size() != groups.get(group).size()) {
                return false;
            }
            for (TvSettings.Setting setting : read.get(group)) {
                Row row = rows.get(index++);
                if (!setting.id.equals(row.setting.id) || setting.kind != row.setting.kind
                        || !root && setting.shown.isEmpty() != row.setting.shown.isEmpty()) {
                    return false;
                }
            }
        }
        return true;
    }

    @Override
    void leave() {
        super.leave();
        rows.clear();
        thumb = null;
        ground = null;
        groundHeight = 0;
    }
}
