package io.github.algnaas20.sdu;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.AccessibilityServiceInfo;
import android.graphics.Rect;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;

/**
 * The TV's own settings pages in SDU's look. What no app may change itself (networks, accounts, picture and sound modes,
 * apps) stays the work of the TV's settings app: it is on the screen as always and gets the remote's keys, and what it
 * shows is drawn anew over it ({@link PageReader}) in the same panel as SDU's menu. A side panel over a film stays a side
 * panel, so the film can be seen while its picture is set.
 */
final class SettingsSkin {
    private static final int READ_AGAIN_MS = 45;
    private static final int TYPING_MS = 250;
    /** A page that shows nothing we can read is given up after this long: better the TV's own than none. */
    private static final int BLIND_MS = 2500;

    private final AccessibilityService service;
    private final GlassMenu mirror;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Handler reader;
    private final Runnable read = this::read;
    private final Runnable give = this::hide;
    private GlassStage cover;
    private final Rect covered = new Rect();
    private boolean on;
    private String title = "";
    private volatile String app = "";

    SettingsSkin(AccessibilityService service, PowerPlan power) {
        this.service = service;
        mirror = new GlassMenu(service, power);
        HandlerThread thread = new HandlerThread("glass-read");
        thread.start();
        reader = new Handler(thread.getLooper());
    }

    /** Whose pages are drawn anew. */
    static boolean knows(String app) {
        return app.equals("com.android.tv.settings") || app.equals("com.tcl.settings");
    }

    boolean on() {
        return on;
    }

    void bodyTint(int argb) {
        mirror.bodyTint(argb);
    }

    void stop() {
        hide();
        reader.getLooper().quit();
    }

    /** A page of the TV's is about to open: the glass is there before it, so that nothing else is ever seen. */
    void expect(boolean wholeScreen) {
        if (wholeScreen) {
            cover(new Rect(0, 0, 1920, 1080));
        }
        main.removeCallbacks(give);
        main.postDelayed(give, BLIND_MS);
    }

    /** Another app came to the front, or another page of the same. */
    void front(String next) {
        boolean ours = knows(next);
        app = ours ? next : "";
        listen(ours);
        if (ours) {
            main.removeCallbacks(give);
            main.postDelayed(give, BLIND_MS);
            again();
        } else if (on || cover != null) {
            hide();
        }
    }

    /** Something on the page changed or the remote moved on it. */
    void event(AccessibilityEvent event) {
        if (!app.isEmpty()) {
            again();
        }
    }

    private void again() {
        reader.removeCallbacks(read);
        reader.postDelayed(read, READ_AGAIN_MS);
    }

    /** What is on the screen is asked for only while a settings page is there; otherwise the service hears names alone. */
    private void listen(boolean closely) {
        AccessibilityServiceInfo info = service.getServiceInfo();
        if (info == null) {
            return;
        }
        int wanted = AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED | (closely ? AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED
                | AccessibilityEvent.TYPE_VIEW_FOCUSED | AccessibilityEvent.TYPE_VIEW_SELECTED | AccessibilityEvent.TYPE_VIEW_SCROLLED
                | AccessibilityEvent.TYPE_WINDOWS_CHANGED : 0);
        int flags = AccessibilityServiceInfo.FLAG_REQUEST_FILTER_KEY_EVENTS | (closely
                ? AccessibilityServiceInfo.FLAG_REPORT_VIEW_IDS | AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS
                | AccessibilityServiceInfo.FLAG_INCLUDE_NOT_IMPORTANT_VIEWS : 0);
        if (info.eventTypes != wanted || info.flags != flags) {
            info.eventTypes = wanted;
            info.flags = flags;
            service.setServiceInfo(info);
        }
    }

    // ---- On the reading thread --------------------------------------------------------------------------------------------

