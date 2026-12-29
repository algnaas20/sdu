package io.github.algnaas20.sdu;

import android.content.Context;
import android.content.pm.PackageManager;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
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

    /**
     * One command for all of them; empty when the TV is so already. JSON { off: [[package, …], …], on: [[…], …] }, a list for each
     * part. What SDU turned off is written down first: the part comes back as it was, without what was off before SDU came.
     * Where nothing is written down (turned off from a computer) all of the part comes back.
     */
    static String command(Context context, String change) throws JSONException {
        JSONObject wanted = new JSONObject(change);
        android.content.SharedPreferences kept = context.getSharedPreferences("sdu-parts", Context.MODE_PRIVATE);
        Set<String> ours = new HashSet<>(kept.getStringSet("off", new HashSet<>()));
        StringBuilder all = new StringBuilder();
        for (List<String> part : parts(wanted.optJSONArray("off"))) {
            for (String name : part) {
                if (installed(context, name) && enabled(context, name)) {
                    ours.add(name);
                    all.append("pm disable-user --user 0 ").append(name).append("; ");
                }
            }
        }
        Set<String> back = new HashSet<>();
        for (List<String> part : parts(wanted.optJSONArray("on"))) {
            List<String> known = new ArrayList<>(part);
            known.retainAll(ours);
            for (String name : known.isEmpty() ? part : known) {
                if (installed(context, name) && !enabled(context, name)) {
                    all.append("pm enable ").append(name).append("; ");
                }
            }
            back.addAll(part);
        }
        ours.removeAll(back);
        kept.edit().putStringSet("off", ours).commit();
        return all.toString();
    }

    private static List<List<String>> parts(JSONArray lists) throws JSONException {
        List<List<String>> all = new ArrayList<>();
        for (int part = 0; lists != null && part < lists.length(); part++) {
            JSONArray names = lists.getJSONArray(part);
            List<String> found = new ArrayList<>();
            for (int index = 0; index < names.length(); index++) {
                if (!refused(names.getString(index))) {
                    found.add(names.getString(index));
                }
            }
            all.add(found);
        }
        return all;
    }

    private Parts() {
    }
}
