package io.github.algnaas20.sdu;

import android.content.Context;
import android.graphics.SurfaceTexture;
import android.media.Image;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaCodecList;
import android.media.MediaFormat;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.SystemClock;
import android.util.Log;
import android.view.Surface;

import java.io.File;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

/**
 * Shows one camera on a surface until it is closed: the TV's own decoder, each picture the moment it is ready, and a new
 * start after every break. When the TV cannot keep up it leaves pictures out instead of falling behind.
 */
final class CamPlayer implements AutoCloseable {
    enum State {
        WAITING, LIVE, LOST, REFUSED,
        /** The recorder does not play what he wants to see yet. */
        SOON
    }

    interface Teller {
        /** On a thread of the player's own. */
        void state(State state);
    }

    private static final int[] AGAIN_MS = {500, 1000, 2000, 4000, 8000, 15000};
    private static final int SOON_MS = 20_000;
    private static final int FILMING_MS = 45_000;
    /** The page begins a recording so long before the alert (CamerasPage.tsx). */
    private static final int BEFORE_MS = 5000;
    private static final int WAIT_US = 10_000;
    /** A decoder that takes nothing for so long is behind: from there on only from the next whole picture. */
    private static final int BEHIND_MS = 400;
    /** Pictures go in and none comes out for so long: the decoder hangs, and only a new one helps. The first may take longer. */
    private static final int STUCK_MS = 1500;
    private static final int FIRST_MS = 5000;
    /** So often in one visit, and the small picture that runs is better than the sharp one that stops. */
    private static final int MOST_STUCK = 3;

    /**
     * The video chips that were seen to draw two small pictures into textures (MStar: TCL G05). On another TV
     * whoever sets it up may try it: `settings put global sdu_camera_chip 1` (ANDROID.md, part M); 0 turns it off.
     */
    private static final Pattern KNOWN = Pattern.compile("OMX\\.MS\\..*");
    private static volatile int chipTold = -1;

    static void chip(int told) {
        chipTold = told;
    }

    private static boolean chipDraws(String kind) {
        if (chipTold >= 0) {
            return chipTold > 0;
        }
        String name = new MediaCodecList(MediaCodecList.REGULAR_CODECS)
                .findDecoderForFormat(MediaFormat.createVideoFormat(kind, 1280, 720));
        return name != null && KNOWN.matcher(name).matches();
    }

    /** Small pictures come from the TV's video chip. Where it cannot do that they come from Android until this moment. */
    private static volatile long chipAgainAt;
    private static final int CHIP_AGAIN_MS = 30 * 60_000;
    /** So many pictures of a single colour, and the chip draws nothing into a texture. */
    private static final int MOST_PLAIN = 40;
    private static final int CAME_MS = 200;
    private static final Handler CAME = came();

    /** While the remote moves over Home the light on it comes first: the small pictures are drawn less often. */
    private static volatile long movedAt;
    private static final int MOVES_MS = 350;
    private static final int CALM_MS = 180;

    static void moves() {
        movedAt = SystemClock.elapsedRealtime();
    }

    private static void withoutChip(String why) {
        Log.w("SDU", "Cameras without the video chip: " + why);
        chipAgainAt = SystemClock.elapsedRealtime() + CHIP_AGAIN_MS;
    }

    private static Handler came() {
        HandlerThread thread = new HandlerThread("sdu-camera-came");
        thread.start();
        return new Handler(thread.getLooper());
    }

    private final Context context;
    private final CamStore.Recorder recorder;
    private final int channel;
    /** The main stream; given up for the small one when this TV cannot decode it. */
    private volatile boolean sharp;
    /** A recording, played at its own speed; 0 for what is there now. */
    private final long from;
    private final long to;
    private final Surface surface;
    /** The corners of a small picture, in pixels of the screen. */
    private final float round;
    /** Small pictures are painted by SDU itself (CamPaint), until this TV shows that it cannot. */
    private volatile boolean paints = true;
    private final Teller teller;
    private final Thread thread;
    private volatile boolean closed;
    private volatile CamStream stream;
    /** Asked before a recording plays; closing must not wait for its answer. */
    private volatile CamRecorder asks;
    private volatile State told;
    private int stuck;

    CamPlayer(Context context, CamStore.Recorder recorder, int channel, boolean sharp, long from, long to, Surface surface, float round,
            Teller teller) {
        this.context = context.getApplicationContext();
        this.recorder = recorder;
        this.channel = channel;
        this.sharp = sharp;
        this.from = from;
        this.to = to;
        this.surface = surface;
        this.round = round;
        this.teller = teller;
        thread = new Thread(this::run, "sdu-camera-" + channel);
        thread.start();
    }

