package io.github.algnaas20.sdu;

import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.os.SystemClock;
import android.view.KeyEvent;

import java.util.ArrayList;
import java.util.List;

/**
 * SDU's own menu on the remote's Settings and source keys, over whatever is playing, in the look of the one on the
 * Samsung (sdu/watcher/menu/SettingsMenu.cs). The keys come from {@link KeyService}; the TV is asked and told on a
 * thread of its own, never on the one that draws.
 */
final class GlassMenu {
    private static final int HOLD_MS = 420;
    private static final int AGAIN_MS = 75;
    private static final int TOP = 234;

    private final Context context;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final PowerPlan power;
    private final List<GlassScreen> open = new ArrayList<>();
    private Handler worker;
    private GlassStage glass;
    private TvSettings settings;
    private boolean arabic;
    private int bodyTint = 0xE6FFFFFF;
    private boolean shown;
    private boolean sources;
    private long touched;
    private int seconds;
    private int held;
    private int turn;
    private SettingsSkin skin;

    GlassMenu(Context context, PowerPlan power) {
        this.context = context;
        this.power = power;
    }

    /** Goes before the TV's own pages, so that they are never seen in another look. */
    void skin(SettingsSkin glassForPages) {
        skin = glassForPages;
    }

    void bodyTint(int argb) {
        bodyTint = argb;
    }

    int bodyTint() {
        return bodyTint;
    }

    GlassStage glass() {
        return glass;
    }

    TvSettings settings() {
        return settings;
    }

    boolean shown() {
        return shown;
    }

    String say(String ar, String en) {
        return arabic ? ar : en;
    }

    // ---- Threads ----------------------------------------------------------------------------------------------------------

    void work(Runnable job) {
        worker.post(() -> {
            try {
                job.run();
            } catch (RuntimeException refused) {
                android.util.Log.w("SDU", "Menu", refused);
            }
        });
    }

    void post(Runnable job) {
        main.post(job);
    }

    void later(long ms, Runnable job) {
        main.postDelayed(job, ms);
    }

    // ---- A page of the TV's own, drawn anew (SettingsSkin): the keys are not ours then. ------------------------------------

    private boolean reflecting;
    /** SDU's own menu is open over the page. */
    private boolean veiled;
    /** The TV's own pages he came through, by their titles. */
    private final List<String> trail = new ArrayList<>();

    void veil(boolean behind) {
        veiled = behind;
        if (shown) {
            GlassStage panel = glass;
            double from = panel.stage.light();
            Motion.run(panel.fade, .16, part -> panel.stage.light(from + ((behind ? 0 : 1) - from) * part));
        }
    }

    /** The TV's keyboard is up from here on: the panel stands above it, as if it came out from behind. */
    void above(int keyboard) {
        prepare();
        int top = keyboard < 1080 ? 20 : TOP;
        glass.softenBottom(keyboard < 1080 ? 90 : 0);
        glass.window(glass.rightToLeft() ? 930 : 60, top, GlassScreen.WIDTH, Math.min(GlassScreen.HEIGHT, keyboard - top));
    }

    void reflect(String title, List<List<TvSettings.Setting>> groups, TvSettings.Setting focus, boolean same) {
        prepare();
        reflecting = true;
        if (!shown) {
            clear();
            glass.stage.light(0);
            if (!glass.show()) {
                return;
            }
            shown = true;
            GlassStage panel = glass;
            Motion.run(panel.fade, .2, part -> panel.stage.light(veiled ? 0 : part));
        }
        GlassScreen top = open.isEmpty() ? null : open.get(open.size() - 1);
        if (same && top instanceof GlassList) {
            ((GlassList) top).reflect(groups, focus);
            return;
        }
        clear();
        GlassList page = new GlassList(this, title == null ? say("تأكيد", "Please confirm") : title, groups, focus);
        open.add(page);
        // Back on a page he came through: it comes from the other side.
        int known = trail.indexOf(title);
        if (known >= 0) {
            trail.subList(known, trail.size()).clear();
        }
        trail.add(title);
        page.arrive(known >= 0 ? -1 : 1);
    }

