package io.github.algnaas20.sdu;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.AccessibilityServiceInfo;
import android.graphics.Rect;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.os.SystemClock;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;

/**
 * The TV's own settings pages in SDU's look. What no app may change itself (networks, accounts, picture and sound modes,
 * apps) stays the work of the TV's settings app: it is on the screen as always and gets the remote's keys, and what it
 * shows is drawn anew over it ({@link PageReader}) in the same panel as SDU's menu. A side panel over a film stays a side
 * panel, so the film can be seen while its picture is set.
 */
final class SettingsSkin {
    private static final int READ_AGAIN_MS = 45;
    private static final int TYPING_MS = 250;
    /** While a page stands still it is looked at this often: some leave without a word. */
    private static final int STILL_MS = 700;
    /** Between two pages there may be none for a moment. */
    private static final int GONE_MS = 220;
    /** The glass begins so far beside a side panel, out of nothing, so that it has no edge. */
    private static final int SOFT = 110;
    /** A page that shows nothing we can read is given up after this long: better the TV's own than none. */
    private static final int BLIND_MS = 2500;

    private static final List<String> ANDROIDS = List.of("android", "com.android.systemui");

    private final AccessibilityService service;
    private final GlassMenu mirror;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Handler reader;
    private final Runnable read = this::read;
    private final Runnable give = this::hide;
    private boolean waiting;
    private boolean windows;
    private final GlassStrip strip;
    private GlassStage cover;
    private final Rect covered = new Rect();
    private volatile boolean on;
    private String title = "";
    private volatile String app = "";
    /** On the reading thread: since when the page is not there any more; 0 while it is. */
    private long missing;
    private final Consumer<String> gone;
    /** The page is a part of the TV's settings app that TCL wrote: a side panel, also inside Android's own app. */
    private volatile boolean makers;
    /** On a list to pick from: what is chosen there, and what the remote stands on. */
    private String chosen = "";
    private String standing = "";
    /** Where the last side panel lay, for the next one that is about to open. */
    private final Rect lastSide = new Rect();

    /** Told the app that is in front once a page has left without a word. */
    SettingsSkin(AccessibilityService service, PowerPlan power, Consumer<String> gone) {
        this.service = service;
        this.gone = gone;
        mirror = new GlassMenu(service, power);
        strip = new GlassStrip(service);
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
        strip.bodyTint(argb);
    }

    void stop() {
        hide();
        reader.getLooper().quit();
    }

    /** A page of the TV's is about to open: the glass is there before it, so that nothing else is ever seen. */
    void expect(boolean wholeScreen) {
        if (wholeScreen) {
            cover(new Rect(0, 0, 1920, 1080));
        } else if (!lastSide.isEmpty()) {
            cover(new Rect(lastSide));
        }
        waitForPage();
    }

    /** Better the TV's own page than none: nothing of ours stays over what we cannot read. */
    private void waitForPage() {
        main.removeCallbacks(give);
        waiting = true;
        main.postDelayed(give, BLIND_MS);
    }

    private void noMoreWait() {
        main.removeCallbacks(give);
        waiting = false;
    }

    /** Another app came to the front, or another page of the same; page is the name of its class where it is known. */
    void front(String next, String page) {
        boolean ours = knows(next);
        app = ours ? next : "";
        makers = next.equals("com.tcl.settings") || page.startsWith("com.tcl.");
        listen(ours);
        if (ours) {
            waitForPage();
            again();
        } else if (on || cover != null) {
            hide();
        }
    }

    /** OK was pressed on the page. */
    void entered() {
        if (on && !standing.isEmpty()) {
            chosen = standing;
            again();
        }
    }

    /** Something on the page changed or the remote moved on it. */
    void event(AccessibilityEvent event) {
        if (!app.isEmpty()) {
            again();
        }
    }

    private void again() {
        readIn(READ_AGAIN_MS);
    }

