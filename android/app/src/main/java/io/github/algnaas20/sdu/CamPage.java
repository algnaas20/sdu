package io.github.algnaas20.sdu;

import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.os.FileObserver;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.PixelCopy;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.view.View;
import android.webkit.WebView;
import android.widget.FrameLayout;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.FutureTask;

/**
 * Draws the cameras where the page wants them. On Home they lie over the page, in a card that keeps clear of them; a
 * picture that fills the screen lies under the page, which then shows only its words. Main thread, unless it says so.
 */
final class CamPage {
    /** The corners of a picture in its card (--camera-radius in CamerasCard.module.css). */
    private static final float ROUND = 28;
    private static final long FRESH_MS = 5 * 60_000;
    /** One that did not answer is asked again soon: a TV that wakes is up before its network. */
    private static final long SILENT_MS = 15_000;
    /** A recorder locks a user after a few wrong passwords, for half an hour or so. */
    private static final long BARRED_MS = 6 * 60 * 60_000;
    private final Activity home;
    private final FrameLayout root;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Map<String, Screen> screens = new HashMap<>();
    private final FileObserver watch;
    private WebView web;
    private volatile CamStore.Recorder recorder;
    private volatile CamPhone phone;
    private int wanted;
    private boolean fromNotice;
    private long refreshed;
    /** The recorder refused the user: no picture is asked for until it is linked again. */
    private volatile boolean barred;
    /** The clearer picture that is wanted now: one he has left is given up. */
    private volatile int clearing;

    private final class Screen implements SurfaceHolder.Callback {
        final String id;
        final int channel;
        final boolean sharp;
        final boolean below;
        final long from;
        final long to;
        final SurfaceView view;
        CamPlayer player;
        /** Its last picture stays; nothing is decoded for it. */
        boolean held;

        Screen(String id, JSONObject at) {
            this.id = id;
            channel = at.optInt("channel");
            sharp = at.optBoolean("sharp");
            below = at.optBoolean("behind");
            from = at.optLong("from");
            to = at.optLong("to");
            view = new SurfaceView(home);
            view.setFocusable(false);
            // Whoever fills the screen with a camera watches it; the idle card may still come over Home.
            view.setKeepScreenOn(below);
            if (!below) {
                view.setZOrderOnTop(true);
                // Nothing to be seen before the first picture.
                view.getHolder().setFormat(PixelFormat.TRANSLUCENT);
            }
            view.getHolder().addCallback(this);
        }

        void place(JSONObject at) {
            float unit = root.getWidth() / 1920f;
            FrameLayout.LayoutParams place = new FrameLayout.LayoutParams(Math.round((float) at.optDouble("w") * unit),
                    Math.round((float) at.optDouble("h") * unit));
            place.leftMargin = Math.round((float) at.optDouble("x") * unit);
            place.topMargin = Math.round((float) at.optDouble("y") * unit);
            // The page may be laid out from the right; places are always from the left.
            place.gravity = android.view.Gravity.TOP | android.view.Gravity.LEFT;
            if (view.getParent() == null) {
                root.addView(view, below ? 0 : -1, place);
            } else {
                view.setLayoutParams(place);
            }
        }

        @Override
        public void surfaceCreated(SurfaceHolder holder) {
            start();
        }

        /** Once there is something to draw on and somebody to ask, whichever comes last. */
        void start() {
            CamStore.Recorder at = recorder;
            SurfaceHolder holder = view.getHolder();
            if (at != null && player == null && !held && !barred && holder.getSurface() != null && holder.getSurface().isValid()) {
                player = new CamPlayer(home, at, channel, sharp, from, to, holder.getSurface(),
                        below ? 0 : ROUND * root.getWidth() / 1920f, state -> main.post(() -> {
                    if (state == CamPlayer.State.REFUSED) {
                        barred = true;
                        worker.execute(() -> {
                            // A lock says more, and whoever met it has written it down.
                            if (!CamLink.barred(home)) {
                                CamLink.sentAway(home, "refused");
                            }
                        });
                    }
                    if (state == CamPlayer.State.LIVE) {
                        worker.execute(() -> {
                            if (CamLink.silent(home)) {
                                // It plays: what was said of it before is no longer true.
                                refreshed = 0;
                                refresh();
                            }
                        });
                    }
                    if (screens.get(id) == this) {
                        tell("sdu-camera-picture", id, state.name().toLowerCase(java.util.Locale.ROOT));
                    }
                }));
            }
        }