    private void tell(State state) {
        if (!closed && told != state) {
            told = state;
            teller.state(state);
        }
    }

    /** What the recorder does not play yet comes out of what SDU kept of it (CamKeep), where it was awake then. */
    private CamStream kept() throws IOException {
        long begins = from;
        try {
            CamRecorder asks = new CamRecorder(recorder);
            this.asks = asks;
            if (!closed) {
                asks.check();
                begins = new CamAbout(asks).kept(channel, from);
            }
        } catch (CamStream.Refused | CamRecorder.Locked | CamAbout.Later told) {
            throw told;
        } catch (IOException silent) {
            Log.i("SDU", "Recordings of " + channel + ": " + silent);
        }
        return CamStream.kept(recorder, channel, begins);
    }

    /** False when there is none of this moment. */
    private boolean own() {
        File clip = CamKeep.find(context, channel, from + BEFORE_MS);
        if (clip == null) {
            return false;
        }
        try (Decoder decoder = new Decoder()) {
            CamKeep.play(clip, decoder, decoder, () -> !closed);
            stays();
        } catch (IOException | RuntimeException broken) {
            Log.w("SDU", "Clip of " + channel + ": " + broken);
        }
        return told == State.LIVE;
    }

    /** A recording is over: its last picture stays until he goes on, which some TVs show only while the decoder is there. */
    private boolean stays() {
        boolean seen = from > 0 && told == State.LIVE;
        while (seen && !closed && rests(200)) {
            // Nothing to do meanwhile.
        }
        return seen;
    }

    private static boolean rests(int ms) {
        try {
            Thread.sleep(ms);
            return true;
        } catch (InterruptedException end) {
            return false;
        }
    }

    private void run() {
        tell(State.WAITING);
        int tries = 0;
        while (!closed) {
            long since = SystemClock.elapsedRealtime();
            try (CamStream live = from > 0 ? kept() : CamStream.live(recorder, channel, sharp)) {
                stream = live;
                if (closed) {
                    return;
                }
                try (Decoder decoder = new Decoder()) {
                    try {
                        live.run(decoder);
                    } catch (IOException over) {
                        if (!stays()) {
                            throw over;
                        }
                    }
                }
            } catch (CamRecorder.Locked locked) {
                CamLink.sentAway(context, "locked");
                tell(State.REFUSED);
                return;
            } catch (CamStream.Refused no) {
                tell(State.REFUSED);
                return;
            } catch (CamAbout.Later notYet) {
                if (own()) {
                    // Its last picture stays.
                    return;
                }
                // Just now: SDU is still filming it itself.
                boolean filming = System.currentTimeMillis() - from < FILMING_MS;
                tell(filming ? State.WAITING : State.SOON);
                if (!rests(filming ? 1500 : SOON_MS)) {
                    return;
                }
                continue;
            } catch (IOException | RuntimeException gone) {
                if (!closed) {
                    Log.w("SDU", "Camera " + channel + ": " + gone);
                }
            }
            if (closed) {
                return;
            }
            if (from > 0 && told == State.LIVE) {
                // The recording is over: its last picture stays.
                return;
            }
            if (told == State.LIVE) {
                tell(State.LOST);
            }
            tries = SystemClock.elapsedRealtime() - since > 20_000 ? 0 : tries + 1;
            if (tries >= 3) {
                tell(State.LOST);
            }
            if (!rests(AGAIN_MS[Math.min(tries, AGAIN_MS.length - 1)])) {
                return;
            }
        }
    }

    /**
     * Android's own decoder without the TV's hardware. A TV may have a single layer for films: of two small pictures side by
     * side the second stayed black (Realtek, Android 14), and an app that waits behind Home may still hold it. The small
     * streams ask little of the processor; the large one goes to the hardware.
     */
    static String plain(String kind) {
        for (MediaCodecInfo one : new MediaCodecList(MediaCodecList.REGULAR_CODECS).getCodecInfos()) {
            String name = one.getName();
            if (!one.isEncoder() && (name.startsWith("c2.android.") || name.startsWith("OMX.google."))) {
                for (String type : one.getSupportedTypes()) {
                    if (type.equalsIgnoreCase(kind)) {
                        return name;
                    }
                }
            }
        }
        return null;
    }

