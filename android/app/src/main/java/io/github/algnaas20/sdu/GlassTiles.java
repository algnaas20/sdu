package io.github.algnaas20.sdu;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * The first panel, as on the Samsung: round buttons, six to a page, two small ones above and two below. It serves twice,
 * for the settings used most and, on the remote's source key, for the inputs of the TV.
 */
final class GlassTiles extends GlassScreen {
    private static final double PANEL_X = 492;
    private static final double PANEL_Y = 162;
    private static final double PANEL_WIDTH = 420;
    private static final double PANEL_HEIGHT = 566;
    /** For the next time it opens, which is at once: nothing is asked before it is on the screen. */
    private static final Map<Boolean, List<TvSettings.Setting>> KEPT = new HashMap<>();

    private final boolean sources;
    private List<TvSettings.Setting> tiles = new ArrayList<>();
    private int page;
    private final List<GlassStage.Mark> dots = new ArrayList<>();

    /** What a button of the page is drawn with. */
    private static final class Look {
        GlassStage.Mark glass;
        GlassStage.Mark icon;
        final List<GlassStage.Mark> words = new ArrayList<>();
    }

    private final List<Look> looks = new ArrayList<>();
    private final List<Stop> pills = new ArrayList<>();
    private final List<Stop> tabs = new ArrayList<>();
    private GlassStage.Mark label;
    private GlassStage.Mark value;
    private boolean looking;
    private int writing;

    GlassTiles(GlassMenu menu, boolean sources) {
        super(menu);
        this.sources = sources;
    }

    /** Read before he pressed the key. */
    static void keep(boolean sources, List<TvSettings.Setting> tiles) {
        KEPT.put(sources, tiles);
    }

    static void forget() {
        KEPT.clear();
    }

    @Override
    long restMs() {
        return 20_000;
    }

    @Override
    protected double edge() {
        return PANEL_X;
    }

    private int pages() {
        return Math.max(1, (tiles.size() + 5) / 6);
    }

    @Override
    protected void draw() {
        panel("quick", PANEL_X, PANEL_Y, PANEL_WIDTH, PANEL_HEIGHT);
        body.cut(PANEL_X + 6, PANEL_Y + 6, PANEL_WIDTH - 12, PANEL_HEIGHT - 12);
        List<TvSettings.Setting> known = KEPT.get(sources);
        if (known != null) {
            tiles = known;
        }
        tab("source", 844, sources, () -> menu.go(new GlassTiles(menu, true)));
        tab("settings", 763, !sources, () -> menu.go(new GlassTiles(menu, false)));
        label = GlassStage.shade(glass.line(frame, "", 797, 826, 21, GlassStage.CREAM, 220, false, GlassStage.Side.MIDDLE));
        double end = PANEL_X + PANEL_WIDTH;
        for (TvSettings.Setting pill : menu.settings().pills()) {
            GlassStage.Mark words = glass.line(frame, pill.name, end - 25, 121, 22, GlassStage.CREAM, 250);
            double wide = words.width + 50;
            words.delete();
            glass.picture(frame, "pill", end - wide, 92, wide, 58, 28);
            glass.line(frame, pill.name, end - 25, 121, 22, GlassStage.CREAM, 250);
            Stop stop = new Stop(end - wide, 92, wide, 58);
            stop.ring = "pill";
            stop.press = () -> menu.away(pill);
            pills.add(stop);
            end -= wide + 12;
        }
        turn(0, true);
        if (known == null) {
            look();
        }
    }

    @Override
    protected GlassStage.Mark swelling(Stop stop) {
        int index = stops.indexOf(stop);
        return index >= 0 && index < looks.size() ? looks.get(index).icon : null;
    }

    private void pressed() {
        int index = stops.indexOf(at);
        if (index >= 0 && index < looks.size()) {
            dip(looks.get(index).glass, looks.get(index).icon);
        }
    }

    /** The buttons come up one after the other, once, when the menu opens. */
    @Override
    protected void bloom() {
        Motion.time("bloom", .46, part -> {
            for (int index = 0; index < looks.size(); index++) {
                Look look = looks.get(index);
                double own = Motion.turn(part, index, looks.size(), .72);
                double size = .45 + .55 * Motion.spring(own);
                look.glass.grow(size);
                look.icon.grow(size * (stops.indexOf(at) == index ? SWOLLEN : 1));
                for (GlassStage.Mark mark : look.words) {
                    mark.show(own > .45);
                }
            }
        });
    }

