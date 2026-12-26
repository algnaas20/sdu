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

    /** With a way: further in or back again; without one the whole menu is coming up. */
    void arrive(boolean way) {
        if (frame == null) {
            frame = whole(glass.stage);
            body = whole(frame);
            over = whole(frame);
            draw();
        }
        frame.light(1);
        if (way) {
            Motion.run("arrive", .17, part -> {
                if (frame != null) {
                    frame.light(part);
                }
            });
            look();
        }
    }

    /** Something lies over it; it waits as it is. */
    void rest() {
        hideBubble();
        if (frame != null) {
            frame.light(0);
        }
    }

    void leave() {
        hideBubble();
        Motion.stop("ring" + mine);
        Motion.stop("scroll" + mine);
        Motion.stop("ground" + mine);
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

    protected void landed(Stop stop) {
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
        Motion.run("bubble", .14, shown::light);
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
