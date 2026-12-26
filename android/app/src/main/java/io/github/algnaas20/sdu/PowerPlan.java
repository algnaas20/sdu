package io.github.algnaas20.sdu;

import android.accessibilityservice.AccessibilityService;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.KeyEvent;

import java.util.function.BooleanSupplier;

/**
 * When the TV is turned off without a press of the power key: after hours without the remote ({@link AwayRules}, with a
 * notice in the corner that counts down) and by the sleep timer. The notice looks and says the same as on the Samsung
 * (sdu/watcher/menu/AwayNotice.cs).
 */
final class PowerPlan {
    static final int[] SLEEP_MINUTES = {30, 60, 90, 120};
    private static final int ROOM = 36;
    private static final int WIDTH = 600;
    private static final int HEIGHT = 148;
    private static final int EDGE = 60;
    private static final int BAND = 544;
    private static final int LOOK_MS = 30_000;
    /** Android's own switch-off after hours without a key, on TVs that have it on; moved behind ours as the safety net. */
    private static final String TV_OWN = "attentive_timeout";
    private static final int TV_OWN_MS = 28_800_000;

    private final AccessibilityService service;
    private final BooleanSupplier onSource;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final AwayRules rules = new AwayRules(SystemClock.elapsedRealtime());
    private final Runnable look = this::look;
    private int hours;
    private long sleepAt;
    private int sleepMinutes;
    private int bodyTint = 0xE6FFFFFF;

    private GlassStage glass;
    private GlassStage.Sheet woven;
    private GlassStage.Mark left;
    private boolean shown;
    private long shownUntil;

