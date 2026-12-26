package io.github.algnaas20.sdu;

/**
 * Nobody has touched the remote for hours: a notice counts down over whatever is playing, any key sends it away, and
 * without one the TV is turned off. A source (HDMI) may be a console, whose pad is no key of the remote: it waits two
 * hours more. The same rules as on the Samsung (sdu/watcher/SaduAway.cs), which can also see a picture stand still.
 */
final class AwayRules {
    static final long NOTICE_MS = 120_000;
    private static final long HOUR_MS = 3_600_000;
    private static final long SOURCE_MS = 2 * HOUR_MS;
    /** Before the TV's own switch-off, which is moved to eight hours as the safety net. */
    private static final long LATEST_MS = 27_000_000;

    enum Step { NONE, SHOW, HIDE, OFF }

    private long lastKey;
    private long shownAt = -1;

    AwayRules(long now) {
        lastKey = now;
    }

    boolean counting() {
        return shownAt >= 0;
    }

    /** A key, or a screen that was dark: whoever turns it on is there. */
    void touched(long now) {
        lastKey = now;
    }

    static long limit(int hours, boolean source) {
        long limit = hours * HOUR_MS;
        return source ? Math.max(limit, Math.min(limit + SOURCE_MS, LATEST_MS)) : limit;
    }

    Step pass(long now, int hours, boolean source) {
        if (counting()) {
            if (hours <= 0 || lastKey > shownAt) {
                shownAt = -1;
                return Step.HIDE;
            }
            if (now - shownAt < NOTICE_MS) {
                return Step.NONE;
            }
            shownAt = -1;
            lastKey = now;
            return Step.OFF;
        }
        if (hours <= 0 || now - lastKey < limit(hours, source)) {
            return Step.NONE;
        }
        shownAt = now;
        return Step.SHOW;
    }
}