    /** The one that is shown already does nothing. */
    private void tab(String icon, double x, boolean here, Runnable press) {
        glass.picture(frame, "tab", x, 740, 68, 68);
        GlassStage.Mark mark = glass.picture(frame, "icon-" + icon, x + 18, 758, 32, 32);
        Stop stop = new Stop(x, 740, 68, 68);
        stop.ring = "tab";
        if (here) {
            mark.tint(GlassStage.GOLD);
        } else {
            stop.press = press;
        }
        tabs.add(stop);
    }

    private static double column(int index) {
        return index % 2 == 0 ? 802 : 602;
    }

    private static double row(int index) {
        return 242 + index % 6 / 2 * 168;
    }

    private void turn(int to, boolean jump) {
        boolean onward = to > page;
        page = to;
        if (!jump) {
            double from = (glass.rightToLeft() == onward ? -70 : 70);
            Motion.stop("bloom");
            Motion.time("page", .26, part -> {
                if (alive()) {
                    body.light(part * 2);
                    body.shift(from * (1 - Motion.out(part)), 0);
                }
            });
        }
        repaint();
        if (jump) {
            focus(stops.isEmpty() ? tabs.get(sources ? 0 : 1) : stops.get(0), true);
        }
    }

    private void dots() {
        for (GlassStage.Mark dot : dots) {
            dot.delete();
        }
        dots.clear();
        int count = pages();
        for (int index = 0; count > 1 && index < count; index++) {
            dots.add(glass.picture(frame, index == page ? "dot-on" : "dot-off",
                    PANEL_X + PANEL_WIDTH / 2 - 5 + (count - 1) * 9 - index * 18, PANEL_Y + PANEL_HEIGHT - 26, 10, 10));
        }
    }

    /** Buttons of the page with what they stand on now. */
    private void repaint() {
        if (!alive()) {
            return;
        }
        int focused = stops.indexOf(at);
        Motion.stop(mine("dip"));
        body.clear();
        stops.clear();
        looks.clear();
        dots();
        for (int index = page * 6; index < Math.min(tiles.size(), page * 6 + 6); index++) {
            TvSettings.Setting tile = tiles.get(index);
            double x = column(index);
            double y = row(index);
            Look look = new Look();
            looks.add(look);
            look.glass = glass.picture(body, tile.on ? "tile-on" : "tile", x - 42, y - 42, 84, 84);
            int options = tile.options.size();
            boolean several = options > 1 && options < 8;
            GlassStage.Mark icon = glass.picture(body, "icon-" + tile.icon, x - 20, y - 20 - (several ? 5 : 0), 40, 40);
            look.icon = icon;
            icon.tint(tile.on ? 0xFF3C1C12 : tile.enabled ? 0xFFFFFFFF : 0x66FFFFFF);
            for (int dot = 0; several && dot < options; dot++) {
                boolean chosen = tile.options.get(dot).equals(tile.value);
                GlassStage.Mark mark = glass.picture(body, chosen ? "dot-on" : "dot-off",
                        x + (options - 1) * 4.5 - dot * 9 - 3, y + 24, 6, 6);
                look.words.add(mark);
                if (tile.on) {
                    mark.tint(chosen ? 0xFF2A1510 : 0xFF5A3222);
                }
            }
            look.words.add(glass.line(body, tile.name, x, y + 67, 23, tile.enabled ? GlassStage.CREAM : GlassStage.FAINT,
                    196, false, GlassStage.Side.MIDDLE));
            Stop stop = new Stop(x - 46, y - 46, 92, 92);
            stop.ring = "round";
            stop.id = tile.id;
            stop.help = tile.help;
            stop.press = () -> press(tile);
            stops.add(stop);
        }
        if (focused >= 0 && !stops.isEmpty()) {
            at = stops.get(Math.min(focused, stops.size() - 1));
            value();
            swell(at, true);
        }
    }

