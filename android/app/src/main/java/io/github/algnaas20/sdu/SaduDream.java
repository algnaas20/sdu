package io.github.algnaas20.sdu;

import android.content.Context;
import android.graphics.Color;
import android.os.Handler;
import android.os.Looper;
import android.service.dreams.DreamService;
import android.widget.FrameLayout;

import java.util.Random;

/**
 * SDU's idle screen as Android's own screen saver: the system starts it over any app after the owner's minutes, never
 * during a video, and any key ends it and returns that app.
 *
 * It holds no web page. A second page beside Home's ended the whole app on the TCL G10 when Home came back (SIGTRAP in
 * RenderThread, four times on 2026-12-24), and cost a modest TV a screen of graphics memory. The card is drawn here
 * from what Home's page left behind (IdleFeed), and only moved after that.
 */
public final class SaduDream extends DreamService {
    static final String PREFS = "sdu-idle";
    static final String FEED = "feed";
    private static final int EDGE = 24;
    /** One pixel five times a second, as on the Samsung (useIdleDrift.ts): it looks like gliding from the sofa. */
    private static final int STEP_MS = 200;
    private static final int LEAST_WAY = 260;
    private static final int MINUTE_MS = 60000;
    private static final int ASK_EVERY_MINUTES = 10;

    /** Over SDU itself, not over another app: nobody is watching anything. */
    private static volatile boolean overHome;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Random random = new Random();
    private IdleCard card;
    private String shown = "";
    private float unit = 1;
    private int minutes;
    private double x;
    private double y;
    private double toX;
    private double toY;

    static boolean restsOverHome() {
        return overHome;
    }

    private final Runnable step = new Runnable() {
        @Override
        public void run() {
            double way = Math.hypot(toX - x, toY - y);
            if (way < 1.001) {
                x = toX;
                y = toY;
                choosePlace();
            } else {
                x += (toX - x) / way;
                y += (toY - y) / way;
            }
            card.setTranslationX(Math.round(x * unit));
            card.setTranslationY(Math.round(y * unit));
            handler.postDelayed(this, STEP_MS);
        }
    };

    private final Runnable minute = new Runnable() {
        @Override
        public void run() {
            refresh();
            long now = System.currentTimeMillis();
            boolean live = new IdleFeed(shown).live(now);
            if (live || minutes % ASK_EVERY_MINUTES == 0) {
                MainActivity.askForIdleFeed();
            }
            minutes++;
            handler.postDelayed(this, MINUTE_MS - now % MINUTE_MS + 50);
        }
    };

    private void refresh() {
        shown = getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(FEED, "{}");
        IdleFeed feed = new IdleFeed(shown);
        card.setAlpha(feed.calm(System.currentTimeMillis()) ? IdleCard.CALM : IdleCard.LIGHT);
        card.show(feed);
    }

    @Override
    public void onAttachedToWindow() {
        super.onAttachedToWindow();
        overHome = MainActivity.wasOnScreen();
        setInteractive(false);
        setFullscreen(true);
        unit = getResources().getDisplayMetrics().widthPixels / 1920f;
        card = new IdleCard(this, unit);
        FrameLayout screen = new FrameLayout(this);
        screen.setBackgroundColor(Color.BLACK);
        screen.addView(card, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT));
        setContentView(screen);
        minute.run();
        choosePlace();
        x = toX;
        y = toY;
        choosePlace();
        step.run();
    }

    /** A random place, far enough from here that no pixel keeps the same light for long. */
    private void choosePlace() {
        int roomX = 1920 - IdleCard.WIDTH - 2 * EDGE;
        int roomY = 1080 - card.cardHeight() - 2 * EDGE;
        for (int attempt = 0; attempt < 12; attempt++) {
            toX = EDGE + random.nextInt(roomX);
            toY = EDGE + random.nextInt(roomY);
            if (Math.hypot(toX - x, toY - y) >= LEAST_WAY) {
                return;
            }
        }
    }

    @Override
    public void onDetachedFromWindow() {
        handler.removeCallbacksAndMessages(null);
        overHome = false;
        super.onDetachedFromWindow();
    }
}