        @Override
        public void surfaceChanged(SurfaceHolder holder, int format, int width, int height) {}

        @Override
        public void surfaceDestroyed(SurfaceHolder holder) {
            if (player != null) {
                player.close();
                player = null;
            }
        }
    }

    CamPage(Activity home, FrameLayout root) {
        this.home = home;
        this.root = root;
        watch = new FileObserver(home.getFilesDir().getPath(), FileObserver.MOVED_TO) {
            @Override
            public void onEvent(int event, String path) {
                if (CamStore.LINK.equals(path) || CamStore.FACTS.equals(path) && barred != CamLink.barred(home)) {
                    know();
                }
                if (CamStore.FACTS.equals(path) || CamStore.EVENTS.equals(path) || CamStore.LINK.equals(path)) {
                    main.post(() -> tell("sdu-cameras", "", ""));
                }
            }
        };
        watch.startWatching();
    }

    void page(WebView shown) {
        web = shown;
        hideAll();
    }

    private void tell(String event, String id, String state) {
        if (web != null) {
            web.evaluateJavascript("window.dispatchEvent(new CustomEvent(" + JSONObject.quote(event) + ",{detail:{id:"
                    + JSONObject.quote(id) + ",state:" + JSONObject.quote(state) + "}}))", null);
        }
    }

    // ---- For the page (its own thread) ------------------------------------------------------------------------------------

    String state() {
        JSONObject facts = CamStore.object(CamStore.read(home, CamStore.FACTS));
        CamPhone open = phone;
        try {
            if (facts.optString("status").isEmpty()) {
                facts.put("status", "none");
            }
            if (open != null && !open.over()) {
                facts.put("phone", open.url());
            }
        } catch (JSONException never) {
            return "{}";
        }
        return facts.toString();
    }

    void choose(String choice) {
        if (!choice.equals(CamStore.read(home, CamStore.CHOICE))) {
            CamStore.write(home, CamStore.CHOICE, choice);
        }
        worker.execute(() -> {
            if (recorder == null) {
                know();
            }
            refresh();
        });
    }

    /** Opens what is kept of the recorder; the pictures that waited for it begin. */
    private void know() {
        recorder = CamStore.recorder(home);
        barred = CamLink.barred(home);
        main.post(() -> {
            for (Screen screen : screens.values()) {
                screen.start();
            }
        });
    }

    private final Runnable askAgain = () -> {
        if (!this.away) {
            worker.execute(this::refresh);
        }
    };

    private void refresh() {
        long now = android.os.SystemClock.elapsedRealtime();
        if (recorder != null && CamStore.object(CamStore.read(home, CamStore.CHOICE)).optBoolean("on")
                && (refreshed == 0 || now - refreshed >= (barred ? BARRED_MS : CamLink.silent(home) ? SILENT_MS : FRESH_MS))) {
            refreshed = now;
            boolean was = barred;
            CamLink.refresh(home);
            barred = CamLink.barred(home);
            if (was && !barred) {
                know();
            }
            if (CamLink.silent(home)) {
                main.removeCallbacks(askAgain);
                main.postDelayed(askAgain, SILENT_MS);
            }
        }
    }

    void link(String typed) {
        JSONObject recorderTyped = CamStore.object(typed);
        worker.execute(() -> CamLink.link(home, recorderTyped.optString("address"), recorderTyped.optString("user"),
                recorderTyped.optString("password")));
    }

    void unlink() {
        worker.execute(() -> {
            recorder = null;
            refreshed = 0;
            CamStore.unlink(home);
        });
    }

