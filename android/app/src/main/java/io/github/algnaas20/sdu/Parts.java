package io.github.algnaas20.sdu;

import android.content.Context;
import android.content.pm.PackageManager;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Turns the maker's and Google's extra apps off and on through the TV's own ADB service (platform/android/androidParts.ts names
 * them). Nothing is ever uninstalled, and what a TV cannot do without is refused here, whatever the page asks for.
 */
final class Parts {
    private static final Pattern NAME = Pattern.compile("[A-Za-z0-9_]+(\\.[A-Za-z0-9_]+)+");
    /** Inputs, Wi-Fi, the remote, updates, the store and its services, keyboards, and the Android underneath. */
    private static final Set<String> NEVER = new HashSet<>(Arrays.asList("android", "com.android.vending", "com.google.android.gms",
            "com.google.android.gsf", "com.google.android.webview", "com.google.android.inputmethod.latin",
            "com.google.android.tungsten.setupwraith", "com.google.android.packageinstaller",
            "com.google.android.permissioncontroller", "com.tcl.ttvs", "com.tcl.ttvs.core", "com.tcl.guard", "com.tcl.suspension",
            "com.tcl.tv", "com.tcl.tvinput", "com.tcl.tvpassthrough", "com.tcl.sourcemananger", "com.tcl.settings",
            "com.tcl.providers.config", "com.tcl.initsetup", "com.tcl.system.server", "com.tcl.autopair",
            "com.tcl.tcl_bt_rcu_service", "com.tcl.keyhelp", "com.tcl.dashboard", "com.tcl.inputmethod.international"));

    static boolean refused(String name) {
        return !NAME.matcher(name).matches() || NEVER.contains(name)
                || name.startsWith("com.android.") && !name.startsWith("com.android.dreams.");
    }

    static boolean installed(Context context, String name) {
        try {
            context.getPackageManager().getApplicationInfo(name, PackageManager.MATCH_DISABLED_COMPONENTS);
            return true;
        } catch (PackageManager.NameNotFoundException missing) {
            return false;
        }
    }

    static boolean enabled(Context context, String name) {
        try {
            int state = context.getPackageManager().getApplicationEnabledSetting(name);
            return state == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT
                    || state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED;
        } catch (IllegalArgumentException missing) {
            return false;
        }
    }

    /** JSON { package: on } of those that are installed. */
    static String read(Context context, String names) throws JSONException {
        JSONArray asked = new JSONArray(names);
        JSONObject found = new JSONObject();
        for (int index = 0; index < asked.length(); index++) {
            String name = asked.getString(index);
            if (installed(context, name)) {
                found.put(name, enabled(context, name));
            }
        }
        return found.toString();
    }

    /** One command for all of them; empty when the TV is so already. */
    static String command(Context context, String change) throws JSONException {
        JSONObject wanted = new JSONObject(change);
        StringBuilder all = new StringBuilder();
        for (boolean on : new boolean[] {false, true}) {
            JSONArray names = wanted.optJSONArray(on ? "on" : "off");
            for (int index = 0; names != null && index < names.length(); index++) {
                String name = names.getString(index);
                if (!refused(name) && installed(context, name) && enabled(context, name) != on) {
                    all.append(on ? "pm enable " : "pm disable-user --user 0 ").append(name).append("; ");
                }
            }
        }
        return all.toString();
    }

    private Parts() {
    }
}
