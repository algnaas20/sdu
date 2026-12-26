package io.github.algnaas20.sdu;

import java.util.ArrayList;
import java.util.List;

/** One panel of SDU's settings menu: what it shows, where the remote stands, and the small bubble that explains it. */
abstract class GlassScreen {
    static final int WIDTH = 930;
    static final int HEIGHT = 846;

    /** Where a held arrow has got to; true when it did something here. */
    interface Turn {
        boolean by(int across, int times);
    }

    /** One place the focus can stand on. */
    static final class Stop {
        double x;
        double y;
        double width;
        double height;
        String ring = "row";
        String id = "";
        String help = "";
        Runnable press;
        Turn turn;
        /** The row or button it belongs to. */
        Object of;

        Stop(double x, double y, double width, double height) {
            this.x = x;
            this.y = y;
            this.width = width;
            this.height = height;
        }
    }

    protected final GlassMenu menu;
    protected final GlassStage glass;
    protected final List<Stop> stops = new ArrayList<>();
    protected Stop at;
    protected GlassStage.Sheet frame;
    protected GlassStage.Sheet body;
    protected GlassStage.Sheet over;
    private final String mine = getClass().getSimpleName() + System.identityHashCode(this);
    private GlassStage.Mark ring;
    private String ringKind = "";
    private final double[] stand = new double[4];
    private GlassStage.Sheet bubble;
    private String bubbleFor = "";
    /** How far what lies on the panel is still from its place. */
    protected double aside;
    protected static final double SWOLLEN = 1.16;
    private GlassStage.Mark[] swollen = {};
    private int asked;

    GlassScreen(GlassMenu menu) {
        this.menu = menu;
        glass = menu.glass();
    }

    long restMs() {
        return 60_000;
    }

    protected abstract void draw();

    /** Reads the values again; called every other second while it is on top. */
    void look() {}

    abstract void step(int across, int down, int times);

    void enter() {
        if (at != null && at.press != null) {
            at.press.run();
        }
    }

    /** The left end of the panel, where the bubble with the explanation starts. */
    protected abstract double edge();

    protected boolean alive() {
        return frame != null;
    }

    private GlassStage.Sheet whole(GlassStage.Sheet over) {
        GlassStage.Sheet sheet = glass.sheet(over);
        sheet.cut(0, 0, WIDTH, HEIGHT);
        return sheet;
    }

    /** 1 further in, -1 back again, 0 with the menu itself. */
    void arrive(int way) {
        if (frame == null) {
            frame = whole(glass.stage);
            body = whole(frame);
            over = whole(frame);
            draw();
        }
        frame.light(1);
        if (way == 0) {
            bloom();
            return;
        }
        // Further in comes from the side the arrow points to, back again from the other.
        double from = (glass.rightToLeft() ? -54 : 54) * way;
        Motion.time(mine("arrive"), .24, part -> {
            if (alive()) {
                frame.light(part * 2.2);
                aside = from * (1 - Motion.out(part));
                body.shift(aside, body.offsetY);
                over.shift(aside, over.offsetY);
            }
        });
        look();
    }

    /** The first moment of the menu. */
    protected void bloom() {}

    /** Something lies over it; it waits as it is. */
    void rest() {
        hideBubble();
        Motion.stop(mine("arrive"));
        if (frame != null) {
            frame.light(0);
        }
    }

    void leave() {
        hideBubble();
        Motion.stop("arrive" + mine);
        Motion.stop("ring" + mine);
        Motion.stop("scroll" + mine);
        Motion.stop("ground" + mine);
        Motion.stop("swell" + mine);
        Motion.stop("dip" + mine);
        if (frame != null) {
            frame.delete();
        }
        frame = null;
        body = null;
        over = null;
        ring = null;
        stops.clear();
        at = null;
    }

    protected String mine(String way) {
        return way + mine;
    }

    // ---- The mark of the remote: a ring of light that goes from place to place -----------------------------------------

    private static int corner(String ring) {
        switch (ring) {
            case "round": return 62;
            case "tab": return 50;
            case "pill": return 45;
            default: return 38;
        }
    }

    protected double offsetY(Stop stop) {
        return 0;
    }

    protected void focus(Stop stop, boolean jump) {
        if (stop == null || !alive()) {
            return;
        }
        boolean same = at == stop;
        at = stop;
        boolean there = jump;
        if (ring == null || !ringKind.equals(stop.ring)) {
            if (ring != null) {
                ring.delete();
            }
            ringKind = stop.ring;
            ring = glass.placed(over, "ring-" + ringKind, 0, 0, 104, 104, corner(ringKind));
            there |= stand[2] == 0;
        }
        double[] from = stand.clone();
        double[] goal = {stop.x, stop.y + offsetY(stop), stop.width, stop.height};
        java.util.function.DoubleConsumer put = part -> {
            if (ring == null) {
                return;
            }
            for (int index = 0; index < 4; index++) {
                stand[index] = from[index] + (goal[index] - from[index]) * part;
            }
            ring.resize(stand[2] + 32, stand[3] + 32);
            ring.moveTo(glass.across(stand[0], stand[2]) - 16, stand[1] - 16);
        };
        if (there) {
            Motion.stop(mine("ring"));
            put.accept(1);
        } else {
            Motion.run(mine("ring"), .16, put);
        }
        if (!same || jump) {
            landed(stop);
        }
    }

