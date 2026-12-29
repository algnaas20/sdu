package io.github.algnaas20.sdu;

import android.accessibilityservice.AccessibilityService;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.os.FileObserver;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.KeyEvent;
import android.view.accessibility.AccessibilityEvent;

import java.io.FileDescriptor;
import java.io.PrintWriter;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Hears the remote before the TV does and shows SDU's glass over every app: the settings menu on the Settings key, the
 * sources on the source key, the volume, and the notice before the TV is turned off because nobody is there. On the
 * maker's own Home the keys stay the maker's. Everything it does not need goes on to the app untouched, and nothing that
 * is written is kept.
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
    private CamNotice notice;
    private CamWatch cameras;
    private PrayerWatch prayers;
    private PrayerNotice adhan;
    private int cameraAt;
    private int adhanAt;
    private GoalWatch goals;
    private final Runnable chooseGoals = () -> {
        if (goals != null) {
            goals.choose();
        }
    };
    private final Runnable choosePrayers = () -> {
        if (prayers != null) {
            prayers.choose();
        }
    };
    private final Runnable chooseCameras = () -> {
        if (cameras != null) {
            cameras.choose();
        }
    };
    private FileObserver watch;
    private volatile String front = "";
    /** A settings page that was opened from the maker's own Home. */
    private boolean makersPage;
    private String player = "";
    private final Runnable choose = this::choose;
    private static final int LOOK_AGAIN_MS = 700;
    private static final int SOON_MS = 150;
    private static final int CARD_GOES_MS = 500;
    /** Whose window is which, from what the windows said when they came. */
    private final Map<Integer, String> windows = new ConcurrentHashMap<>();
    private final Runnable lookAgain = this::lookAgain;
    /** The last key that writes nothing, for whoever sets up a remote SDU does not know (dump, ANDROID.md part L). */
    private String heard = "";
    /** The Home key is answered here (RemoteKeys.home). */
    private boolean home;
    private final List<Long> cameForward = new ArrayList<>();
    private static final long STARTING_MS = 5 * 60_000;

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
        skin = new SettingsSkin(this, power, () -> front, next -> front = next);
        menu.skin(skin);
        skin.from(menu);
        notice = new CamNotice(this, this::openCamera);
        cameras = new CamWatch(this, new CamWatch.Seer() {
            @Override
            public void seen(CamEvents.Seen seen, String name, CamWatch.Later picture) {
                tellOf(seen, name, picture);
            }

            @Override
            public String front() {
                return power != null && power.dreaming() ? getPackageName() : front;
            }
        });
        adhan = new PrayerNotice(this);
        prayers = new PrayerWatch(this, this::callToPrayer);
        goals = new GoalWatch(this, this::tellOfGoal);
        power.start();
        choose();
        cameras.choose();
        prayers.start();
        goals.choose();
        // By its name: Android 8 and 9 do not know the other way.
        watch = new FileObserver(getFilesDir().getPath(), FileObserver.MOVED_TO) {
            @Override
            public void onEvent(int event, String path) {
                if (GlassChoice.FILE.equals(path)) {
                    main.removeCallbacks(choose);
                    main.post(choose);
                } else if (CamStore.CHOICE.equals(path) || CamStore.LINK.equals(path)) {
                    main.removeCallbacks(chooseCameras);
                    main.postDelayed(chooseCameras, 400);
                } else if (CamStore.SAMPLE.equals(path)) {
                    main.post(cameras::sample);
                } else if (PrayerWatch.SAMPLE.equals(path)) {
                    main.post(KeyService.this::samplePrayer);
                } else if (PrayerWatch.PLAN.equals(path)) {
                    main.removeCallbacks(choosePrayers);
                    main.postDelayed(choosePrayers, 400);
                } else if (GoalWatch.PLAN.equals(path)) {
                    main.removeCallbacks(chooseGoals);
                    main.postDelayed(chooseGoals, 400);
                }
            }
        };
        watch.startWatching();
        if (home && SystemClock.elapsedRealtime() < STARTING_MS) {
            // The TV was just switched on, and the maker's Home may have been there before this service.
            main.postDelayed(lookAgain, 800);
        }
    }

    /**
     * The maker's Home stands there and he did not ask for it. False when SDU itself did not stay the last times: then the
     * maker's is better than none.
     */
    private boolean comeForward() {
        long now = SystemClock.elapsedRealtime();
        cameForward.removeIf(at -> now - at > 60_000);
        if (cameForward.size() >= 4) {
            return false;
        }
        cameForward.add(now);
        goHome();
        return true;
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
        RemoteKeys.read(this);
        home = RemoteKeys.home(this);
        skin.windows(home);
        int tint = choice.bodyTint();
        menu.bodyTint(tint);
        volume.bodyTint(tint);
        power.bodyTint(tint);
        notice.bodyTint(tint);
        adhan.bodyTint(tint);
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
            cameras.stop();
            notice.hide();
            prayers.stop();
            goals.stop();
            adhan.hide();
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
        String page = String.valueOf(event.getClassName());
        if (passing(app) || app.equals(getPackageName()) && !page.endsWith("Activity")) {
            return;
        }
        if (home) {
            // Google's Home shows notices that lie over a film without taking its keys, and nobody says when they are gone.
            // What counts is whose window has the keys; the other TVs need no such question.
            windows.put(event.getWindowId(), app);
            main.removeCallbacks(lookAgain);
            main.postDelayed(lookAgain, LOOK_AGAIN_MS);
            if (makersHomes.contains(app)) {
                main.postDelayed(this::lookAgain, SOON_MS);
                return;
            }
        }
        cameToFront(app, page);
    }

    private static boolean passing(String app) {
        return app.isEmpty() || app.equals("com.android.systemui") || app.equals("android") || app.contains("inputmethod");
    }

    private void lookAgain() {
        if (power != null) {
            skin.whoIsThere(windows, app -> {
                if (power != null && !passing(app) && !app.equals(front)) {
                    cameToFront(app, "");
                }
            });
        }
    }

    private void cameToFront(String app, String page) {
        if (skin.orders(app)) {
            return;
        }
        RemoteKeys.read(this);
        home = RemoteKeys.home(this);
        skin.windows(home);
        if (home && makersHomes.contains(app) && !makersHomes.contains(front) && !makersPage
                && !RemoteKeys.makersHomeAsked(this)) {
            // It came by itself: the TV was switched on, or an app ended.
            if (comeForward()) {
                return;
            }
        }
        // From the maker's own Home its settings are the maker's as well.
        boolean makers = makersHomes.contains(front) || makersPage && SettingsSkin.knows(app);
        makersPage = makers && SettingsSkin.knows(app);
        front = app;
        // The TV asks something of its own about a change made in our menu: that question needs the arrows now.
        if (menu.shown() && !menu.leading() && !skin.leaves() && SettingsSkin.knows(app)) {
            menu.close(null);
        }
        skin.front(choice.menu && !makersPage ? app : "", page);
    }

    @Override
    public void onInterrupt() {}

    /**
     * Only says whose key it is, at once: half a second without an answer, and Android gives it to the TV as well (its own
     * volume bar beside ours, two steps for one press). What it does comes right behind, on the same thread.
     */
    @Override
    protected boolean onKeyEvent(KeyEvent event) {
        if (event.getAction() == KeyEvent.ACTION_DOWN && !event.isPrintingKey()) {
            heard = event.getKeyCode() + " s" + event.getScanCode();
        }
        if (!GlassVolume.knows(event.getKeyCode())) {
            GlassVolume.otherDown = event.getAction() == KeyEvent.ACTION_DOWN;
        }
        return power != null && key(RemoteKeys.code(event), event.getAction() == KeyEvent.ACTION_DOWN);
    }

    private boolean key(int code, boolean down) {
        if (!down) {
            main.post(() -> {
                if (power != null) {
                    menu.up(code);
                    skin.up(code);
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

    private void tellOf(CamEvents.Seen seen, String name, CamWatch.Later picture) {
        // Nobody is told in the dark; the idle card is his Home as well.
        if (power == null || !getSystemService(android.os.PowerManager.class).isInteractive()) {
            return;
        }
        int showing = notice.show(seen.channel, name, seen.kind, cameraRow());
        if (showing > 0) {
            new Thread(() -> {
                byte[] still = picture.get();
                main.post(() -> notice.picture(showing, still));
            }, "sdu-camera-still").start();
        }
    }

    /** The first place at the corner that the others leave free; the one before the TV goes off has the uppermost. */
    private int free(int taken) {
        int row = power.noticed() ? 1 : 0;
        return row == taken ? row + 1 : row;
    }

    private int cameraRow() {
        cameraAt = free(adhan.shown() ? adhanAt : -1);
        return cameraAt;
    }

    private int adhanRow() {
        adhanAt = free(notice.shown() ? cameraAt : -1);
        return adhanAt;
    }

    private void callToPrayer(PrayerWatch.Moment moment) {
        if (power == null || !getSystemService(android.os.PowerManager.class).isInteractive()) {
            return;
        }
        // The idle card belongs to Home, whatever lies under it.
        boolean atHome = power.dreaming() || front.equals(getPackageName());
        if (prayers.alerts().equals("home") && !atHome
                || prayers.alerts().equals("except") && !atHome && prayers.quietOver(front)) {
            return;
        }
        adhan.show(moment, adhanRow());
    }

    private void tellOfGoal(PrayerWatch.Moment moment) {
        if (power == null) {
            return;
        }
        boolean atHome = power.dreaming() || front.equals(getPackageName());
        if (goals.alerts().equals("home") && !atHome
                || goals.alerts().equals("except") && !atHome && goals.quietOver(front)) {
            return;
        }
        adhan.show(moment, adhanRow());
    }

    private void openCamera(int channel) {
        try {
            startActivity(new Intent(this, MainActivity.class).putExtra(MainActivity.CAMERA, channel)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (RuntimeException refused) {
            android.util.Log.w("SDU", "Camera: " + refused);
        }
    }

    private void goHome() {
        try {
            // Not with the category of a Home: Android would open a second SDU beside the one that is there.
            startActivity(new Intent(this, MainActivity.class).putExtra(MainActivity.HOME_KEY, true)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (RuntimeException refused) {
            android.util.Log.w("SDU", "Home: " + refused);
        }
    }

    private void samplePrayer() {
        PrayerWatch.Moment moment = power == null ? null : prayers.sample();
        if (moment != null) {
            adhan.show(moment, adhanRow());
        }
    }

    /** What the key does here; null when it is the app's or the maker's. */
    private Runnable does(int code) {
        if (adhan.takes(code) && !menu.shown()) {
            return adhan::hide;
        }
        if (notice.takes(code) && !menu.shown()) {
            return () -> notice.down(code);
        }
        boolean makers = makersHomes.contains(front);
        if (code == KeyEvent.KEYCODE_HOME && home) {
            return () -> {
                menu.close(null);
                if (power.dreaming()) {
                    // The idle card goes with any key it gets; Home then opens SDU and not the maker's.
                    performGlobalAction(GLOBAL_ACTION_BACK);
                    main.postDelayed(this::goHome, CARD_GOES_MS);
                } else {
                    goHome();
                }
            };
        }
        if (GlassVolume.knows(code)) {
            return !makers && volume.ours() ? () -> volume.down(code) : null;
        }
        if (choice.menu && !makers && (isSettingsKey(code) || code == KeyEvent.KEYCODE_TV_INPUT)) {
            return () -> menu.toggle(code == KeyEvent.KEYCODE_TV_INPUT);
        }
        if (menu.takes(code)) {
            return () -> menu.down(code);
        }
        return skin.does(code);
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
        } else if (what.equals("camera") && words.length > 2) {
            // As if the recorder had said it: camera <channel> <person|car|motion>.
            int channel = Integer.parseInt(words[1]);
            main.post(() -> notice.show(channel, "D" + channel, words[2], cameraRow()));
        } else if (what.equals("goal")) {
            // As if a team of his had just scored.
            main.post(() -> tellOfGoal(GoalWatch.moment("هدف! الهلال", "الهلال 2 - 1 النصر", "63'")));
        } else if (what.equals("prayer")) {
            // As if it began now: Home's own button, and a trial from the PC.
            main.post(this::samplePrayer);
        } else if (what.equals("skin")) {
            skin.dump(out);
        } else if (what.equals("page") && words.length > 1) {
            Slices.dump(this, words[1], out);
        } else {
            out.println("menu=" + choice.menu + " volume=" + choice.volume + " away=" + choice.awayHours + " front=" + front
                    + " player=" + player + " homes=" + makersHomes + " open=" + menu.shown() + " heard=" + heard
                    + " home=" + home);
        }
    }
}