    // ---- Opening and closing ----------------------------------------------------------------------------------------------

    /** The language is the TV's own, as is what it says of its settings. */
    private void prepare() {
        android.content.res.Configuration tv = context.getResources().getConfiguration();
        boolean rightToLeft = tv.getLayoutDirection() == android.view.View.LAYOUT_DIRECTION_RTL;
        boolean ar = "ar".equals(tv.getLocales().get(0).getLanguage());
        if (glass != null && ar == arabic && rightToLeft == glass.rightToLeft()) {
            return;
        }
        if (glass != null) {
            // He chose another language: what stands there in the old one goes, or its window would stay for good.
            clear();
            trail.clear();
            main.removeCallbacksAndMessages(null);
            Motion.stop(glass.fade);
            glass.hide();
            shown = false;
        }
        arabic = ar;
        glass = new GlassStage(context, "SDU menu", rightToLeft, rightToLeft ? 930 : 60, TOP, GlassScreen.WIDTH,
                GlassScreen.HEIGHT);
        settings = new TvSettings(context, arabic, power);
        GlassTiles.forget();
        GlassList.forget();
        if (worker == null) {
            HandlerThread thread = new HandlerThread("glass-work");
            thread.start();
            worker = new Handler(thread.getLooper());
        }
    }

    /** What the first panels show is read before the key is pressed for the first time. */
    void warm() {
        prepare();
        work(() -> {
            List<TvSettings.Setting> tiles = settings.tiles();
            List<TvSettings.Setting> plugs = settings.sources();
            post(() -> {
                GlassTiles.keep(false, tiles);
                GlassTiles.keep(true, plugs);
            });
        });
    }

    /** One of the two keys: opens its panel, goes over to it, or closes the menu when it is there already. */
    void toggle(boolean wantsSources) {
        if (shown && sources == wantsSources) {
            close(null);
            return;
        }
        prepare();
        clear();
        sources = wantsSources;
        touched = SystemClock.uptimeMillis();
        double from = shown ? glass.stage.light() : 0;
        if (!shown) {
            glass.stage.light(0);
            if (!glass.show()) {
                return;
            }
            shown = true;
            if (skin != null) {
                skin.veil(true);
            }
            main.postDelayed(this::second, 1000);
        }
        GlassScreen first = new GlassTiles(this, wantsSources);
        open.add(first);
        first.arrive(0);
        first.look();
        Motion.run(glass.fade, .2, part -> glass.stage.light(from + (1 - from) * part));
    }

    private void second() {
        if (!shown) {
            return;
        }
        if (open.isEmpty() || SystemClock.uptimeMillis() - touched > open.get(open.size() - 1).restMs()) {
            close(null);
            return;
        }
        if (++seconds % 2 == 0) {
            open.get(open.size() - 1).look();
        }
        main.postDelayed(this::second, 1000);
    }

    private void clear() {
        for (GlassScreen screen : open) {
            screen.leave();
        }
        open.clear();
    }

    void close(Runnable after) {
        if (shown) {
            shown = false;
            held = 0;
            trail.clear();
            if (skin != null) {
                skin.veil(false);
            }
            main.removeCallbacksAndMessages(null);
            double from = glass.stage.light();
            Motion.run(glass.fade, .12, part -> glass.stage.light(from * (1 - part)), () -> {
                if (!shown) {
                    clear();
                    glass.hide();
                    GlassStage.dropPictures();
                }
            });
        }
        if (after != null) {
            after.run();
        }
    }

    void go(GlassScreen screen) {
        open.get(open.size() - 1).rest();
        open.add(screen);
        screen.arrive(1);
    }

    void back() {
        if (open.size() < 2) {
            close(null);
            return;
        }
        open.remove(open.size() - 1).leave();
        open.get(open.size() - 1).arrive(-1);
    }

    boolean top(GlassScreen screen) {
        return shown && !open.isEmpty() && open.get(open.size() - 1) == screen;
    }