    /** Comes back once nothing draws on the surface any more. */
    @Override
    public void close() {
        closed = true;
        CamStream live = stream;
        if (live != null) {
            live.close();
        }
        CamRecorder asked = asks;
        if (asked != null) {
            asked.leave();
        }
        thread.interrupt();
        try {
            thread.join(1500);
        } catch (InterruptedException hurry) {
            Thread.currentThread().interrupt();
        }
    }

    private final class Decoder implements CamStream.Opened, CamFrames.Taker, AutoCloseable {
        private MediaCodec codec;
        private String kind;
        private Thread shows;
        private volatile boolean over;
        private boolean waitForKey;
        private boolean painted;
        /** The chip decodes into this, and CamPaint draws from it. */
        private SurfaceTexture chip;
        private Surface into;
        private final Semaphore came = new Semaphore(0);
        private boolean late;
        private final Object gate = new Object();
        private long clock;
        /** When the last picture came out, and how many went in since. */
        private volatile long shownAt;
        private volatile int since;

        @Override
        public CamFrames opened(boolean hevc, byte[] setup) {
            kind = hevc ? MediaFormat.MIMETYPE_VIDEO_HEVC : MediaFormat.MIMETYPE_VIDEO_AVC;
            return new CamFrames(hevc, setup, this);
        }