    private boolean dreaming;
    private final BroadcastReceiver screen = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (Intent.ACTION_DREAMING_STARTED.equals(intent.getAction())
                    || Intent.ACTION_DREAMING_STOPPED.equals(intent.getAction())) {
                dreaming = Intent.ACTION_DREAMING_STARTED.equals(intent.getAction());
                return;
            }
            // Whoever turns it on again is there, and a sleep timer has done its work.
            rules.touched(SystemClock.elapsedRealtime());
            if (Intent.ACTION_SCREEN_OFF.equals(intent.getAction())) {
                sleepAfter(0);
            }
            look();
        }
    };

    PowerPlan(AccessibilityService service, BooleanSupplier onSource) {
        this.service = service;
        this.onSource = onSource;
    }

    void start() {
        IntentFilter power = new IntentFilter(Intent.ACTION_SCREEN_OFF);
        power.addAction(Intent.ACTION_SCREEN_ON);
        power.addAction(Intent.ACTION_DREAMING_STARTED);
        power.addAction(Intent.ACTION_DREAMING_STOPPED);
        service.registerReceiver(screen, power);
        look();
    }

    /** The notice before the TV goes off stands at the corner. */
    boolean noticed() {
        return shown;
    }

    /** The idle card, or another screen saver, is on the screen. */
    boolean dreaming() {
        return dreaming;
    }

    void stop() {
        service.unregisterReceiver(screen);
        main.removeCallbacksAndMessages(null);
        hide();
    }

    void bodyTint(int argb) {
        bodyTint = argb;
    }

    /** After how many hours without a key; 0 is never. */
    void away(int chosen) {
        hours = chosen;
        tvOwn(chosen > 0);
        look();
    }

    private void tvOwn(boolean behindOurs) {
        if (service.checkSelfPermission("android.permission.WRITE_SECURE_SETTINGS") != PackageManager.PERMISSION_GRANTED) {
            return;
        }
        SharedPreferences kept = service.getSharedPreferences("sdu-power", Context.MODE_PRIVATE);
        int now = Settings.Secure.getInt(service.getContentResolver(), TV_OWN, -1);
        if (behindOurs && now > 0 && now < TV_OWN_MS) {
            kept.edit().putInt(TV_OWN, now).commit();
            Settings.Secure.putInt(service.getContentResolver(), TV_OWN, TV_OWN_MS);
        } else if (!behindOurs && kept.contains(TV_OWN)) {
            if (now == TV_OWN_MS) {
                Settings.Secure.putInt(service.getContentResolver(), TV_OWN, kept.getInt(TV_OWN, -1));
            }
            kept.edit().remove(TV_OWN).commit();
        }
    }

    // ---- Sleep timer ------------------------------------------------------------------------------------------------------

    int sleepMinutes() {
        return sleepMinutes;
    }

    void sleepAfter(int minutes) {
        sleepMinutes = minutes;
        sleepAt = minutes == 0 ? 0 : SystemClock.elapsedRealtime() + minutes * 60_000L;
        main.post(look);
    }

    /** Only the TV's own shell may start it anew; where SDU was never allowed there, Android's own question comes. */
    void restart() {
        new Thread(() -> {
            LocalAdb adb = new LocalAdb(service);
            try {
                if (adb.allowed()) {
                    adb.run("reboot", 15000);
                    return;
                }
            } catch (Exception refused) {
                android.util.Log.w("SDU", "Restart: " + refused);
            }
            main.post(() -> service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_POWER_DIALOG));
        }, "sdu-restart").start();
    }

    void turnOff() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_LOCK_SCREEN);
            return;
        }
        // Android 8 lets only its own shell do it.
        new Thread(() -> {
            try {
                LocalAdb adb = new LocalAdb(service);
                if (adb.allowed()) {
                    adb.run("input keyevent " + KeyEvent.KEYCODE_SLEEP, 15000);
                }
            } catch (Exception refused) {
                android.util.Log.w("SDU", "Turn off: " + refused);
            }
        }, "sdu-off").start();
    }

    // ---- Hours without the remote -----------------------------------------------------------------------------------------

    /** Any key of any remote. True when it was only for the notice: the film goes on as it was. */
    boolean touched(int code) {
        boolean counting = rules.counting();
        rules.touched(SystemClock.elapsedRealtime());
        if (!counting) {
            return false;
        }
        main.post(look);
        switch (code) {
            case KeyEvent.KEYCODE_BACK:
            case KeyEvent.KEYCODE_ESCAPE:
            case KeyEvent.KEYCODE_ENTER:
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_DPAD_UP:
            case KeyEvent.KEYCODE_DPAD_DOWN:
            case KeyEvent.KEYCODE_DPAD_LEFT:
            case KeyEvent.KEYCODE_DPAD_RIGHT:
                return true;
            default:
                return false;
        }
    }

    private void look() {
        main.removeCallbacks(look);
        long now = SystemClock.elapsedRealtime();
        boolean on = service.getSystemService(PowerManager.class).isInteractive();
        if (!on) {
            rules.touched(now);
        }
        switch (rules.pass(now, hours, onSource.getAsBoolean())) {
            case SHOW:
                show(now + AwayRules.NOTICE_MS);
                break;
            case HIDE:
                hide();
                break;
            case OFF:
                hide();
                turnOff();
                break;
            default:
                break;
        }
        if (sleepAt > 0 && now >= sleepAt) {
            sleepAt = 0;
            sleepMinutes = 0;
            if (on) {
                turnOff();
            }
        }
        long next = rules.counting() ? 500 : LOOK_MS;
        main.postDelayed(look, sleepAt > 0 ? Math.max(100, Math.min(next, sleepAt - now)) : next);
    }

    private void draw() {
        android.content.res.Configuration tv = service.getResources().getConfiguration();
        boolean rightToLeft = tv.getLayoutDirection() == android.view.View.LAYOUT_DIRECTION_RTL;
        boolean arabic = "ar".equals(tv.getLocales().get(0).getLanguage());
        glass = new GlassStage(service, "SDU away", rightToLeft, 1920 - EDGE - WIDTH - ROOM, EDGE - ROOM, WIDTH + ROOM * 2,
                HEIGHT + ROOM * 2);
        GlassStage.Sheet stage = glass.stage;
        double end = ROOM + WIDTH - 28;
        stage.light(0);
        // Rarely seen: read now, and let go when it leaves.
        glass.picture(stage, "away-body", 0, 0, WIDTH + ROOM * 2, HEIGHT + ROOM * 2).tint(bodyTint);
        glass.picture(stage, "away-light", ROOM, ROOM, WIDTH, HEIGHT);
        glass.picture(stage, "tile", end - 68, ROOM + 22, 68, 68);
        glass.picture(stage, "icon-sleep", end - 52, ROOM + 38, 36, 36);
        glass.line(stage, arabic ? "للحين معنا؟" : "Still watching?", end - 88, ROOM + 40, 30, GlassStage.CREAM, 330, true,
                GlassStage.Side.START);
        glass.line(stage, arabic ? "الشاشة بتنطفي وترتاح. اضغط أي زر وكمّل" : "The TV is about to rest. Press any key",
                end - 88, ROOM + 80, 21, GlassStage.SOFT, 352);
        left = glass.line(stage, "0:00", ROOM + 78, ROOM + 58, 42, GlassStage.GOLD, 130, false, GlassStage.Side.MIDDLE);
        glass.picture(stage, "away-weave-dim", ROOM + 28, ROOM + 110, BAND, 20);
        woven = glass.sheet(stage);
        glass.picture(woven, "away-weave", ROOM + 28, ROOM + 110, BAND, 20);
    }

    private void show(long until) {
        if (shown) {
            return;
        }
        draw();
        shownUntil = until;
        tell();
        if (!glass.show()) {
            // Without a notice to be seen the TV is not turned off under anybody's eyes.
            rules.touched(SystemClock.elapsedRealtime() + 1);
            return;
        }
        shown = true;
        GlassStage notice = glass;
        Motion.run(notice.fade, .35, notice.stage::light);
        main.postDelayed(this::count, 200);
    }

    private void count() {
        if (shown) {
            tell();
            main.postDelayed(this::count, 200);
        }
    }

    private void tell() {
        double rest = Math.max(0, (shownUntil - SystemClock.elapsedRealtime()) / 1000.0);
        int seconds = (int) Math.ceil(rest);
        String text = seconds / 60 + ":" + (seconds % 60 < 10 ? "0" : "") + seconds % 60;
        if (!text.equals(left.text)) {
            glass.write(left, text, ROOM + 78, ROOM + 58, 130, GlassStage.Side.MIDDLE);
        }
        double wide = Math.round(BAND * rest * 1000 / AwayRules.NOTICE_MS);
        woven.cut(ROOM + 28 + BAND - wide, ROOM + 110, wide, 20);
    }

    private void hide() {
        if (!shown) {
            return;
        }
        shown = false;
        GlassStage gone = glass;
        double from = gone.stage.light();
        Motion.run(gone.fade, .2, part -> gone.stage.light(from * (1 - part)), () -> {
            gone.hide();
            GlassStage.dropPictures();
        });
    }

    /** For a trial from the PC: as if nobody had touched the remote until these seconds before the notice. */
    void pretend(int secondsBefore) {
        rules.touched(SystemClock.elapsedRealtime() - AwayRules.limit(Math.max(1, hours), onSource.getAsBoolean())
                + secondsBefore * 1000L);
        look();
        main.postDelayed(look, secondsBefore * 1000L + 50);
    }
}
