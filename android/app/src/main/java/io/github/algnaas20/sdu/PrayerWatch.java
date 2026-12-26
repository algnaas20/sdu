package io.github.algnaas20.sdu;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.HashSet;
import java.util.Set;

/**
 * Knows when the next prayer begins, from the plan Home leaves (shared/prayer/prayerCall.ts, PrayerPlan: two weeks of
 * them), and keeps the recordings the owner chose on the TV. Main thread, but for the fetching.
 */
final class PrayerWatch {
    interface Caller {
        void call(Moment moment);
    }

    /** One prayer, ready to be shown and heard. */
    static final class Moment {
        String title;
        String name;
        String time;
        String stop;
        /** Whose voice: the muezzin and his mosque; empty without one. */
        String by = "";
        /** Null: without a voice. */
        String sound;
        float volume;
    }

    static final String PLAN = "prayer-plan.json";
    /** Written anew: show one now, "fajr" for the dawn's. */
    static final String SAMPLE = "prayer-sample";
    private static final String FOLDER = "adhan";
    /** Later than this it is no longer the beginning of the prayer. */
    private static final long LATE_MS = 90_000;
    /** The clock of a waiting task stands still while the TV sleeps. */
    private static final long LOOK_MS = 20 * 60_000;
    private static final int MOST_BYTES = 24 * 1024 * 1024;

    private final Context context;
    private final Caller caller;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable look = this::look;
    private JSONObject plan = new JSONObject();
    private long called;
    private Thread fetching;
    private final BroadcastReceiver clock = new BroadcastReceiver() {
        @Override
        public void onReceive(Context from, Intent intent) {
            look();
        }
    };

    PrayerWatch(Context context, Caller caller) {
        this.context = context;
        this.caller = caller;
    }

    void start() {
        IntentFilter changes = new IntentFilter(Intent.ACTION_SCREEN_ON);
        changes.addAction(Intent.ACTION_TIME_CHANGED);
        changes.addAction(Intent.ACTION_TIMEZONE_CHANGED);
        context.registerReceiver(clock, changes);
        choose();
    }

    void stop() {
        context.unregisterReceiver(clock);
        main.removeCallbacksAndMessages(null);
        if (fetching != null) {
            fetching.interrupt();
        }
    }

    /** Whether Home asked for calls at all: then the service has to be there. */
    static boolean wanted(Context context) {
        String alerts = CamStore.object(CamStore.read(context, PLAN)).optString("alerts", "off");
        return !alerts.equals("off") && !alerts.isEmpty();
    }

    /** Home left another plan. */
    void choose() {
        plan = CamStore.object(CamStore.read(context, PLAN));
        look();
        keep();
    }

    String alerts() {
        return plan.optString("alerts", "off");
    }

    boolean quietOver(String app) {
        JSONArray apps = plan.optJSONArray("except");
        for (int index = 0; apps != null && index < apps.length(); index++) {
            if (app.equals(apps.optString(index))) {
                return true;
            }
        }
        return false;
    }

    private void look() {
        main.removeCallbacks(look);
        JSONArray moments = plan.optJSONArray("moments");
        if (alerts().equals("off") || moments == null) {
            return;
        }
        long now = System.currentTimeMillis();
        long next = LOOK_MS;
        for (int index = 0; index < moments.length(); index++) {
            JSONObject moment = moments.optJSONObject(index);
            long at = moment == null ? 0 : moment.optLong("at");
            if (at > now) {
                next = Math.min(next, at - now + 20);
                break;
            }
            if (now - at < LATE_MS && at > called) {
                called = at;
                caller.call(read(moment));
            }
        }
        main.postDelayed(look, next);
    }

    /** The next one of its kind as if it began now, for the owner to see and hear it. */
    Moment sample() {
        boolean fajr = "fajr".equals(CamStore.read(context, SAMPLE));
        JSONArray moments = plan.optJSONArray("moments");
        for (int index = 0; moments != null && index < moments.length(); index++) {
            if (moments.optJSONObject(index).optBoolean("fajr") == fajr) {
                return read(moments.optJSONObject(index));
            }
        }
        return null;
    }

    private Moment read(JSONObject from) {
        Moment moment = new Moment();
        JSONObject words = plan.optJSONObject("words");
        moment.title = words == null ? "" : words.optString("title");
        moment.stop = words == null ? "" : words.optString("stop");
        moment.name = from.optString("name");
        moment.time = from.optString("time");
        JSONObject sound = plan.optJSONObject(from.optBoolean("fajr") ? "fajr" : "usual");
        if (sound != null && sound.optString("url").startsWith("https://")) {
            File kept = file(sound.optString("url"));
            moment.sound = kept.isFile() ? kept.getPath() : sound.optString("url");
            moment.by = sound.optString("by");
            moment.volume = (float) Math.max(0, Math.min(1, sound.optDouble("volume", 1)));
        }
        return moment;
    }

    // ---- The recordings ---------------------------------------------------------------------------------------------------

    private File file(String url) {
        return new File(new File(context.getFilesDir(), FOLDER), Integer.toHexString(url.hashCode()) + ".mp3");
    }

    /** Fetches what is missing, once, and drops what is no longer chosen. */
    private void keep() {
        if (alerts().equals("off") || fetching != null && fetching.isAlive()) {
            return;
        }
        JSONObject wanted = plan;
        fetching = new Thread(() -> {
            Set<String> names = new HashSet<>();
            for (String which : new String[] {"usual", "fajr"}) {
                JSONObject sound = wanted.optJSONObject(which);
                String url = sound == null ? "" : sound.optString("url");
                if (url.startsWith("https://")) {
                    names.add(file(url).getName());
                    fetch(url);
                }
            }
            File[] kept = new File(context.getFilesDir(), FOLDER).listFiles();
            for (File old : kept == null ? new File[0] : kept) {
                if (!names.contains(old.getName()) && !old.delete()) {
                    Log.w("SDU", "Adhan: an old one stays");
                }
            }
            if (wanted != plan) {
                // Chosen anew while this one was still on its way.
                main.post(this::keep);
            }
        }, "sdu-adhan");
        fetching.start();
    }

    private void fetch(String url) {
        File kept = file(url);
        if (kept.isFile()) {
            return;
        }
        File part = new File(kept.getPath() + ".part");
        try {
            Files.createDirectories(kept.getParentFile().toPath());
            HttpURLConnection line = (HttpURLConnection) new URL(url).openConnection();
            line.setConnectTimeout(20_000);
            line.setReadTimeout(30_000);
            try (InputStream from = line.getInputStream()) {
                long size = line.getContentLengthLong();
                if (line.getResponseCode() != 200 || size > MOST_BYTES) {
                    throw new IOException("answer " + line.getResponseCode());
                }
                long came = Files.copy(from, part.toPath(), StandardCopyOption.REPLACE_EXISTING);
                if (size > 0 && came != size || came < 100_000) {
                    throw new IOException("cut short");
                }
                Files.move(part.toPath(), kept.toPath(), StandardCopyOption.REPLACE_EXISTING);
            } finally {
                line.disconnect();
            }
        } catch (IOException later) {
            // It plays from the network until then; the next look at the plan tries again.
            Log.w("SDU", "Adhan: " + later.getMessage());
        }
    }
}
