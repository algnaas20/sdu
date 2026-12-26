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

    static void run(String name, double seconds, DoubleConsumer step) {
        run(name, seconds, step, null);
    }

    static void run(String name, double seconds, DoubleConsumer step, Runnable done) {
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
            double left = 1 - part;
            way.step.accept(1 - left * left * left);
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
