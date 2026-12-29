package io.github.algnaas20.sdu;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Listens to what the recorder says it sees, over one quiet connection, while the owner has the cameras on. The recorder
 * itself tells people and cars apart (AcuSense); nothing of that is done here. Lives in the process of KeyService.
 */
final class CamWatch {
    interface Seer {
        /** Main thread: something new that moved, a person or a car, and its picture a moment later or null. */
        void seen(CamEvents.Seen seen, String name, Later picture);

        /** The app in front. */
        String front();
    }

    interface Later {
        /** Off the main thread; may take a few seconds. */
        byte[] get();
    }

    /** The recorder says something at least every few seconds. */
    private static final int SILENT_MS = 90_000;
    private static final int[] AGAIN_MS = {2000, 5000, 15_000, 30_000, 60_000};
    /** One notice for one kind at one camera in this time; the log has them all. */
    private static final long QUIET_MS = 60_000;
    private static final String END = "</EventNotificationAlert>";

    private final Context context;
    private final CamKeep keeps;
    private final Seer seer;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Map<String, Long> told = new HashMap<>();
    private Thread thread;
    private Thread reader;
    private volatile Socket line;
    private volatile int turn;
    /** What was seen, kept once for both threads. */
    private volatile CamEvents events;
    private JSONObject choice = new JSONObject();

    CamWatch(Context context, Seer seer) {
        this.context = context;
        keeps = new CamKeep(context);
        this.seer = seer;
    }

    /** Reads the owner's choice and the link again; main thread. */
    void choose() {
        choice = CamStore.object(CamStore.read(context, CamStore.CHOICE));
        stop();
        if (choice.optBoolean("on") && !CamStore.read(context, CamStore.LINK).isEmpty() && !CamLink.barred(context)) {
            int mine = turn;
            thread = new Thread(() -> run(mine), "sdu-camera-events");
            thread.start();
            reader = new Thread(() -> read(mine), "sdu-camera-log");
            reader.start();
        }
    }

    void stop() {
        turn++;
        Socket open = line;
        if (open != null) {
            try {
                open.close();
            } catch (IOException gone) {
                // It is.
            }
        }
        if (thread != null) {
            thread.interrupt();
            thread = null;
        }
        if (reader != null) {
            reader.interrupt();
            reader = null;
        }
    }

    private void run(int mine) {
        CamStore.Recorder recorder = CamStore.recorder(context);
        if (recorder == null) {
            return;
        }
        CamEvents events = new CamEvents(context);
        this.events = events;
        for (int tries = 0; mine == turn; tries++) {
            CamRecorder asks = new CamRecorder(recorder);
            long since = android.os.SystemClock.elapsedRealtime();
            try {
                try {
                    listen(asks, events, mine);
                } catch (CamRecorder.Again once) {
                    // It hung up after its question; the same one knows the answer now.
                    listen(asks, events, mine);
                }
            } catch (CamStream.Refused no) {
                Log.w("SDU", "Camera events: " + no.getMessage());
                CamLink.sentAway(context, "refused");
                return;
            } catch (IOException | RuntimeException gone) {
                Log.i("SDU", "Camera events: " + gone);
            }
            if (android.os.SystemClock.elapsedRealtime() - since > SILENT_MS) {
                tries = 0;
            }
            if (mine != turn) {
                return;
            }
            if (tries == 3) {
                recorder = CamLink.moved(context, recorder);
            }
            try {
                Thread.sleep(AGAIN_MS[Math.max(0, Math.min(tries, AGAIN_MS.length - 1))]);
            } catch (InterruptedException end) {
                return;
            }
        }
    }

    private void listen(CamRecorder asks, CamEvents events, int mine) throws IOException {
        try (Socket socket = new Socket()) {
            line = socket;
            CamRecorder.Answer answer = asks.open(socket, "/ISAPI/Event/notification/alertStream", SILENT_MS);
            if (answer.status == 401 || answer.status == 403) {
                throw new CamStream.Refused();
            }
            if (answer.status != 200) {
                throw new IOException("Events " + answer.status);
            }
            StringBuilder text = new StringBuilder();
            byte[] part = new byte[8192];
            InputStream in = answer.body;
            while (mine == turn) {
                int more = in.read(part);
                if (more < 0) {
                    throw new EOFException("The recorder ended its events");
                }
                text.append(new String(part, 0, more, StandardCharsets.UTF_8));
                int end;
                while ((end = text.indexOf(END)) >= 0) {
                    int from = text.indexOf("<EventNotificationAlert");
                    if (from >= 0 && from < end) {
                        heard(CamEvents.read(text.substring(from, end + END.length())), asks, events);
                    }
                    text.delete(0, end + END.length());
                }
                if (text.length() > 256 * 1024) {
                    text.setLength(0);
                }
            }
        } finally {
            line = null;
        }
    }

    private static final long LOOK_MS = 12_000;
    private static final long ASLEEP_MS = 30_000;
    private static final long TELLS_MS = 30 * 60_000;

