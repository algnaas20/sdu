package io.github.algnaas20.sdu;

import android.accessibilityservice.AccessibilityServiceInfo;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.provider.Settings;
import android.view.accessibility.AccessibilityManager;

import java.io.File;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Turns {@link KeyService} on and off as the owner chose. Android calls it an accessibility service: the one way an app
 * may hear the remote's keys over other apps. SDU asks for no more than the keys and the name of the app in front, and for
 * what is on a page only while it is one of the TV's own settings (SettingsSkin). Other accessibility services on the TV
 * stay as they are.
 */
final class KeyAccess {
    /** Given once through the TV's own ADB service, after the owner said yes to it there. */
    static String grants(String me) {
        return "pm grant " + me + " android.permission.WRITE_SECURE_SETTINGS; appops set " + me + " WRITE_SETTINGS allow";
    }

    /**
     * TCL's own volume bar on Android 11: the TV asks for it before any app hears the key, so it would stand beside ours.
     * It is a window over all others, and without that right it is not shown. Other TVs leave the bar to who takes the key.
     */
    private static final ComponentName EARLY_BAR = new ComponentName("com.android.systemui",
            "com.android.systemui.volume.vendor.tcl.audioinvoke.AudioInvokeService");
    private static final String BAR_HIDDEN = "volume-bar-hidden";
    private static final String KEYBOARD_BEFORE = "keyboard-before";

    private KeyAccess() {}

    static boolean barHidden(Context context) {
        return new File(context.getFilesDir(), BAR_HIDDEN).exists();
    }

    private static boolean barComesEarly(Context context) {
        try {
            context.getPackageManager().getServiceInfo(EARLY_BAR, 0);
            return true;
        } catch (PackageManager.NameNotFoundException none) {
            return false;
        }
    }

    /** Hides the TV's early volume bar while SDU shows its own, and gives it back afterwards. */
    private static void bar(Context context, LocalAdb adb, boolean hide) throws Exception {
        if (hide == barHidden(context) || !adb.allowed()) {
            return;
        }
        // TCL's TVs, Android 11 and 14 alike, draw their bar before any app hears the key.
        if (!"TCL".equalsIgnoreCase(android.os.Build.MANUFACTURER) && !barComesEarly(context)) {
            return;
        }
        String now = adb.run("appops set com.android.systemui SYSTEM_ALERT_WINDOW " + (hide ? "ignore" : "default")
                + "; appops get com.android.systemui SYSTEM_ALERT_WINDOW", 20000);
        File hidden = new File(context.getFilesDir(), BAR_HIDDEN);
        if (hide && now.contains("ignore")) {
            Files.write(hidden.toPath(), new byte[0]);
        } else if (!hide && !now.contains("ignore")) {
            Files.deleteIfExists(hidden.toPath());
        }
    }

    private static boolean may(Context context) {
        return context.checkSelfPermission("android.permission.WRITE_SECURE_SETTINGS") == PackageManager.PERMISSION_GRANTED;
    }

    static boolean running(Context context) {
        for (AccessibilityServiceInfo info : context.getSystemService(AccessibilityManager.class)
                .getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK)) {
            ComponentName name = ComponentName.unflattenFromString(info.getId());
            if (name != null && name.getPackageName().equals(context.getPackageName())) {
                return true;
            }
        }
        return false;
    }

    /** Blocks for a moment: call it off the page's thread. */
    static void apply(Context context, LocalAdb adb) throws Exception {
        GlassChoice choice = GlassChoice.read(context);
        Exception failed = null;
        try {
            service(context, adb, choice.anything() || RemoteKeys.home(context)
                    || CamStore.object(CamStore.read(context, CamStore.CHOICE)).optBoolean("on")
                    || PrayerWatch.wanted(context) || GoalWatch.wanted(context));
        } catch (Exception error) {
            failed = error;
        }
        try {
            keyboard(context, adb, choice.keyboard);
        } catch (Exception error) {
            failed = failed == null ? error : failed;
        }
        bar(context, adb, choice.volume && comes(context));
        if (failed != null) {
            throw failed;
        }
    }

    /** Android binds the service a moment after it was turned on, and anew after every update. */
    private static boolean comes(Context context) throws InterruptedException {
        for (int look = 0; look < 25 && may(context) && !running(context); look++) {
            Thread.sleep(200);
        }
        return running(context);
    }

    private static void service(Context context, LocalAdb adb, boolean wanted) throws Exception {
        String mine = new ComponentName(context, KeyService.class).flattenToString();
        String now = Settings.Secure.getString(context.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        List<String> on = new ArrayList<>(now == null || now.isEmpty() || now.equals("null") ? new ArrayList<>()
                : Arrays.asList(now.split(":")));
        boolean listed = on.contains(mine);
        if (wanted ? listed && running(context) : !listed) {
            return;
        }
        if (!may(context)) {
            if (!adb.allowed()) {
                return;
            }
            adb.run(grants(context.getPackageName()), 20000);
            if (!may(context)) {
                return;
            }
        }
        if (listed) {
            // Off, or one that ended by itself: Android starts it again only after it was off.
            on.remove(mine);
            put(context, on);
            Thread.sleep(400);
        }
        if (wanted) {
            on.add(mine);
            put(context, on);
        }
    }

    /**
     * Makes SDU's keyboard the TV's, once for each time he turns it on, and gives the one before it back when he turns it
     * off. If he chose another in the TV's settings meanwhile, that one stays. The TV's own shell does it: from Android 14
     * an app may not even read which keyboards are on.
     */
    private static void keyboard(Context context, LocalAdb adb, boolean wanted) throws Exception {
        SharedPreferences kept = context.getSharedPreferences("sdu-keys", Context.MODE_PRIVATE);
        if (wanted == kept.contains(KEYBOARD_BEFORE) || !adb.allowed()) {
            return;
        }
        String mine = new ComponentName(context, SduKeyboard.class).flattenToShortString();
        String before = keyboardNow(context);
        if (wanted) {
            adb.run("ime enable " + mine + "; ime set " + mine, 20000);
            if (mine.equals(keyboardNow(context))) {
                kept.edit().putString(KEYBOARD_BEFORE, mine.equals(before) ? "" : before).commit();
            }
            return;
        }
        String was = kept.getString(KEYBOARD_BEFORE, "");
        boolean back = mine.equals(before) && was.matches("[\\w./]+");
        // Without a name to go back to, Android takes the TV's own as soon as this one is off.
        adb.run((back ? "ime set " + was + "; " : "") + "ime disable " + mine, 20000);
        if (!mine.equals(keyboardNow(context))) {
            kept.edit().remove(KEYBOARD_BEFORE).commit();
            KeyboardWords.forget(context);
        }
    }

    private static String keyboardNow(Context context) {
        String now = Settings.Secure.getString(context.getContentResolver(), Settings.Secure.DEFAULT_INPUT_METHOD);
        return now == null ? "" : now;
    }

    private static void put(Context context, List<String> on) {
        Settings.Secure.putString(context.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
                String.join(":", on));
        Settings.Secure.putInt(context.getContentResolver(), Settings.Secure.ACCESSIBILITY_ENABLED, on.isEmpty() ? 0 : 1);
    }
}