    void phone(boolean on) {
        worker.execute(() -> {
            CamPhone open = phone;
            if (on && (open == null || open.over())) {
                phone = CamPhone.open(home);
            } else if (!on && open != null) {
                open.close();
                phone = null;
            }
            main.post(() -> tell("sdu-cameras", "", ""));
        });
    }

    /** JSON { what: "tunes" | "tune" | "about" | "clips" | "watch" | "film" | "clear" | "pair" | "pairOn" | "zone" | "moment", … }; the answer comes as an event with this number. */
    void ask(int id, String question) {
        JSONObject asked = CamStore.object(question);
        if (asked.optString("what").equals("clear")) {
            clearing = id;
        } else if (asked.optString("what").equals("live")) {
            // He looks at the live picture again: the clearer one is no longer wanted.
            clearing = 0;
            return;
        }
        worker.execute(() -> {
            String answer = "null";
            CamStore.Recorder at = recorder;
            int channel = asked.optInt("channel");
            if (at != null && !barred) {
                try {
                    answer = answer(new CamRecorder(at), asked, channel, id);
                } catch (java.io.IOException | JSONException refused) {
                    android.util.Log.i("SDU", "Camera " + channel + ": " + refused);
                }
            }
            String said = answer;
            main.post(() -> tell("sdu-camera-answer", String.valueOf(id), said));
        });
    }

    private String answer(CamRecorder asks, JSONObject asked, int channel, int id) throws java.io.IOException, JSONException {
        switch (asked.optString("what")) {
            case "tune":
                return "{\"taken\":" + asks.tune(channel, asked.optJSONObject("change") == null ? new JSONObject()
                        : asked.optJSONObject("change")) + "}";
            case "tunes":
                return asks.tunes(channel).toString();
            case "watch":
                return "{\"taken\":" + new CamAbout(asks).watch(channel) + "}";
            case "moment":
                byte[] still = new CamAbout(asks).still(channel, asked.optLong("from"));
                return still == null ? "null" : JSONObject.quote("data:image/jpeg;base64,"
                        + android.util.Base64.encodeToString(still, android.util.Base64.NO_WRAP));
            case "zone":
                return "{\"taken\":" + new CamAbout(asks).zone(channel, asked.optString("zone")) + "}";
            case "pair":
                return new CamAbout(asks).pair().toString();
            case "pairOn":
                return "{\"taken\":" + new CamAbout(asks).pairOn() + "}";
            case "about":
                return new CamAbout(asks).about(online()).toString();
            case "clear":
                String picture = clear(channel, asked, id);
                return picture == null ? "null" : JSONObject.quote(picture);
            case "film":
                return "{\"taken\":" + asks.film(channel, asked.optInt("quality"), asked.optInt("rate")) + "}";
            case "clips":
                return new CamAbout(asks).clips(online(), asked.optLong("from"), asked.optLong("to")).toString();
            default:
                return "null";
        }
    }

    /** The live picture stands still meanwhile: a video chip has no room for two streams of this size. */
    private String clear(int channel, JSONObject asked, int id) {
        CamStore.Recorder at = recorder;
        List<Screen> held = hold(true, null);
        try {
            return CamClear.of(at, channel, asked.optDouble("x", .5), asked.optDouble("y", .5), Math.max(2, asked.optDouble("times", 2)),
                    () -> clearing == id);
        } finally {
            hold(false, held);
        }
    }

    private List<Screen> hold(boolean on, List<Screen> those) {
        List<Screen> large = new ArrayList<>();
        List<CamPlayer> players = new ArrayList<>();
        FutureTask<Void> turn = new FutureTask<>(() -> {
            for (Screen screen : on ? new ArrayList<>(screens.values()) : those) {
                screen.held = on;
                if (on && screen.player != null) {
                    players.add(screen.player);
                    screen.player = null;
                } else if (!on && screens.get(screen.id) == screen) {
                    screen.start();
                }
                large.add(screen);
            }
            return null;
        });
        main.post(turn);
        try {
            turn.get();
        } catch (InterruptedException | java.util.concurrent.ExecutionException closing) {
            return large;
        }
        for (CamPlayer player : players) {
            player.close();
        }
        return large;
    }

