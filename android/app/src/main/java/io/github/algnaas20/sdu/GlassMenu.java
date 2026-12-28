package io.github.algnaas20.sdu;

import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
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
    /** A page of the TV's own that takes this long gets a word. */
    private static final int SLOW_MS = 700;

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
    /** Told where the light went on a page of the TV's own. */
    private java.util.function.Consumer<TvSettings.Setting> follower;
    /** A page of the TV's own was asked for from here: this menu waits under it, as he left it. */
    private boolean leading;
    private boolean stashed;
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

    void follow(java.util.function.Consumer<TvSettings.Setting> told) {
        follower = told;
    }

    void stood(TvSettings.Setting row) {
        if (follower != null) {
            follower.accept(row);
        }
    }

    /** The first of the TV's own pages, seen from here: further back is SDU's menu. */
    boolean atFirst() {
        return trail.size() < 2;
    }

    /** Up and down on a page of the TV's own: the light goes at once, the page is told of it. */
    boolean walks(int code) {
        return reflecting && shown && !veiled && !open.isEmpty()
                && (code == KeyEvent.KEYCODE_DPAD_UP || code == KeyEvent.KEYCODE_DPAD_DOWN);
    }

    /** The page of the TV's own is on the screen in the place of this menu, which waits as he left it. */
    void stash() {
        if (!leading || !shown) {
            return;
        }
        leading = false;
        stashed = true;
        shown = false;
        main.removeCallbacksAndMessages(null);
        // The title that stood in for the page until it came.
        if (open.size() > 1) {
            open.remove(open.size() - 1).leave();
        }
        glass.stage.light(0);
        glass.hide();
        if (skin != null) {
            skin.veil(false);
        }
    }

    boolean stashed() {
        return stashed;
    }

    /** Back from the TV's own pages: the same list, at the same entry. */
    void unstash() {
        if (!stashed) {
            return;
        }
        stashed = false;
        skin.ready();
        if (open.isEmpty() || !glass.show()) {
            forget();
            return;
        }
        shown = true;
        touched = SystemClock.uptimeMillis();
        glass.stage.light(1);
        main.postDelayed(this::second, 1000);
        open.get(open.size() - 1).arrive(-1);
    }

    /** He went on to something else from there. */
    void forget() {
        if (leading) {
            leading = false;
            skin.abandon();
        }
        if (stashed) {
            stashed = false;
            clear();
        }
    }

    boolean leading() {
        return leading;
    }

    /** The TV's own page did not come, or nothing on it can be read. */
    void failed() {
        if (!leading) {
            return;
        }
        leading = false;
        skin.abandon();
        GlassScreen top = open.isEmpty() ? null : open.get(open.size() - 1);
        if (shown && top instanceof GlassList) {
            ((GlassList) top).reflect(List.of(List.of(new TvSettings.Setting("failed",
                    say("شاشتك ما فتحت هالصفحة. ارجع وجرّب غيرها.", "The TV did not open this page. Go back and try another."),
                    TvSettings.Kind.NOTE))), null);
        }
    }

    /** The page he asked for went on to another app, which is what he sees now. */
    void leave() {
        leading = false;
        close(null);
    }

    /** A window of TCL's own, as one more page of this menu. */
    void lead(Intent window) {
        TvSettings.Setting setting = new TvSettings.Setting("window", say("وضع الصورة", "Picture mode"), TvSettings.Kind.AWAY);
        setting.away = window;
        setting.served = true;
        away(setting);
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
        settings = new TvSettings(context, arabic, power, skin);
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
        forget();
        clear();
        sources = wantsSources;
        touched = SystemClock.uptimeMillis();
        double from = shown ? glass.stage.light() : 0;
        if (!shown) {
            glass.stage.light(0);
            if (skin != null) {
                skin.look();
                skin.ready();
            }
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
        // A page of the TV's was on its way: it is sent away again, and the glass that waited for it goes.
        boolean asked = leading;
        leading = false;
        if (shown) {
            shown = false;
            held = 0;
            trail.clear();
            if (skin != null) {
                skin.veil(false);
                skin.done();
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
        if (asked) {
            skin.abandon();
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
        if (leading) {
            // Before the page has come: it is sent away again.
            leading = false;
            skin.abandon();
        }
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
        if (skin != null && setting.inside() && shown) {
            // Its title is there at once; the page comes in under it, in the same place (SettingsSkin).
            GlassList page = new GlassList(this, setting.name, new ArrayList<>(), null);
            go(page);
            leading = true;
            main.postDelayed(() -> {
                if (leading && top(page)) {
                    page.reflect(List.of(List.of(new TvSettings.Setting("wait", say("لحظة…", "One moment…"),
                            TvSettings.Kind.NOTE))), null);
                }
            }, SLOW_MS);
            start(setting);
            return;
        }
        close(() -> start(setting));
    }

    private void start(TvSettings.Setting setting) {
        ComponentName page = setting.away.getComponent();
        if (skin != null && page != null && SettingsSkin.knows(page.getPackageName())) {
            // Home first as it is: it stays in sight while the TV's page works out of sight.
            if (!skin.wantsHome()) {
                skin.expect(null, setting);
                launch(setting, page);
                return;
            }
            work(() -> {
                Bitmap home = HomePicture.of(context);
                post(() -> {
                    skin.expect(home, setting);
                    launch(setting, page);
                });
            });
            return;
        }
        launch(setting, page);
    }

    private void launch(TvSettings.Setting setting, ComponentName page) {
        try {
            if (setting.served) {
                context.startService(setting.away);
            } else {
                // Always this page alone: back from it is back here, not to a page somebody left open days ago.
                context.startActivity(new Intent(setting.away).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                        | (page != null && SettingsSkin.knows(page.getPackageName()) ? Intent.FLAG_ACTIVITY_CLEAR_TASK : 0)));
            }
        } catch (ActivityNotFoundException | SecurityException | IllegalStateException refused) {
            android.util.Log.w("SDU", "Menu: " + refused);
        }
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
                main.post(() -> {
                    forget();
                    close(null);
                });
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

    /** One step up or down for a key that the page behind gets as well, and repeats. */
    void nudge(int code) {
        if (shown) {
            touched = SystemClock.uptimeMillis();
            step(0, code == KeyEvent.KEYCODE_DPAD_DOWN ? 1 : -1, 0);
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
