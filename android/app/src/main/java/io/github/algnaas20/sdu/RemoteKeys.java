package io.github.algnaas20.sdu;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.os.Build;
import android.provider.Settings;
import android.view.InputDevice;
import android.view.KeyEvent;

import java.io.File;
import java.io.IOException;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/**
 * The keys other makers' remotes send for "settings" and "source". Android's own and TCL's are known (KeyService), and
 * the gear of Sony's; any other is told once from a computer: `adb shell settings put global sdu_settings_key 226` (or sdu_source_key), several
 * with commas, and s before a number that is the key's scan code. ANDROID.md, part L.
 *
 * Also told that way (sdu_home 1): SDU is his Home on a TV whose maker's Home puts itself before every other, as Google's
 * does on most TVs. There Android's own choice of a Home app changes nothing, so KeyService answers the Home key.
 */
final class RemoteKeys {
    private static final String SETTINGS = "sdu_settings_key";
    private static final String SOURCE = "sdu_source_key";
    private static final String HOME = "sdu_home";
    private static final String ASKED = "makers-home-asked";
    private static volatile Set<String> settings = new HashSet<>();
    private static volatile Set<String> source = new HashSet<>();

    private RemoteKeys() {}

    static void read(Context context) {
        settings = told(context, SETTINGS);
        source = told(context, SOURCE);
    }

    private static Set<String> told(Context context, String name) {
        String said = Settings.Global.getString(context.getContentResolver(), name);
        return said == null ? new HashSet<>() : new HashSet<>(Arrays.asList(said.trim().split("\\s*,\\s*")));
    }

    /** The Home key is ours to answer: he wants SDU, and Android would open the maker's. */
    static boolean home(Context context) {
        if (Settings.Global.getInt(context.getContentResolver(), HOME, 0) != 1) {
            return false;
        }
        ResolveInfo opens = context.getPackageManager().resolveActivity(
                new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), PackageManager.MATCH_DEFAULT_ONLY);
        return opens == null || opens.activityInfo == null
                || !context.getPackageName().equals(opens.activityInfo.packageName);
    }

    /** He opens this app from SDU; where it is a Home of its own, that counts as asking for it. */
    static void opens(Context context, String app) {
        if (!context.getPackageManager().queryIntentActivities(
                new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).setPackage(app), 0).isEmpty()) {
            askForMakersHome(context);
        }
    }

    /** SDU's button for the maker's Home was pressed: this time it is not to be sent away. */
    static void askForMakersHome(Context context) {
        File asked = new File(context.getFilesDir(), ASKED);
        try {
            if (!asked.createNewFile()) {
                asked.setLastModified(System.currentTimeMillis());
            }
        } catch (IOException full) {
            // Then SDU comes back at once, and he presses again.
        }
    }

    static boolean makersHomeAsked(Context context) {
        return Math.abs(System.currentTimeMillis() - new File(context.getFilesDir(), ASKED).lastModified()) < 10_000;
    }

    private static boolean is(Set<String> told, KeyEvent event) {
        return !told.isEmpty() && (told.contains(String.valueOf(event.getKeyCode()))
                || told.contains("s" + event.getScanCode()));
    }

    /** Sony's remotes send the second button of a gamepad for their gear; one with sticks is a real gamepad. */
    private static boolean sonysGear(KeyEvent event) {
        if (event.getKeyCode() != KeyEvent.KEYCODE_BUTTON_2 || !"Sony".equalsIgnoreCase(Build.MANUFACTURER)) {
            return false;
        }
        InputDevice from = event.getDevice();
        return from == null || !from.supportsSource(InputDevice.SOURCE_JOYSTICK);
    }

    /** The key code as SDU knows it. */
    static int code(KeyEvent event) {
        return is(settings, event) || sonysGear(event) ? KeyEvent.KEYCODE_SETTINGS : is(source, event) ? KeyEvent.KEYCODE_TV_INPUT
                : event.getKeyCode();
    }
}