    private List<Integer> online() {
        return CamStore.online(home);
    }

    /** Home is not in front. */
    private boolean away;

    /** JSON [{ id, channel, sharp, behind, x, y, w, h }], in pixels of a page 1920 wide: these and no others. */
    void show(String views) {
        JSONArray list = CamStore.list(views);
        main.post(() -> {
            if (away) {
                // Asked for before the page knew that Home had been left. It asks again when it is back; what is hung up now
                // would stand over the greeting when the TV is switched on.
                return;
            }
            Set<String> stay = new HashSet<>();
            boolean below = false;
            for (int index = 0; index < list.length(); index++) {
                JSONObject at = list.optJSONObject(index);
                if (at == null || root.getWidth() == 0) {
                    continue;
                }
                String id = at.optString("id");
                Screen screen = screens.get(id);
                if (screen == null) {
                    screen = new Screen(id, at);
                    screens.put(id, screen);
                }
                screen.place(at);
                stay.add(id);
                below |= screen.below;
            }
            for (String id : new HashSet<>(screens.keySet())) {
                if (!stay.contains(id)) {
                    remove(id);
                }
            }
            if (web != null) {
                web.setBackgroundColor(below ? Color.TRANSPARENT : Color.BLACK);
            }
        });
    }

    /** The camera a notice was answered for, once; 0 when there is none. */
    int wanted() {
        int channel = wanted;
        wanted = 0;
        return channel;
    }

    /** Back from a camera that was opened over an app: that app goes on where it was. */
    void back() {
        main.post(() -> {
            if (fromNotice) {
                fromNotice = false;
                home.moveTaskToBack(true);
            }
        });
    }

    // ---- For the activity -------------------------------------------------------------------------------------------------

    void open(int channel) {
        wanted = channel;
        fromNotice = true;
        tell("sdu-camera-open", String.valueOf(channel), "");
    }

    /** Home is not in front: nothing of the cameras stays on the screen, and nothing new comes. */
    void left() {
        away = true;
        hideAll();
    }

    void resumed() {
        away = false;
        CamPlayer.chip(Settings.Global.getInt(home.getContentResolver(), "sdu_camera_chip", -1));
        worker.execute(this::refresh);
    }

    private void remove(String id) {
        Screen screen = screens.remove(id);
        if (screen != null) {
            screen.view.setVisibility(View.GONE);
            root.removeView(screen.view);
        }
    }

    /** The small pictures as they are now, each at its place in a picture of the whole page; then says so. */
    void copy(Bitmap page, Runnable done) {
        List<Screen> seen = new ArrayList<>();
        for (Screen screen : screens.values()) {
            if (!screen.below && screen.player != null && screen.view.getWidth() > 0
                    && screen.view.getHolder().getSurface().isValid()) {
                seen.add(screen);
            }
        }
        copy(page, seen, done);
    }

    private void copy(Bitmap page, List<Screen> left, Runnable done) {
        if (left.isEmpty()) {
            done.run();
            return;
        }
        Screen next = left.remove(0);
        float x = next.view.getLeft();
        float y = next.view.getTop();
        Bitmap own = Bitmap.createBitmap(next.view.getWidth(), next.view.getHeight(), Bitmap.Config.ARGB_8888);
        try {
            PixelCopy.request(next.view, own, result -> {
                if (result == PixelCopy.SUCCESS) {
                    new Canvas(page).drawBitmap(own, x, y, null);
                }
                own.recycle();
                copy(page, left, done);
            }, main);
        } catch (IllegalArgumentException gone) {
            copy(page, left, done);
        }
    }

    void hideAll() {
        for (String id : new HashSet<>(screens.keySet())) {
            remove(id);
        }
    }

    void close() {
        watch.stopWatching();
        hideAll();
        worker.shutdownNow();
        CamPhone open = phone;
        if (open != null) {
            open.close();
        }
    }
}
