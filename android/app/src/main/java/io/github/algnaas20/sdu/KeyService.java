package io.github.algnaas20.sdu;

import android.accessibilityservice.AccessibilityService;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.os.FileObserver;
import android.os.Handler;
import android.os.Looper;
import android.view.KeyEvent;
import android.view.accessibility.AccessibilityEvent;

import java.io.File;
import java.io.FileDescriptor;
import java.io.PrintWriter;
import java.util.HashSet;
import java.util.Set;

/**
 * Hears the remote before the TV does and shows SDU's glass over every app: the settings menu on the Settings key, the
 * sources on the source key, the volume, and the notice before the TV is turned off because nobody is there. On the
 * maker's own Home the keys stay the maker's. Everything it does not need goes on to the app untouched, and nothing of
 * what is pressed is kept.
 */
public final class KeyService extends AccessibilityService {
    /** The remote's settings key: Android's own, TCL G10 (83), TCL G05 (4077). */
    private static final int TCL_SETTINGS_KEY = 4077;

    private final Handler main = new Handler(Looper.getMainLooper());
    /** Went down here, so it comes up here: the app behind never hears half a press. */
    private final Set<Integer> taken = new HashSet<>();
    private final Set<String> makersHomes = new HashSet<>();
    private GlassChoice choice;
    private PowerPlan power;
    private GlassMenu menu;
    private GlassVolume volume;
    private SettingsSkin skin;
    private FileObserver watch;
    private String front = "";
    /** A settings page that was opened from the maker's own Home. */
    private boolean makersPage;
    private String player = "";
    private final Runnable choose = this::choose;

    static boolean isSettingsKey(int code) {
        return code == KeyEvent.KEYCODE_NOTIFICATION || code == KeyEvent.KEYCODE_SETTINGS || code == TCL_SETTINGS_KEY;
    }

    @Override
    protected void onServiceConnected() {
        if (power != null) {
            return;
        }
        findOthers();
        power = new PowerPlan(this, () -> !player.isEmpty() && front.equals(player));
        menu = new GlassMenu(this, power);
        volume = new GlassVolume(this);
        skin = new SettingsSkin(this, power, next -> front = next);
        menu.skin(skin);
        power.start();
        choose();
        File folder = getFilesDir();
        watch = new FileObserver(folder, FileObserver.MOVED_TO) {
            @Override
            public void onEvent(int event, String path) {
                if (GlassChoice.FILE.equals(path)) {
                    main.removeCallbacks(choose);
                    main.post(choose);
                }
            }
        };
        watch.startWatching();
    }