    /** What swells while the remote stands on a stop: its icon. */
    protected GlassStage.Mark swelling(Stop stop) {
        return null;
    }

    private boolean isSwollen(GlassStage.Mark mark) {
        return swollen.length > 0 && swollen[0] == mark;
    }

    protected void swell(Stop stop, boolean jump) {
        GlassStage.Mark next = swelling(stop);
        GlassStage.Mark before = swollen.length == 0 || swollen[0] == next ? null : swollen[0];
        swollen = next == null ? new GlassStage.Mark[0] : new GlassStage.Mark[] {next};
        if (jump) {
            if (before != null) {
                before.grow(1);
            }
            if (next != null) {
                next.grow(SWOLLEN);
            }
            return;
        }
        double from = next == null ? 1 : next.grown();
        double back = before == null ? 1 : before.grown();
        Motion.time(mine("swell"), .3, part -> {
            if (next != null) {
                next.grow(from + (SWOLLEN - from) * Motion.spring(part));
            }
            if (before != null) {
                before.grow(back + (1 - back) * Motion.out(part));
            }
        });
    }

    /** Pressed: it gives way for a moment. */
    protected void dip(GlassStage.Mark... marks) {
        Motion.stop(mine("swell"));
        Motion.time(mine("dip"), .26, part -> {
            double now = part * 1.6;
            double given = 1 - .18 * Motion.swing(Math.min(1, now)) + .05 * Motion.swing(Math.max(0, now - .6));
            for (GlassStage.Mark mark : marks) {
                mark.grow((isSwollen(mark) ? SWOLLEN : 1) * given);
            }
        }, () -> {
            for (GlassStage.Mark mark : marks) {
                mark.grow(isSwollen(mark) ? SWOLLEN : 1);
            }
        });
    }

    protected void landed(Stop stop) {
        swell(stop, false);
        hideBubble();
        int turn = ++asked;
        if (!stop.help.isEmpty()) {
            menu.later(450, () -> {
                if (turn == asked && menu.top(this) && at == stop) {
                    showBubble(stop, stop.help);
                }
            });
        }
    }

    /** Why it cannot be changed now. */
    protected void refuse(Stop stop, String why) {
        asked++;
        showBubble(stop, why.isEmpty()
                ? menu.say("غير متاح الحين مع اللي معروض على الشاشة.", "Not available with what is on the screen now.") : why);
    }

    protected void hideBubble() {
        asked++;
        if (bubble != null) {
            bubble.delete();
        }
        bubble = null;
        bubbleFor = "";
    }

    private void showBubble(Stop stop, String text) {
        if (bubbleFor.equals(text) || !alive()) {
            return;
        }
        if (bubble != null) {
            bubble.delete();
        }
        bubbleFor = text;
        bubble = whole(frame);
        double wide = 344;
        double x = edge() - 14 - wide;
        GlassStage.Mark back = glass.picture(bubble, "bubble", x, 0, wide, 100, 30);
        back.tint(0xE6FFFFFF);
        GlassStage.Mark words = glass.paragraph(bubble, text, x + 24, 0, wide - 48, 23, GlassStage.CREAM);
        double high = words.height + 40;
        double y = Math.max(8, Math.min(HEIGHT - high - 8, stop.y + offsetY(stop) + stop.height / 2 - high / 2));
        back.resize(wide, high);
        back.moveTo(back.x, y);
        words.moveTo(words.x, y + 20);
        GlassStage.Sheet shown = bubble;
        Motion.run(mine("bubble"), .14, shown::light);
    }

    /** Glass of the panel: its brown body, let through as much as the owner likes, and the light on its edge. */
    protected void panel(String kind, double x, double y, double wide, double high) {
        glass.picture(frame, kind + "-body", x - 36, y - 36, wide + 72, high + 72).tint(menu.bodyTint());
        glass.picture(frame, kind + "-light", x, y, wide, high);
    }

    protected static Stop nearest(List<Stop> stops, double x) {
        Stop best = null;
        for (Stop stop : stops) {
            if (best == null || Math.abs(stop.x + stop.width / 2 - x) < Math.abs(best.x + best.width / 2 - x)) {
                best = stop;
            }
        }
        return best;
    }
}