        private void open() throws IOException {
            // The real size is in the stream; this one only tells the decoder how much room to keep.
            MediaFormat format = MediaFormat.createVideoFormat(kind, sharp ? 3840 : 1280, sharp ? 2160 : 720);
            format.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, sharp ? 3 * 1024 * 1024 : 1024 * 1024);
            // No KEY_LOW_LATENCY: with it Realtek's decoder (TCL, Android 14) gives a dozen pictures and then none. Without
            // it each picture still comes out as soon as it has gone in.
            format.setInteger(MediaFormat.KEY_PRIORITY, 0);
            boolean byChip = !sharp && paints && SystemClock.elapsedRealtime() >= chipAgainAt && chipDraws(kind);
            String plain = sharp || byChip ? null : plain(kind);
            painted = byChip || plain != null && paints;
            if (byChip) {
                chip = new SurfaceTexture(false);
                chip.setOnFrameAvailableListener(one -> came.release(), CAME);
                into = new Surface(chip);
            } else if (painted) {
                format.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible);
            }
            codec = plain == null ? MediaCodec.createDecoderByType(kind) : MediaCodec.createByCodecName(plain);
            codec.configure(format, byChip ? into : painted ? null : surface, null, 0);
            codec.start();
            shownAt = SystemClock.elapsedRealtime() + FIRST_MS - STUCK_MS;
            shows = new Thread(() -> {
                show();
                synchronized (gate) {
                    if (late) {
                        free();
                    }
                }
            }, "sdu-camera-show-" + channel);
            shows.start();
        }

        @Override
        public void picture(byte[] data, int length, long timeUs, boolean key) {
            if (from > 0 && timeUs > (to - from) * 1000) {
                // The part he wanted is over; the recorder would go on with what came after it.
                CamStream kept = stream;
                if (kept != null) {
                    kept.close();
                }
                return;
            }
            if (waitForKey && !key) {
                return;
            }
            waitForKey = false;
            try {
                if (codec == null) {
                    open();
                }
                if (hangs()) {
                    return;
                }
                long asked = SystemClock.elapsedRealtime();
                int at;
                while ((at = codec.dequeueInputBuffer(WAIT_US)) < 0) {
                    if (closed || over || hangs()) {
                        return;
                    }
                    if (SystemClock.elapsedRealtime() - asked > BEHIND_MS) {
                        waitForKey = true;
                        return;
                    }
                }
                ByteBuffer room = codec.getInputBuffer(at);
                if (room == null || room.capacity() < length) {
                    codec.queueInputBuffer(at, 0, 0, timeUs, 0);
                    waitForKey = true;
                    return;
                }
                room.clear();
                room.put(data, 0, length);
                codec.queueInputBuffer(at, 0, length, timeUs, key ? MediaCodec.BUFFER_FLAG_KEY_FRAME : 0);
                if (since++ == 0) {
                    // Nothing went in for a while (the network, or the wait for a whole picture): its time begins now.
                    shownAt = Math.max(shownAt, SystemClock.elapsedRealtime());
                }
            } catch (IOException | IllegalStateException | IllegalArgumentException broken) {
                Log.w("SDU", "Camera " + channel + " decoder: " + broken);
                if (chip != null) {
                    withoutChip("not to be had");
                }
                over = true;
                sharp = false;
                CamStream live = stream;
                if (live != null) {
                    live.close();
                }
            }
        }

        /** True once it has been given up. A recording waits for its time and is no such case. */
        private boolean hangs() {
            if (from > 0 || since == 0 || SystemClock.elapsedRealtime() - shownAt < STUCK_MS) {
                return over;
            }
            Log.w("SDU", "Camera " + channel + ": no picture for " + since + " that went in");
            if (chip != null) {
                withoutChip("no picture");
            }
            if (++stuck >= MOST_STUCK) {
                sharp = false;
            }
            over = true;
            CamStream live = stream;
            if (live != null) {
                live.close();
            }
            return true;
        }

        private void show() {
            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
            boolean seen = false;
            int plain = 0;
            long drawnAt = 0;
            try (CamPaint paint = painted ? new CamPaint(surface, round, chip) : null) {
                while (!closed && !over) {
                    long now = SystemClock.elapsedRealtime();
                    boolean calm = now - movedAt < MOVES_MS && now - drawnAt < CALM_MS;
                    // What a picture lies in is the codec's own memory: it is never let go while one is painted from it.
                    int at;
                    synchronized (gate) {
                        if (over) {
                            break;
                        }
                        at = codec.dequeueOutputBuffer(info, WAIT_US);
                        if (at == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED && paint != null) {
                            paint.colours(codec.getOutputFormat());
                        }
                        if (at >= 0 && chip != null) {
                            codec.releaseOutputBuffer(at, true);
                        } else if (at >= 0 && paint != null) {
                            Image image = codec.getOutputImage(at);
                            if (image != null) {
                                if (!calm) {
                                    paint.picture(image);
                                    paint.show();
                                    drawnAt = now;
                                }
                                image.close();
                            }
                            codec.releaseOutputBuffer(at, false);
                        }
                    }
                    if (at < 0) {
                        continue;
                    }
                    if (chip != null) {
                        if (!came.tryAcquire(CAME_MS, TimeUnit.MILLISECONDS)) {
                            continue;
                        }
                        if (calm) {
                            paint.leaveOut();
                            shownAt = now;
                            since = 0;
                            continue;
                        }
                        paint.picture();
                        drawnAt = now;
                        if (!seen) {
                            seen = !paint.plain();
                            if (!seen && ++plain > MOST_PLAIN) {
                                throw new IllegalStateException("nothing to be seen");
                            }
                        }
                        paint.show();
                    }
                    shownAt = SystemClock.elapsedRealtime();
                    since = 0;
                    if (paint == null) {
                        if (from > 0) {
                            pace(info.presentationTimeUs / 1000);
                        }
                        synchronized (gate) {
                            if (over) {
                                break;
                            }
                            codec.releaseOutputBuffer(at, true);
                        }
                    }
                    tell(State.LIVE);
                }
            } catch (InterruptedException closing) {
                // The player closes.
            } catch (RuntimeException ended) {
                if (chip != null && !closed && !over) {
                    withoutChip(String.valueOf(ended.getMessage()));
                } else if (painted && told != State.LIVE && !closed && !over) {
                    Log.w("SDU", "Camera " + channel + ": " + ended);
                    paints = false;
                }
                over = true;
                CamStream live = stream;
                if (live != null && !closed) {
                    live.close();
                }
            }
        }

        /** Under the gate, once nobody draws any more. */
        private void free() {
            if (chip != null) {
                into.release();
                chip.release();
            }
        }

        /** A recording comes as fast as the network carries it. */
        private void pace(long timeMs) {
            long now = SystemClock.elapsedRealtime();
            clock = clock == 0 ? now - timeMs : clock;
            long early = clock + timeMs - now;
            if (early > 5000 || early < -1000) {
                clock = now - timeMs;
            } else if (early > 0) {
                SystemClock.sleep(early);
            }
        }

        @Override
        public void close() {
            over = true;
            // Whoever closes the player interrupts this thread: the other one gets its time all the same.
            long until = SystemClock.elapsedRealtime() + 500;
            while (shows != null && shows.isAlive() && SystemClock.elapsedRealtime() < until) {
                try {
                    shows.join(500);
                } catch (InterruptedException hurry) {
                    // Closed as soon as it is through.
                }
            }
            synchronized (gate) {
                if (codec != null) {
                    try {
                        codec.stop();
                    } catch (IllegalStateException broken) {
                        // Released below.
                    }
                    codec.release();
                }
            }
            synchronized (gate) {
                if (shows == null || !shows.isAlive()) {
                    free();
                } else {
                    // It still draws from the texture: then it lets go of it itself.
                    late = true;
                }
            }
        }
    }
}