    /** The Home apps that are not SDU, and the app that shows the TV's inputs. */
    private void findOthers() {
        PackageManager apps = getPackageManager();
        for (ResolveInfo home : apps.queryIntentActivities(
                new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), PackageManager.MATCH_ALL)) {
            // The settings app answers as well, for the moments when there is no Home at all.
            if (!home.activityInfo.name.endsWith("FallbackHome")) {
                makersHomes.add(home.activityInfo.packageName);
            }
        }
        makersHomes.add("com.tcl.dashboard");
        makersHomes.remove(getPackageName());
        ResolveInfo shows = apps.resolveActivity(TvInputs.show("any"), 0);
        if (shows != null && shows.activityInfo != null) {
            player = shows.activityInfo.packageName;
        }
    }

    private void choose() {
        choice = GlassChoice.read(this);
        int tint = choice.bodyTint();
        menu.bodyTint(tint);
        volume.bodyTint(tint);
        power.bodyTint(tint);
        skin.bodyTint(tint);
        volume.want(choice.volume);
        power.away(choice.awayHours);
        if (choice.menu) {
            menu.warm();
        } else {
            menu.close(null);
        }
    }

    @Override
    public boolean onUnbind(Intent intent) {
        if (power != null) {
            watch.stopWatching();
            menu.close(null);
            volume.want(false);
            skin.stop();
            power.stop();
            power = null;
        }
        return super.onUnbind(intent);
    }

    /** The name of the app in front, and while that is a settings page of the TV's, that something changed on it. */
    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        CharSequence from = event.getPackageName();
        if (power == null) {
            return;
        }
        if (event.getEventType() != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
            skin.event(event);
            return;
        }
        String app = from == null ? "" : from.toString();
        if (app.isEmpty() || app.equals("com.android.systemui") || app.equals("android") || app.contains("inputmethod")
                || app.equals(getPackageName()) && !String.valueOf(event.getClassName()).endsWith("Activity")) {
            return;
        }
        // From the maker's own Home its settings are the maker's as well.
        boolean makers = makersHomes.contains(front) || makersPage && SettingsSkin.knows(app);
        makersPage = makers && SettingsSkin.knows(app);
        front = app;
        // The TV asks something of its own about a change made in our menu: that question needs the arrows now.
        if (menu.shown() && SettingsSkin.knows(app)) {
            menu.close(null);
        }
        skin.front(choice.menu && !makersPage ? app : "", String.valueOf(event.getClassName()));
    }

    @Override
    public void onInterrupt() {}

    /**
     * Only says whose key it is, at once: half a second without an answer, and Android gives it to the TV as well (its own
     * volume bar beside ours, two steps for one press). What it does comes right behind, on the same thread.
     */
    @Override
    protected boolean onKeyEvent(KeyEvent event) {
        return power != null && key(event.getKeyCode(), event.getAction() == KeyEvent.ACTION_DOWN);
    }

    private boolean key(int code, boolean down) {
        if (!down) {
            main.post(() -> {
                if (power != null) {
                    menu.up(code);
                    volume.up(code);
                }
            });
            return taken.remove(code);
        }
        if (taken.contains(code)) {
            // A remote that repeats by itself: the menu and the bar keep their own time.
            return true;
        }
        if (code == KeyEvent.KEYCODE_DPAD_CENTER || code == KeyEvent.KEYCODE_ENTER) {
            main.post(skin::entered);
        }
        boolean onlyForNotice = power.touched(code);
        Runnable does = onlyForNotice ? null : does(code);
        if (does != null) {
            main.post(() -> {
                if (power != null) {
                    does.run();
                }
            });
        }
        if (onlyForNotice || does != null) {
            taken.add(code);
            return true;
        }
        return false;
    }

    /** What the key does here; null when it is the app's or the maker's. */
    private Runnable does(int code) {
        boolean makers = makersHomes.contains(front);
        if (GlassVolume.knows(code)) {
            return !makers && volume.ours() ? () -> volume.down(code) : null;
        }
        if (choice.menu && !makers && (isSettingsKey(code) || code == KeyEvent.KEYCODE_TV_INPUT)) {
            return () -> menu.toggle(code == KeyEvent.KEYCODE_TV_INPUT);
        }
        return menu.takes(code) ? () -> menu.down(code) : null;
    }

    /**
     * For a look and a trial from the PC, where only a shell with the right to dump may ask (`adb shell dumpsys activity
     * service io.github.algnaas20.sdu/.KeyService ...`): state, key <code>, away <seconds before the notice>, page <uri>.
     */
    @Override
    protected void dump(FileDescriptor fd, PrintWriter out, String[] words) {
        String what = words.length > 0 ? words[0] : "state";
        if (power == null) {
            out.println("not connected");
        } else if (what.equals("key") && words.length > 1) {
            int code = Integer.parseInt(words[1]);
            main.post(() -> {
                key(code, true);
                key(code, false);
            });
        } else if (what.equals("away") && words.length > 1) {
            int seconds = Integer.parseInt(words[1]);
            main.post(() -> power.pretend(seconds));
        } else if (what.equals("skin")) {
            skin.dump(out);
        } else if (what.equals("page") && words.length > 1) {
            Slices.dump(this, words[1], out);
        } else {
            out.println("menu=" + choice.menu + " volume=" + choice.volume + " away=" + choice.awayHours + " front=" + front
                    + " player=" + player + " homes=" + makersHomes + " open=" + menu.shown());
        }
    }
}
