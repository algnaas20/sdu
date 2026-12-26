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
 * may hear the remote's keys over other apps. SDU asks for no more than the keys and the name of the app in front, never
 * for what is on the screen. Other accessibility services on the TV stay as they are.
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

    /** Hides the TV's early volume bar while SDU shows its own, and gives it back afterwards. */
    private static void bar(Context context, LocalAdb adb, boolean hide) throws Exception {
        if (hide == barHidden(context) || !adb.allowed()) {
            return;
        }
        try {
            context.getPackageManager().getServiceInfo(EARLY_BAR, 0);
        } catch (PackageManager.NameNotFoundException none) {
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
        service(context, adb, choice.anything());
        keyboard(context, choice.keyboard);
        bar(context, adb, choice.volume && running(context));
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
     * off. If he chose another in the TV's settings meanwhile, that one stays.
     */
    private static void keyboard(Context context, boolean wanted) {
        if (!may(context)) {
            return;
        }
        SharedPreferences kept = context.getSharedPreferences("sdu-keys", Context.MODE_PRIVATE);
        String mine = new ComponentName(context, SduKeyboard.class).flattenToShortString();
        String now = Settings.Secure.getString(context.getContentResolver(), Settings.Secure.DEFAULT_INPUT_METHOD);
        String listed = Settings.Secure.getString(context.getContentResolver(), Settings.Secure.ENABLED_INPUT_METHODS);
        List<String> on = new ArrayList<>(listed == null || listed.isEmpty() ? new ArrayList<>()
                : Arrays.asList(listed.split(":")));
        boolean chosen = kept.contains(KEYBOARD_BEFORE);
        if (wanted == chosen) {
            return;
        }
        if (wanted) {
            if (on.stream().noneMatch(one -> one.split(";")[0].equals(mine))) {
                on.add(mine);
            }
            kept.edit().putString(KEYBOARD_BEFORE, now == null ? "" : now).commit();
            Settings.Secure.putString(context.getContentResolver(), Settings.Secure.ENABLED_INPUT_METHODS, String.join(":", on));
            Settings.Secure.putString(context.getContentResolver(), Settings.Secure.DEFAULT_INPUT_METHOD, mine);
            return;
        }
        String before = kept.getString(KEYBOARD_BEFORE, "");
        if (mine.equals(now) && !before.isEmpty()) {
            Settings.Secure.putString(context.getContentResolver(), Settings.Secure.DEFAULT_INPUT_METHOD, before);
        }
        on.removeIf(one -> one.split(";")[0].equals(mine));
        if (!on.isEmpty()) {
            Settings.Secure.putString(context.getContentResolver(), Settings.Secure.ENABLED_INPUT_METHODS, String.join(":", on));
        }
        kept.edit().remove(KEYBOARD_BEFORE).commit();
    }

    private static void put(Context context, List<String> on) {
        Settings.Secure.putString(context.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
                String.join(":", on));
        Settings.Secure.putInt(context.getContentResolver(), Settings.Secure.ACCESSIBILITY_ENABLED, on.isEmpty() ? 0 : 1);
    }
}