    // ---- What an entry leads to -------------------------------------------------------------------------------------------

    void open(TvSettings.Setting setting) {
        switch (setting.kind) {
            case PAGE:
                go(new GlassList(this, setting.page, setting.name));
                break;
            case AWAY:
                away(setting);
                break;
            case RUN:
                run(setting);
                break;
            default:
                break;
        }
    }

    /** Something of the TV's own: a page, an app, an input. */
    void away(TvSettings.Setting setting) {
        close(() -> {
            ComponentName page = setting.away.getComponent();
            if (skin != null && page != null && SettingsSkin.knows(page.getPackageName())) {
                skin.expect(page.getPackageName().equals("com.android.tv.settings"));
            }
            try {
                if (setting.served) {
                    context.startService(setting.away);
                } else {
                    context.startActivity(setting.away);
                }
            } catch (ActivityNotFoundException | SecurityException | IllegalStateException refused) {
                android.util.Log.w("SDU", "Menu: " + refused);
            }
        });
    }

    private void run(TvSettings.Setting setting) {
        close(() -> {
            if (setting.run != null) {
                setting.run.run();
                return;
            }
            try {
                setting.press.send(context, 0, new Intent().addFlags(Intent.FLAG_RECEIVER_FOREGROUND));
            } catch (PendingIntent.CanceledException gone) {
                android.util.Log.w("SDU", "Menu: " + gone);
            }
        });
    }

    // ---- Keys -------------------------------------------------------------------------------------------------------------

    /** The keys it needs while it is open; all others go on to the app. */
    boolean takes(int code) {
        if (!shown || reflecting) {
            return false;
        }
        switch (code) {
            case KeyEvent.KEYCODE_BACK:
            case KeyEvent.KEYCODE_ESCAPE:
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_ENTER:
            case KeyEvent.KEYCODE_NUMPAD_ENTER:
            case KeyEvent.KEYCODE_DPAD_LEFT:
            case KeyEvent.KEYCODE_DPAD_RIGHT:
            case KeyEvent.KEYCODE_DPAD_UP:
            case KeyEvent.KEYCODE_DPAD_DOWN:
                return true;
            case KeyEvent.KEYCODE_HOME:
                main.post(() -> close(null));
                return false;
            default:
                return false;
        }
    }

    void down(int code) {
        if (!shown) {
            return;
        }
        touched = SystemClock.uptimeMillis();
        switch (code) {
            case KeyEvent.KEYCODE_BACK:
            case KeyEvent.KEYCODE_ESCAPE:
                back();
                break;
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_ENTER:
            case KeyEvent.KEYCODE_NUMPAD_ENTER:
                if (!open.isEmpty()) {
                    open.get(open.size() - 1).enter();
                }
                break;
            case KeyEvent.KEYCODE_DPAD_LEFT:
                move(code, -1, 0);
                break;
            case KeyEvent.KEYCODE_DPAD_RIGHT:
                move(code, 1, 0);
                break;
            case KeyEvent.KEYCODE_DPAD_UP:
                move(code, 0, -1);
                break;
            case KeyEvent.KEYCODE_DPAD_DOWN:
                move(code, 0, 1);
                break;
            default:
                break;
        }
    }

    void up(int code) {
        if (held == code) {
            held = 0;
        }
    }

    /** Android does not repeat a held key for a filter. */
    private void move(int code, int across, int down) {
        held = code;
        int mine = ++turn;
        step(across, down, 0);
        main.postDelayed(() -> again(code, across, down, mine, 1), HOLD_MS);
    }

    private void again(int code, int across, int down, int mine, int times) {
        if (held != code || mine != turn || !shown || times > 400) {
            return;
        }
        touched = SystemClock.uptimeMillis();
        step(across, down, times);
        main.postDelayed(() -> again(code, across, down, mine, times + 1), AGAIN_MS);
    }

    private void step(int across, int down, int times) {
        if (!open.isEmpty()) {
            open.get(open.size() - 1).step(across, down, times);
        }
    }
}
