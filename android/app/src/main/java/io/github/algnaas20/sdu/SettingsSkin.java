package io.github.algnaas20.sdu;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.AccessibilityServiceInfo;
import android.graphics.Bitmap;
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
import java.util.function.Supplier;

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
    /** The settings app itself may have to start first. */
    private static final int START_MS = 6500;
    /** So long the light may stand where the TV's own remote is not yet. */
    private static final int AHEAD_MS = 450;
    private static final int LEAVING_MS = 2500;

    private static final List<String> ANDROIDS = List.of("android", "com.android.systemui");

    private final AccessibilityService service;
    private final GlassMenu mirror;
    /** SDU's own menu, from which he may have come. */
    private GlassMenu menu;
    /** The page as it was read last, and the row the light went to before the TV's own remote was there. */
    private volatile PageReader.Page last;
    private volatile TvSettings.Setting ahead;
    private volatile long aheadAt;
    /** When he went back from the TV's own pages to the menu. */
    private long leaving;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Handler reader;
    private final Runnable read = this::read;
    private final Runnable give = this::hide;
    private boolean waiting;
    private boolean windows;
    private final GlassStrip strip;
    private GlassStage cover;
    /** The cover before it is needed: a window that comes later would lie over the menu. */
    private GlassStage under;
    /** Home as it was when he went into a page of the TV's own from there. */
    private Bitmap home;
    private final Rect covered = new Rect();
    private volatile boolean on;
    private String title = "";
    private volatile String app = "";
    /** On the reading thread: since when the page is not there any more; 0 while it is. */
    private long missing;
    private final Consumer<String> gone;
    private final Supplier<String> inFront;
    /** The page is a part of the TV's settings app that TCL wrote: a side panel, also inside Android's own app. */
    private volatile boolean makers;
    /** On a list to pick from: what is chosen there, and what the remote stands on. */
    private String chosen = "";
    private String standing = "";
    /** Where the last side panel lay, for the next one that is about to open. */
    private final Rect lastSide = new Rect();

    /** Told the app that is in front once a page has left without a word. */
    SettingsSkin(AccessibilityService service, PowerPlan power, Supplier<String> inFront, Consumer<String> gone) {
        this.service = service;
        this.inFront = inFront;
        this.gone = gone;
        mirror = new GlassMenu(service, power);
        strip = new GlassStrip(service);
        mirror.follow(this::stood);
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

    /** Whether Home is what the menu lies over. */
    boolean overHome() {
        return cover == null && inFront.get().equals(service.getPackageName());
    }

    void from(GlassMenu asked) {
        menu = asked;
    }

    // ---- The remote: the light never waits for the TV's page --------------------------------------------------------------

    /** Where the light went. The TV's own remote follows; of several steps only the last is asked for. */
    private void stood(TvSettings.Setting row) {
        ahead = row;
        aheadAt = SystemClock.uptimeMillis();
        reader.removeCallbacks(follow);
        reader.post(follow);
    }

    private final Runnable follow = () -> {
        AccessibilityNodeInfo node = nodeOf(ahead);
        if (node != null && !node.isFocused()) {
            node.performAction(AccessibilityNodeInfo.ACTION_FOCUS);
        }
    };

    private AccessibilityNodeInfo nodeOf(TvSettings.Setting row) {
        PageReader.Page page = last;
        if (page == null || row == null) {
            return null;
        }
        AccessibilityNodeInfo own = page.nodes.get(row);
        if (own != null) {
            return own;
        }
        for (TvSettings.Setting one : page.rows) {
            if (one.id.equals(row.id) && one.kind == row.kind) {
                return page.nodes.get(one);
            }
        }
        return null;
    }

    private boolean aheadStill() {
        return ahead != null && SystemClock.uptimeMillis() - aheadAt < AHEAD_MS;
    }

    /** What the key does on a page of the TV's own; null when the page itself is to have it. */
    Runnable does(int code) {
        PageReader.Page page = last;
        if (!on || page == null || page.strip || page.typing) {
            return null;
        }
        if (mirror.walks(code)) {
            return () -> mirror.down(code);
        }
        if (code == android.view.KeyEvent.KEYCODE_BACK && menu != null && menu.stashed() && mirror.atFirst()) {
            return () -> {
                GlassMenu under = menu;
                app = "";
                leaving = SystemClock.uptimeMillis();
                hide();
                service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK);
                under.unstash();
            };
        }
        if ((code == android.view.KeyEvent.KEYCODE_DPAD_CENTER || code == android.view.KeyEvent.KEYCODE_ENTER) && aheadStill()) {
            // Pressed before the TV's own remote has arrived there: the row itself is pressed.
            AccessibilityNodeInfo node = nodeOf(ahead);
            if (node != null && node.isClickable()) {
                return () -> {
                    entered();
                    reader.post(() -> node.performAction(AccessibilityNodeInfo.ACTION_CLICK));
                };
            }
        }
        return null;
    }

    void up(int code) {
        mirror.up(code);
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
    void expect(Bitmap picture) {
        leaving = 0;
        if (picture != null && cover == null) {
            home = picture;
            cover(new Rect(0, 0, 1920, 1080));
        } else if (!lastSide.isEmpty()) {
            cover(new Rect(lastSide));
        }
        waitForPage(START_MS);
    }

    /** Better the TV's own page than none: nothing of ours stays over what we cannot read. */
    private void waitForPage(int ms) {
        main.removeCallbacks(give);
        waiting = true;
        main.postDelayed(give, ms);
    }

    private void noMoreWait() {
        main.removeCallbacks(give);
        waiting = false;
    }

    /** Another app came to the front, or another page of the same; page is the name of its class where it is known. */
    void front(String next, String page) {
        boolean ours = knows(next);
        if (ours && SystemClock.uptimeMillis() - leaving < LEAVING_MS && menu != null && menu.shown()) {
            // Another page of its own lay under the one he left: that one goes as well.
            service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK);
            return;
        }
        app = ours ? next : "";
        makers = next.equals("com.tcl.settings") || page.startsWith("com.tcl.");
        listen(ours);
        if (ours) {
            waitForPage(BLIND_MS);
            again();
        } else if (on || cover != null) {
            hide();
        }
        if (!ours && menu != null && menu.stashed()) {
            menu.forget();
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
            last = page;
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

    /** He went back before the page had come. */
    void abandon() {
        leaving = SystemClock.uptimeMillis();
        boolean there = !app.isEmpty();
        app = "";
        if (cover != null) {
            // Back under the menu, which stands there still.
            under = cover;
            cover = null;
            home = null;
            covering = false;
            covered.setEmpty();
            Motion.stop(under.fade);
            under.stage.clear();
            under.window(0, 0, 1, 1);
        }
        hide();
        if (there) {
            service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK);
        }
    }

    /** SDU's menu is about to open: the cover takes its place under it, as small as a window can be. */
    void ready() {
        if (cover == null && under == null) {
            under = new GlassStage(service, "SDU page", true, 0, 0, 1920, 1080);
            under.window(0, 0, 1, 1);
            under.show();
        }
    }

    /** The menu closed, and no page was asked for. */
    void done() {
        if (under != null) {
            under.hide();
            under = null;
        }
    }

    /** The place of the page under Home as it was, or under Turaif's sky, so that the TV's own colours are never seen. */
    private void cover(Rect at) {
        Rect place = home == null ? at : new Rect(0, 0, 1920, 1080);
        if (cover != null && covered.equals(place)) {
            return;
        }
        boolean fresh = cover == null;
        if (fresh) {
            cover = under == null ? new GlassStage(service, "SDU page", true, 0, 0, 1920, 1080) : under;
            under = null;
        }
        boolean whole = place.width() == 1920;
        if (fresh || whole != covering) {
            cover.stage.clear();
            if (home != null) {
                cover.whole(cover.stage, home);
            } else if (whole) {
                cover.scene(cover.stage, phase());
            } else {
                // The page lies beside what is playing: darkness hides it best, and the rest stays in sight.
                cover.plate(cover.stage, 0, 0, 1920, 1080, 1, 0xFF0B0909);
            }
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
            waitForPage(BLIND_MS);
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
        TvSettings.Setting there = page.focus < 0 ? null : page.rows.get(page.focus);
        TvSettings.Setting before = aheadStill() ? ahead : null;
        if (before != null && there != null && there.id.equals(before.id)) {
            // The TV's own remote has arrived.
            ahead = null;
            before = null;
        }
        TvSettings.Setting focus = there;
        for (TvSettings.Setting row : page.rows) {
            if (before != null && row.id.equals(before.id) && row.kind == before.kind) {
                focus = row;
            }
        }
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
        if (menu != null && menu.leading()) {
            menu.stash();
        }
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
        last = null;
        ahead = null;
        mirror.close(null);
        if (cover != null) {
            GlassStage gone = cover;
            cover = null;
            home = null;
            covering = false;
            covered.setEmpty();
            double from = gone.stage.light();
            Motion.run(gone.fade, .16, part -> gone.stage.light(from * (1 - part)), gone::hide);
        }
    }
}
