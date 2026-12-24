package io.github.algnaas20.sdu;

import android.content.Context;
import android.content.SharedPreferences;
import android.provider.Settings;
import java.util.regex.Pattern;

/**
 * Makes {@link SaduDream} the TV's screen saver through the TV's own ADB service, and gives the TV its own back when
 * the owner turns the idle screen off. The TV's earlier values are kept before the first change. Nothing is touched
 * until the owner has allowed SDU on the ADB service, and only when his choice changes: a screen saver he picks in the
 * TV settings later stays.
 */
final class Screensaver {
    private static final String[] KEYS = {
        "secure screensaver_components",
        "secure screensaver_enabled",
        "secure screensaver_activate_on_sleep",
        "system screen_off_timeout",
    };
    private static final Pattern PLAIN = Pattern.compile("[A-Za-z0-9_./,$-]{1,300}");
    private static final String CHOICE = "choice";
    private static final String OFF = "off";

    private final Context context;
    private final LocalAdb adb;

    Screensaver(Context context, LocalAdb adb) {
        this.context = context.getApplicationContext();
        this.adb = adb;
    }

    /** True while the TV itself starts SDU's idle screen. */
    boolean active() {
        try {
            String chosen = Settings.Secure.getString(context.getContentResolver(), "screensaver_components");
            int on = Settings.Secure.getInt(context.getContentResolver(), "screensaver_enabled", 1);
            return on != 0 && chosen != null && chosen.startsWith(context.getPackageName() + "/");
        } catch (SecurityException unreadable) {
            return !prefs().getString(CHOICE, OFF).equals(OFF);
        }
    }

    /** Blocks on the ADB service: call it off the page's thread. */
    void choose(boolean on, int minutes) throws Exception {
        String choice = on ? String.valueOf(Math.max(1, Math.min(60, minutes))) : OFF;
        if (!adb.allowed() || choice.equals(prefs().getString(CHOICE, OFF))) {
            return;
        }
        if (on) {
            keepEarlier();
            adb.run("settings put secure screensaver_components " + context.getPackageName() + "/.SaduDream; "
                    + "settings put secure screensaver_enabled 1; "
                    + "settings put secure screensaver_activate_on_sleep 1; "
                    + "settings put system screen_off_timeout " + Integer.parseInt(choice) * 60000, 20000);
        } else {
            StringBuilder back = new StringBuilder();
            for (String key : KEYS) {
                String value = prefs().getString(key, "");
                back.append(PLAIN.matcher(value).matches() && !"null".equals(value)
                        ? "settings put " + key + " '" + value + "'; " : "settings delete " + key + "; ");
            }
            adb.run(back.toString(), 20000);
        }
        prefs().edit().putString(CHOICE, choice).apply();
    }

    private void keepEarlier() throws Exception {
        if (!OFF.equals(prefs().getString(CHOICE, OFF))) {
            return;
        }
        SharedPreferences.Editor edit = prefs().edit();
        for (String key : KEYS) {
            // The dot tells an empty value, which is a value, from a TV that did not answer.
            String answer = adb.run("settings get " + key + "; echo .", 20000).trim();
            if (!answer.endsWith(".")) {
                throw new IllegalStateException("No answer for " + key);
            }
            String value = answer.substring(0, answer.length() - 1).trim();
            if (value.startsWith(context.getPackageName() + "/")) {
                // A power cut came between the change and its note: the earlier values are already kept.
                return;
            }
            edit.putString(key, value);
        }
        edit.commit();
    }

    private SharedPreferences prefs() {
        return context.getSharedPreferences("sdu-screensaver", Context.MODE_PRIVATE);
    }
}
