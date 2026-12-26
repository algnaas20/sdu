package io.github.algnaas20.sdu;

import android.accessibilityservice.AccessibilityServiceInfo;
import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;
import android.provider.Settings;
import android.view.accessibility.AccessibilityManager;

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

    private KeyAccess() {}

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
        boolean wanted = GlassChoice.read(context).anything();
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

    private static void put(Context context, List<String> on) {
        Settings.Secure.putString(context.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
                String.join(":", on));
        Settings.Secure.putInt(context.getContentResolver(), Settings.Secure.ACCESSIBILITY_ENABLED, on.isEmpty() ? 0 : 1);
    }
}
