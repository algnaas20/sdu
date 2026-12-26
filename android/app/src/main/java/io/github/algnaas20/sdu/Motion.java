package io.github.algnaas20.sdu;

import android.os.SystemClock;
import android.view.Choreographer;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.DoubleConsumer;

/** What moves on SDU's glass: each thing once, a new way for it starts where the old one was. Main thread only. */
final class Motion {
    private static final class Way {
        double length;
        long since;
        DoubleConsumer step;
        Runnable done;
    }

    private static final Map<String, Way> WAYS = new LinkedHashMap<>();
    private static boolean running;
    private static final Choreographer.FrameCallback FRAME = nanos -> frame();

    private Motion() {}

    /** Quick at first and soft at the end: the way of everything that only goes somewhere. */
    static double out(double part) {
        double left = 1 - part;
        return 1 - left * left * left;
    }

    /** A little too far and back: for what comes up or is pressed. */
    static double spring(double part) {
        double left = part - 1;
        double over = 1.5;
        return 1 + (over + 1) * left * left * left + over * left * left;
    }

    /** There and back. */
    static double swing(double part) {
        return Math.sin(Math.PI * part);
    }

    static double within(double part) {
        return Math.max(0, Math.min(1, part));
    }

    /** One after the other: the part of its own way the thing at this place has gone. */
    static double turn(double part, int place, int count, double overlap) {
        double share = 1 / (1 + (count - 1) * (1 - overlap));
        return within((part - place * share * (1 - overlap)) / share);
    }

    static void run(String name, double seconds, DoubleConsumer step) {
        run(name, seconds, step, null);
    }

    static void run(String name, double seconds, DoubleConsumer step, Runnable done) {
        time(name, seconds, part -> step.accept(out(part)), done);
    }

    static void time(String name, double seconds, DoubleConsumer step) {
        time(name, seconds, step, null);
    }

    /** The same with the time itself, for a way that is not walked evenly. */
    static void time(String name, double seconds, DoubleConsumer step, Runnable done) {
        Way way = new Way();
        way.length = seconds;
        way.since = SystemClock.uptimeMillis();
        way.step = step;
        way.done = done;
        WAYS.put(name, way);
        step.accept(0);
        if (!running) {
            running = true;
            Choreographer.getInstance().postFrameCallback(FRAME);
        }
    }

    static void stop(String name) {
        WAYS.remove(name);
    }

    private static void frame() {
        for (Map.Entry<String, Way> entry : new ArrayList<>(WAYS.entrySet())) {
            Way way = entry.getValue();
            if (WAYS.get(entry.getKey()) != way) {
                continue;
            }
            double part = Math.min(1, (SystemClock.uptimeMillis() - way.since) / 1000.0 / way.length);
            way.step.accept(part);
            if (part >= 1 && WAYS.get(entry.getKey()) == way) {
                WAYS.remove(entry.getKey());
                if (way.done != null) {
                    way.done.run();
                }
            }
        }
        running = !WAYS.isEmpty();
        if (running) {
            Choreographer.getInstance().postFrameCallback(FRAME);
        }
    }
}