    private void read() {
        String mine = app;
        if (mine.isEmpty()) {
            return;
        }
        AccessibilityNodeInfo root = null;
        int keyboard = 0;
        try {
            for (AccessibilityWindowInfo window : service.getWindows()) {
                AccessibilityNodeInfo top = window.getRoot();
                if (window.getType() == AccessibilityWindowInfo.TYPE_INPUT_METHOD) {
                    Rect place = new Rect();
                    window.getBoundsInScreen(place);
                    keyboard = place.top;
                } else if (root == null && top != null && mine.contentEquals(String.valueOf(top.getPackageName()))) {
                    root = top;
                }
            }
            if (root == null) {
                root = service.getRootInActiveWindow();
            }
            if (root == null || !mine.contentEquals(String.valueOf(root.getPackageName()))) {
                return;
            }
            int wide = service.getResources().getDisplayMetrics().widthPixels;
            PageReader.Page page = PageReader.read(root, wide, mine.equals("com.android.tv.settings"));
            if (page == null) {
                return;
            }
            float unit = wide / 1920f;
            Rect place = new Rect(Math.round(page.bounds.left / unit), 0, Math.round(page.bounds.right / unit), 1080);
            if (keyboard > 0) {
                place.bottom = Math.round(keyboard / unit);
            }
            main.post(() -> show(mine, page, place));
        } catch (IllegalStateException | NullPointerException gone) {
            // The page changed under the reading; the event behind it reads again.
            again();
        }
    }

    /** For a look from the PC (KeyService.dump). */
    void dump(java.io.PrintWriter out) {
        AccessibilityNodeInfo root = service.getRootInActiveWindow();
        if (root == null) {
            out.println("no window");
            return;
        }
        long since = android.os.SystemClock.uptimeMillis();
        PageReader.Page page = PageReader.read(root, service.getResources().getDisplayMetrics().widthPixels, false);
        out.println(root.getPackageName() + " on=" + on + " " + (android.os.SystemClock.uptimeMillis() - since) + " ms");
        if (page != null) {
            out.println(page.title + " " + page.bounds + " focus=" + page.focus + " typing=" + page.typing);
            for (TvSettings.Setting row : page.rows) {
                out.println(row.kind + " " + row.name + " | " + row.shown + " | " + row.help + (row.on ? " ON" : ""));
            }
        }
    }

    // ---- On the main thread -----------------------------------------------------------------------------------------------

    private static String phase() {
        int hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        return hour < 5 || hour >= 19 ? "night" : hour < 7 ? "dawn" : hour < 15 ? "asr" : hour < 17 ? "sunset" : "dusk";
    }

    /** The place of the page under Turaif's sky, so that the TV's own colours are never seen. */
    private void cover(Rect place) {
        if (cover != null && covered.equals(place)) {
            return;
        }
        boolean fresh = cover == null;
        if (fresh) {
            cover = new GlassStage(service, "SDU page", true, 0, 0, 1920, 1080);
            cover.scene(cover.stage, phase());
        }
        covered.set(place);
        cover.window(place.left, place.top, place.width(), place.height());
        cover.stage.shift(-place.left, -place.top);
        if (fresh) {
            cover.show();
            GlassStage shown = cover;
            Motion.run("skin", .16, shown.stage::light);
        }
    }

    private void show(String from, PageReader.Page page, Rect place) {
        if (!from.equals(app)) {
            return;
        }
        main.removeCallbacks(give);
        boolean question = page.title.isEmpty();
        if (question && !covered.isEmpty()) {
            // It lies over the page that asks, which has to stay out of sight as well.
            int bottom = place.bottom;
            place.union(covered);
            place.bottom = bottom;
        }
        cover(place);
        on = true;
        List<List<TvSettings.Setting>> groups = new ArrayList<>();
        List<TvSettings.Setting> group = new ArrayList<>();
        for (TvSettings.Setting row : page.rows) {
            if (row.kind == TvSettings.Kind.HEAD && !group.isEmpty()) {
                groups.add(group);
                group = new ArrayList<>();
            }
            group.add(row);
        }
        groups.add(group);
        boolean same = page.title.equals(title);
        title = page.title;
        mirror.above(place.bottom);
        if (page.typing) {
            // The keyboard comes and goes without a word to the page.
            reader.removeCallbacks(read);
            reader.postDelayed(read, TYPING_MS);
        }
        mirror.reflect(question ? null : title, groups, page.focus < 0 ? null : page.rows.get(page.focus), same);
    }

    void hide() {
        main.removeCallbacks(give);
        on = false;
        title = "";
        mirror.close(null);
        if (cover != null) {
            GlassStage gone = cover;
            cover = null;
            covered.setEmpty();
            Motion.run("skin", .16, part -> gone.stage.light(1 - part), gone::hide);
        }
    }
}