    private void press(TvSettings.Setting tile) {
        if (tile.kind == TvSettings.Kind.SWITCH || tile.kind == TvSettings.Kind.CHOICE) {
            if (!tile.enabled) {
                refuse(at, tile.why);
                return;
            }
            // Shown at once; the TV is told behind it.
            tile.next();
            repaint();
            pressed();
            writing++;
            menu.work(() -> {
                tile.write();
                menu.post(() -> {
                    if (--writing == 0) {
                        look();
                    }
                });
            });
            return;
        }
        pressed();
        menu.open(tile);
    }

    /** What it is set to, under the name, for the button the remote stands on. */
    private void value() {
        if (value != null) {
            value.delete();
            value = null;
        }
        int index = stops.indexOf(at);
        if (index < 0) {
            return;
        }
        String shown = tiles.get(page * 6 + index).shown;
        if (!shown.isEmpty()) {
            value = glass.line(body, shown, column(index), row(index) + 101, 20, GlassStage.GOLD, 196, false,
                    GlassStage.Side.MIDDLE);
        }
    }

    @Override
    protected void landed(Stop stop) {
        super.landed(stop);
        value();
        boolean first = stop == tabs.get(0) || sources && stop != tabs.get(1);
        glass.write(label, first ? menu.say("المصادر", "Sources") : menu.say("الإعدادات", "Settings"), first ? 878 : 797, 826,
                220, GlassStage.Side.MIDDLE);
    }

    @Override
    void step(int across, int down, int times) {
        if (at == null) {
            return;
        }
        int index = stops.indexOf(at);
        int pill = pills.indexOf(at);
        int tab = tabs.indexOf(at);
        // Further on is to the left in Arabic.
        int on = glass.rightToLeft() ? -across : across;
        if (index >= 0) {
            fromTile(index, on, down, times);
        } else if (pill >= 0) {
            if (down > 0) {
                focus(nearest(stops.subList(0, Math.min(2, stops.size())), at.x + at.width / 2), false);
            } else if (on != 0 && pill + on >= 0 && pill + on < pills.size()) {
                focus(pills.get(pill + on), false);
            }
        } else if (tab >= 0) {
            if (down < 0 && !stops.isEmpty()) {
                focus(nearest(stops.subList((stops.size() - 1) / 2 * 2, stops.size()), at.x + 34), false);
            } else if (on != 0 && tab + on >= 0 && tab + on < tabs.size()) {
                focus(tabs.get(tab + on), false);
            }
        }
    }

    private void fromTile(int index, int on, int down, int times) {
        int next = index + on;
        int last = stops.size() - 1;
        if (on > 0 && index % 2 == 0 && next <= last || on < 0 && index % 2 == 1) {
            focus(stops.get(next), false);
        } else if (on > 0 && page < pages() - 1 && times == 0) {
            turn(page + 1, false);
            focus(stops.get(Math.min(index / 2 * 2, stops.size() - 1)), false);
        } else if (on < 0 && page > 0 && times == 0) {
            turn(page - 1, false);
            focus(stops.get(index / 2 * 2 + 1), false);
        } else if (down < 0) {
            focus(index >= 2 ? stops.get(index - 2) : nearest(pills, at.x + 46), false);
        } else if (down > 0) {
            focus(index + 2 <= last ? stops.get(index + 2) : index / 2 < last / 2 ? stops.get(last) : tabs.get(sources ? 0 : 1),
                    false);
        }
    }

    @Override
    void look() {
        if (looking || writing > 0 || !alive()) {
            return;
        }
        looking = true;
        menu.work(() -> {
            List<TvSettings.Setting> read = sources ? menu.settings().sources() : menu.settings().tiles();
            menu.post(() -> {
                looking = false;
                // Read before his last press: it would jump back under his thumb.
                if (writing > 0) {
                    return;
                }
                KEPT.put(sources, read);
                boolean same = read.size() == tiles.size();
                for (int index = 0; same && index < read.size(); index++) {
                    same = read.get(index).same(tiles.get(index));
                }
                boolean empty = tiles.isEmpty();
                tiles = read;
                if (!alive() || same) {
                    return;
                }
                page = Math.min(page, pages() - 1);
                repaint();
                if (empty && !stops.isEmpty()) {
                    focus(stops.get(0), true);
                    bloom();
                }
            });
        });
    }

    @Override
    void leave() {
        super.leave();
        dots.clear();
        looks.clear();
        pills.clear();
        tabs.clear();
        value = null;
        label = null;
    }
}
