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
    /** The owner's last wish, also while SDU is not allowed yet: applied right after he allows it. */
    private static final String WANTED = "wanted";
    private static final String OFF = "off";
    /** Noted while a change is on its way: without the TV's word that it is done, the wish is sent again. */
    private static final String UNSURE = "?";
    /** Stands between the TV's answers, one of which may be empty. */
    private static final String MARK = "--sdu--";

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
        prefs().edit().putString(WANTED, choice).apply();
        applyWanted();
    }

    void applyWanted() throws Exception {
        String choice = prefs().getString(WANTED, prefs().getString(CHOICE, OFF));
        if (!adb.allowed() || choice.equals(prefs().getString(CHOICE, OFF))) {
            return;
        }
        if (!OFF.equals(choice)) {
            keepEarlier();
            change(choice, "settings put secure screensaver_components " + context.getPackageName() + "/.SaduDream; "
                    + "settings put secure screensaver_enabled 1; "
                    + "settings put secure screensaver_activate_on_sleep 1; "
                    + "settings put system screen_off_timeout " + Integer.parseInt(choice) * 60000 + "; ");
        } else {
            StringBuilder back = new StringBuilder();
            for (String key : KEYS) {
                String value = prefs().getString(key, "");
                back.append(PLAIN.matcher(value).matches() && !"null".equals(value)
                        ? "settings put " + key + " '" + value + "'; " : "settings delete " + key + "; ");
            }
            change(choice, back.toString());
        }
    }

    private void change(String choice, String commands) throws Exception {
        prefs().edit().putString(CHOICE, UNSURE).commit();
        adb.run(commands, 20000);
        prefs().edit().putString(CHOICE, choice).apply();
    }

    private void keepEarlier() throws Exception {
        if (!OFF.equals(prefs().getString(CHOICE, OFF))) {
            return;
        }
        // All in one connection: where he did not tick "always", each one brings the TV's question again.
        StringBuilder ask = new StringBuilder();
        for (String key : KEYS) {
            ask.append("settings get ").append(key).append("; echo ").append(MARK).append("; ");
        }
        String[] answers = adb.run(ask.toString(), 20000).split(MARK, -1);
        if (answers.length != KEYS.length + 1) {
            throw new IllegalStateException("The TV stopped answering");
        }
        if (answers[0].trim().startsWith(context.getPackageName() + "/")) {
            // A power cut came between the change and its note: the earlier values are already kept.
            return;
        }
        SharedPreferences.Editor edit = prefs().edit();
        for (int i = 0; i < KEYS.length; i++) {
            edit.putString(KEYS[i], answers[i].trim());
        }
        edit.commit();
    }

    private SharedPreferences prefs() {
        return context.getSharedPreferences("sdu-screensaver", Context.MODE_PRIVATE);
    }
}
