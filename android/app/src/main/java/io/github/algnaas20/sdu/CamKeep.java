package io.github.algnaas20.sdu;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;

/**
 * A few seconds of each alert, kept by SDU itself: the newest ones lie in the file the recorder is still writing, and that
 * one it plays for nobody. Out of the small stream, a file for each, because the alerts are heard in another process than
 * the page that plays them; service/cameras/keeper.ts does the same on the Samsung.
 */
final class CamKeep {
    /** From the alert on: long enough for somebody to walk past a house. */
    private static final long LASTS_MS = 12_000;
    /** With something new at the same camera meanwhile it goes on, but not without end. */
    private static final long LONGEST_MS = 30_000;
    /** A stream may talk without ever sending a picture, and nothing else would end it. */
    private static final long SILENT_MS = LONGEST_MS + 5000;
    /** Refused once, every alert would be another wrong password, and those lock the user. */
    private static final long REFUSED_MS = 6 * 60 * 60_000L;
    private static final int MOST = 12;
    /** A clip and a moment belong together when they are no further apart. */
    private static final long NEAR_MS = 15_000;
    private static final int MOST_BYTES = 8 * 1024 * 1024;

    private static final class Run {
        final long began = SystemClock.elapsedRealtime();
        volatile long until = began + LASTS_MS;
    }

    private final Context context;
    private final Handler clock = new Handler(Looper.getMainLooper());
    private final File folder;
    private final Map<Integer, Run> running = new HashMap<>();
    private volatile String refusedLink = "";
    private volatile long refusedAt;

    CamKeep(Context context) {
        this.context = context;
        folder = folder(context);
    }

    private static File folder(Context context) {
        return new File(context.getCacheDir(), "camera-clips");
    }

    /** With the link go the pictures that came over it. */
    static void forget(Context context) {
        File[] all = folder(context).listFiles();
        for (File clip : all == null ? new File[0] : all) {
            clip.delete();
        }
    }

    /** Somebody was seen at this camera at this moment of the recorder's clock. */
    void keep(CamStore.Recorder at, int channel, long from) {
        String link = CamStore.read(context, CamStore.LINK);
        if (link.equals(refusedLink) && SystemClock.elapsedRealtime() - refusedAt < REFUSED_MS) {
            return;
        }
        Run run = new Run();
        synchronized (running) {
            Run same = running.get(channel);
            if (same != null) {
                same.until = Math.min(SystemClock.elapsedRealtime() + LASTS_MS, same.began + LONGEST_MS);
                return;
            }
            running.put(channel, run);
        }
        Thread thread = new Thread(() -> {
            try {
                film(at, channel, from, run);
            } catch (CamStream.Refused no) {
                refusedAt = SystemClock.elapsedRealtime();
                refusedLink = link;
                Log.w("SDU", "Clip of " + channel + ": " + no.getMessage());
            } catch (IOException | RuntimeException none) {
                Log.i("SDU", "Clip of " + channel + ": " + none);
            } finally {
                synchronized (running) {
                    running.remove(channel);
                }
            }
        }, "sdu-camera-keep-" + channel);
        thread.setPriority(Thread.MIN_PRIORITY + 1);
        thread.start();
    }

    private void film(CamStore.Recorder at, int channel, long from, Run run) throws IOException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream(1024 * 1024);
        DataOutputStream out = new DataOutputStream(bytes);
        long[] lasted = {0};
        Runnable late = null;
        try (CamStream stream = CamStream.live(at, channel, false)) {
            late = stream::close;
            clock.postDelayed(late, SILENT_MS);
            stream.run((hevc, setup) -> {
                try {
                    out.writeBoolean(hevc);
                } catch (IOException never) {
                    throw new IllegalStateException(never);
                }
                return new CamFrames(hevc, setup, (data, length, timeUs, key) -> {
                    try {
                        out.writeInt(length);
                        out.writeLong(timeUs);
                        out.writeBoolean(key);
                        out.write(data, 0, length);
                        lasted[0] = timeUs / 1000;
                    } catch (IOException never) {
                        throw new IllegalStateException(never);
                    }
                    if (SystemClock.elapsedRealtime() > run.until || bytes.size() > MOST_BYTES) {
                        stream.close();
                    }
                });
            });
        } catch (CamStream.Refused no) {
            throw no;
        } catch (IOException over) {
            // Closed by ourselves, or the recorder left: what came until then is kept.
            if (bytes.size() < 1024) {
                throw over;
            }
        } finally {
            if (late != null) {
                clock.removeCallbacks(late);
            }
        }
        if (bytes.size() < 1024 || CamStore.read(context, CamStore.LINK).isEmpty()) {
            // Nothing came, or he unlinked the recorder meanwhile.
            return;
        }
        if (!folder.isDirectory() && !folder.mkdirs()) {
            throw new IOException("No room for clips");
        }
        File half = new File(folder, "half-" + channel);
        try (FileOutputStream file = new FileOutputStream(half)) {
            bytes.writeTo(file);
        }
        if (!half.renameTo(new File(folder, channel + "-" + from + "-" + lasted[0]))) {
            throw new IOException("Clip not kept");
        }
        File[] all = folder.listFiles((where, name) -> name.matches("\\d+-\\d+(-\\d+)?"));
        if (all != null && all.length > MOST) {
            Arrays.sort(all, (one, other) -> Long.compare(moment(other), moment(one)));
            for (File old : Arrays.copyOfRange(all, MOST, all.length)) {
                old.delete();
            }
        }
    }

    private static long moment(File clip) {
        return Long.parseLong(clip.getName().split("-")[1]);
    }

    private static long lasted(File clip) {
        String[] parts = clip.getName().split("-");
        return parts.length > 2 ? Long.parseLong(parts[2]) : 0;
    }

    /** What was kept of this moment; null for one before the TV was on, or long ago. */
    static File find(Context context, int channel, long moment) {
        File[] all = folder(context).listFiles((where, name) -> name.matches(channel + "-\\d+(-\\d+)?"));
        File nearest = null;
        for (File clip : all == null ? new File[0] : all) {
            long into = moment - moment(clip);
            long away = Math.abs(into);
            boolean fits = into > -NEAR_MS && into < Math.max(NEAR_MS, lasted(clip));
            if (fits && (nearest == null || away < Math.abs(moment(nearest) - moment))) {
                nearest = clip;
            }
        }
        return nearest;
    }

    interface Open {
        boolean goesOn();
    }

    /** Hands its pictures over at the pace they came, as the recorder would. */
    static void play(File clip, CamStream.Opened opened, CamFrames.Taker taker, Open open) throws IOException {
        try (DataInputStream in = new DataInputStream(new BufferedInputStream(new FileInputStream(clip), 64 * 1024))) {
            opened.opened(in.readBoolean(), new byte[0]);
            long began = SystemClock.elapsedRealtime();
            while (open.goesOn() && in.available() > 0) {
                byte[] data = new byte[in.readInt()];
                long timeUs = in.readLong();
                boolean key = in.readBoolean();
                in.readFully(data);
                long wait = began + timeUs / 1000 - SystemClock.elapsedRealtime();
                if (wait > 0) {
                    SystemClock.sleep(Math.min(wait, 1000));
                }
                taker.picture(data, data.length, timeUs, key);
            }
        }
        // The last ones are still in the decoder.
        SystemClock.sleep(open.goesOn() ? 400 : 0);
    }
}