    /**
     * A recorder may notice every movement and only write it down: nobody is told unless "Notify Surveillance Center" is set for
     * it, and that is the owner's to change. Then its log is read, a short question every few seconds while the TV is on.
     */
    private void read(int mine) {
        PowerManager power = context.getSystemService(PowerManager.class);
        long since = 0;
        long lookedAt = 0;
        boolean tells = false;
        while (mine == turn) {
            long wait = LOOK_MS;
            long now = android.os.SystemClock.elapsedRealtime();
            CamStore.Recorder recorder = power.isInteractive() ? CamStore.recorder(context) : null;
            if (recorder == null || CamLink.barred(context)) {
                since = 0;
                wait = ASLEEP_MS;
            } else {
                try {
                    CamRecorder asks = new CamRecorder(recorder);
                    asks.check();
                    CamAbout about = new CamAbout(asks);
                    if (lookedAt == 0 || now - lookedAt > TELLS_MS) {
                        tells = about.tells(CamStore.online(context));
                        lookedAt = now;
                    }
                    if (tells) {
                        wait = TELLS_MS;
                    } else {
                        since = since == 0 ? System.currentTimeMillis() + about.ahead() : since;
                        List<CamAbout.Line> lines = about.movedSince(since + 1000);
                        if (lines == null) {
                            // It keeps no log for this user: nothing to be read.
                            return;
                        }
                        CamEvents events = this.events;
                        for (CamAbout.Line line : lines) {
                            since = Math.max(since, line.at);
                            if (events != null && mine == turn) {
                                heard(new CamEvents.Seen(line.channel, line.kind, line.at), asks, events);
                            }
                        }
                    }
                } catch (CamStream.Refused no) {
                    CamLink.sentAway(context, "refused");
                    return;
                } catch (IOException | RuntimeException gone) {
                    Log.i("SDU", "Camera log: " + gone);
                    wait = ASLEEP_MS;
                }
            }
            try {
                Thread.sleep(wait);
            } catch (InterruptedException end) {
                return;
            }
        }
    }

    /** Whether he wants to be told of it: this kind at this camera, and over the app that is in front now. */
    private boolean wanted(CamEvents.Seen seen) {
        if (!cares(seen)) {
            return false;
        }
        String front = seer.front();
        switch (choice.optString("alerts")) {
            case "all":
                return true;
            case "home":
                return front.equals(context.getPackageName());
            case "except":
                JSONArray except = choice.optJSONArray("except");
                for (int index = 0; except != null && index < except.length(); index++) {
                    if (front.equals(except.optString(index))) {
                        return false;
                    }
                }
                return true;
            default:
                return false;
        }
    }

    private boolean cares(CamEvents.Seen seen) {
        JSONObject cares = choice.optJSONObject("cares");
        String care = cares == null ? "any" : cares.optString(String.valueOf(seen.channel), "any");
        return care.equals("any") || care.equals(seen.kind) || care.equals("people") && !seen.kind.equals(CamEvents.MOTION);
    }

    private synchronized void heard(CamEvents.Seen seen, CamRecorder asks, CamEvents events) {
        long now = System.currentTimeMillis();
        JSONObject hidden = choice.optJSONObject("hidden");
        if (seen == null || hidden != null && hidden.optBoolean(String.valueOf(seen.channel))) {
            return;
        }
        // A clock an hour away is wrong, and the TV's own is taken.
        long at = Math.abs(seen.at - now) < 3_600_000 ? seen.at : now;
        boolean fresh = events.add(seen, at);
        CamStore.Recorder recorder = fresh && cares(seen) && !CamLink.barred(context) ? CamStore.recorder(context) : null;
        if (recorder != null && context.getSystemService(PowerManager.class).isInteractive()) {
            keeps.keep(recorder, seen.channel, at);
        }
        String key = seen.channel + seen.kind;
        // Something that only moved is told of once for all that goes on at that camera; a person or a car by themselves.
        Long last = told.get(seen.kind.equals(CamEvents.MOTION) ? String.valueOf(seen.channel) : key);
        if (!fresh || !wanted(seen) || last != null && now - last < QUIET_MS) {
            return;
        }
        told.put(key, now);
        told.put(String.valueOf(seen.channel), now);
        JSONObject names = choice.optJSONObject("names");
        String name = names == null ? "" : names.optString(String.valueOf(seen.channel)).trim();
        String shown = name.isEmpty() ? "D" + seen.channel : name;
        main.post(() -> seer.seen(seen, shown, () -> asks.still(seen.channel)));
    }

    /** The owner wants to see how a notice looks: the first camera that is there, as if somebody stood before it. */
    void sample() {
        org.json.JSONArray all = CamStore.object(CamStore.read(context, CamStore.FACTS)).optJSONArray("cameras");
        for (int index = 0; all != null && index < all.length(); index++) {
            JSONObject camera = all.optJSONObject(index);
            if (camera != null && camera.optBoolean("online")) {
                JSONObject names = choice.optJSONObject("names");
                String name = names == null ? "" : names.optString(String.valueOf(camera.optInt("channel"))).trim();
                CamEvents.Seen seen = new CamEvents.Seen(camera.optInt("channel"), CamEvents.PERSON, 0);
                seer.seen(seen, name.isEmpty() ? "D" + seen.channel : name, () -> {
                    CamStore.Recorder recorder = CamStore.recorder(context);
                    return recorder == null ? null : new CamRecorder(recorder).still(seen.channel);
                });
                return;
            }
        }
    }
}
