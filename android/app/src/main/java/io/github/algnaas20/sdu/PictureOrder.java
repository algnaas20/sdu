package io.github.algnaas20.sdu;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.res.Resources;
import android.os.Handler;
import android.os.Looper;

import java.util.ArrayList;
import java.util.List;

/**
 * The picture mode of a TCL whose picture service answers only its own programs (Android 11, {@link PictureMode} is the
 * other kind). Its settings window takes an order from any app: this item, set, to the mode of this name. It opens for that
 * moment, out of sight behind the menu ({@link SettingsSkin#order}), and says what it then stands on.
 */
final class PictureOrder {
    private static final String TCL = "com.tcl.settings";
    /** As TCL calls them in its own words: an ordinary picture. HDR and Dolby have others, chosen from its list. */
    private static final String[] NAMES = {"pm_standard", "pm_bright", "pm_smartq", "pm_stadium_1_3", "pm_studio"};
    private static final int REST_MS = 260;
    /** Right after the TV starts its window may not answer yet. */
    private static final int MOST_ASKS = 3;

    private final Context context;
    private final SettingsSkin skin;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final List<String> names = new ArrayList<>();
    private volatile String now = "";
    private String wanted = "";
    private boolean busy;
    private volatile boolean asked;
    private int asks;
    private final Runnable order = this::order;

    PictureOrder(Context context, SettingsSkin skin) {
        this.context = context;
        this.skin = skin;
        ResolveInfo window = skin == null ? null : context.getPackageManager().resolveService(window(""), 0);
        if (window == null || !window.serviceInfo.exported) {
            return;
        }
        try {
            Resources words = context.getPackageManager().getResourcesForApplication(TCL);
            for (String name : NAMES) {
                int word = words.getIdentifier(name, "string", TCL);
                if (word != 0) {
                    names.add(words.getString(word));
                }
            }
        } catch (PackageManager.NameNotFoundException | Resources.NotFoundException none) {
            names.clear();
        }
    }

    static Intent window(String type) {
        return new Intent("com.tcl.settings.SHOW_WINDOW").setClassName(TCL, TCL + ".ShowWindowService").putExtra("Type", type)
                // Back leads to the film, not to Android's settings.
                .putExtra("exitStartGoogleSettings", false);
    }

    /** Its list of modes, whatever kind of picture there is. */
    static Intent list() {
        return window("Settings").putExtra("ITEM", "picture_mode");
    }

    /** Empty on a TV that is no such TCL. */
    List<String> names() {
        return names;
    }

    /** Empty while it is not known: the TV says it to nobody, only its own list stands on it. */
    String now() {
        return now;
    }

    /** Looks where TCL's list stands, for the page that shows the modes. */
    void ask() {
        if (names.isEmpty() || !now.isEmpty() || asked) {
            return;
        }
        asked = true;
        main.post(() -> {
            if (!busy) {
                busy = true;
                skin.order(list(), window("sdu"), stands -> {
                    busy = false;
                    if (!wanted.isEmpty()) {
                        order();
                    } else {
                        now = stands;
                        asked = !stands.isEmpty() || ++asks >= MOST_ASKS;
                    }
                });
            } else {
                asked = false;
            }
        });
    }

    /** TCL's own page was on the screen and said which one is on. */
    void seen(String mode) {
        if (!busy && names.contains(mode)) {
            now = mode;
        }
    }

    /** Of several quick presses only the last is ordered. */
    void choose(String name) {
        main.post(() -> {
            now = name;
            wanted = name;
            main.removeCallbacks(order);
            main.postDelayed(order, REST_MS);
        });
    }

    private void order() {
        if (busy) {
            // One at a time: the newest is asked for as soon as this one is through.
            return;
        }
        busy = true;
        String name = wanted;
        skin.order(list().putExtra("MOTION", "SET").putExtra("MOTION_VALUE", name), window("sdu"), stands -> {
            busy = false;
            if (!name.equals(wanted)) {
                order();
            } else if (!stands.isEmpty()) {
                now = stands;
                if (!names.contains(stands)) {
                    // HDR or Dolby: those modes have names of their own.
                    skin.lead(list());
                }
            }
        });
    }
}