    private void readIn(int ms) {
        reader.removeCallbacks(read);
        reader.postDelayed(read, ms);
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
                | AccessibilityServiceInfo.FLAG_INCLUDE_NOT_IMPORTANT_VIEWS
                : windows ? AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS : 0);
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
        boolean asks = false;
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
                asks |= top != null && window.isFocused() && ANDROIDS.contains(String.valueOf(top.getPackageName()));
            }
            if (asks) {
                // Android itself asks something over the page and gets the keys: its question has to be seen.
                main.post(() -> {
                    if (mine.equals(app) && (on || cover != null)) {
                        hide();
                    }
                });
                readIn(TYPING_MS);
                return;
            }
            if (root == null) {
                root = service.getRootInActiveWindow();
            }
            if (root == null || !mine.contentEquals(String.valueOf(root.getPackageName()))) {
                long now = SystemClock.uptimeMillis();
                missing = missing == 0 ? now : missing;
                // No window at all: something is on its way in or out.
                if (now - missing < (on && root != null ? GONE_MS : BLIND_MS)) {
                    readIn(READ_AGAIN_MS * 2);
                } else {
                    missing = 0;
                    String next = root == null ? "" : String.valueOf(root.getPackageName());
                    main.post(() -> {
                        if (mine.equals(app)) {
                            front(next, "");
                            gone.accept(next);
                        }
                    });
                }
                return;
            }
            missing = 0;
            int wide = service.getResources().getDisplayMetrics().widthPixels;
            PageReader.Page page = PageReader.read(root, wide, !makers);
            if (page == null) {
                // Nothing on it that can be read: the page before must not lie over it for long.
                main.post(() -> blind(mine));
                readIn(TYPING_MS);
                return;
            }
            float unit = wide / 1920f;
            Rect place = new Rect(Math.round(page.bounds.left / unit), page.strip ? Math.round(page.bounds.top / unit) : 0,
                    Math.round(page.bounds.right / unit), page.strip ? Math.round(page.bounds.bottom / unit) : 1080);
            if (keyboard > 0) {
                place.bottom = Math.round(keyboard / unit);
            }
            main.post(() -> show(mine, page, place));
            // The keyboard comes and goes without a word to the page.
            readIn(page.typing ? TYPING_MS : STILL_MS);
        } catch (IllegalStateException | NullPointerException gone) {
            // The page changed under the reading; the event behind it reads again.
            again();
        }
    }

    /**
     * The app whose window has the keys, by the names the windows gave when they came. Only one that was there before this
     * service is asked itself, and off the main thread: an app that hangs lets one wait for its answer.
     */
    void whoIsThere(Map<Integer, String> names, Consumer<String> answer) {
        reader.post(() -> {
            List<Integer> there = new ArrayList<>();
            String name = null;
            for (AccessibilityWindowInfo window : service.getWindows()) {
                there.add(window.getId());
                if (window.isFocused()) {
                    name = names.get(window.getId());
                    if (name == null) {
                        AccessibilityNodeInfo root = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                                ? window.getRoot(0) : window.getRoot();
                        name = root == null || root.getPackageName() == null ? null : root.getPackageName().toString();
                    }
                }
            }
            names.keySet().retainAll(there);
            String found = name;
            if (found != null) {
                main.post(() -> answer.accept(found));
            }
        });
    }

    /** Which windows there are, without what is in them; asked for only where the Home key is ours (RemoteKeys.home). */
    void windows(boolean wanted) {
        if (windows != wanted) {
            windows = wanted;
            listen(!app.isEmpty());
        }
    }

    /** For a look from the PC (KeyService.dump). */
    void dump(java.io.PrintWriter out) {
        AccessibilityNodeInfo root = service.getRootInActiveWindow();
        if (root == null) {
            out.println("no window");
            return;
        }
        long since = SystemClock.uptimeMillis();
        PageReader.Page page = PageReader.read(root, service.getResources().getDisplayMetrics().widthPixels, false);
        out.println(root.getPackageName() + " on=" + on + " " + (SystemClock.uptimeMillis() - since) + " ms");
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

    /** The light of Turaif while it covers a page of the TV's own; empty at all other times. For the keyboard (SduKeyboard). */
    static String behind() {
        return covering ? phase() : "";
    }

    private static volatile boolean covering;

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
        covering = place.width() == 1920;
        int soft = place.left > SOFT ? SOFT : 0;
        int rightSoft = place.left == 0 && place.right < 1920 - SOFT ? SOFT : 0;
        cover.soften(soft, rightSoft);
        cover.window(place.left - soft, place.top, place.width() + soft + rightSoft, place.height());
        cover.stage.shift(soft - place.left, -place.top);
        if (fresh) {
            cover.show();
            GlassStage shown = cover;
            Motion.run(shown.fade, .16, shown.stage::light);
        }
    }

    private void blind(String from) {
        if (from.equals(app) && on && !waiting) {
            waitForPage();
        }
    }

    private void show(String from, PageReader.Page page, Rect place) {
        if (!from.equals(app)) {
            return;
        }
        noMoreWait();
        if (page.strip) {
            leave();
            on = true;
            strip.show(place, page.rows, service.getResources().getConfiguration().getLayoutDirection()
                    == android.view.View.LAYOUT_DIRECTION_RTL);
            return;
        }
        strip.hide();
        TvSettings.Setting focus = page.focus < 0 ? null : page.rows.get(page.focus);
        if (page.choice) {
            if (focus != null) {
                standing = focus.name;
                chosen = page.title.equals(title) && on && !chosen.isEmpty() ? chosen : standing;
            }
            for (TvSettings.Setting row : page.rows) {
                row.on = row.name.equals(chosen);
            }
        } else {
            standing = "";
            chosen = "";
        }
        boolean question = page.title.isEmpty();
        if (question && page.rows.size() > 1 && page.rows.get(0).kind == TvSettings.Kind.HEAD) {
            // Its first line is what it is about.
            page.title = page.rows.remove(0).name;
        }
        if (question && !covered.isEmpty()) {
            // It lies over the page that asks, which has to stay out of sight as well.
            int bottom = place.bottom;
            place.union(covered);
            place.bottom = bottom;
        }
        if (place.width() < 1920) {
            lastSide.set(place.left, 0, place.right, 1080);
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
        mirror.reflect(title.isEmpty() ? null : title, groups, focus, same);
    }

    void hide() {
        noMoreWait();
        on = false;
        strip.hide();
        leave();
    }

    /** SDU's own menu opens over the page: two panels at one place are one too many. */
    void veil(boolean behind) {
        mirror.veil(behind);
    }

    /** The panel and what is behind it. */
    private void leave() {
        title = "";
        mirror.close(null);
        if (cover != null) {
            GlassStage gone = cover;
            cover = null;
            covering = false;
            covered.setEmpty();
            double from = gone.stage.light();
            Motion.run(gone.fade, .16, part -> gone.stage.light(from * (1 - part)), gone::hide);
        }
    }
}
