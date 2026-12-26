package io.github.algnaas20.sdu;

import android.media.MediaCodec;
import android.media.MediaFormat;
import android.os.Build;
import android.os.SystemClock;
import android.util.Log;
import android.view.Surface;

import java.io.IOException;
import java.nio.ByteBuffer;

/**
 * Shows one camera on a surface until it is closed: the TV's own decoder, each picture the moment it is ready, and a new
 * start after every break. When the TV cannot keep up it leaves pictures out instead of falling behind.
 */
final class CamPlayer implements AutoCloseable {
    enum State { WAITING, LIVE, LOST, REFUSED }

    interface Teller {
        /** On a thread of the player's own. */
        void state(State state);
    }

    private static final int[] AGAIN_MS = {500, 1000, 2000, 4000, 8000, 15000};
    private static final int WAIT_US = 10_000;
    /** A decoder that takes nothing for so long is behind: from there on only from the next whole picture. */
    private static final int BEHIND_MS = 400;

    private final CamStore.Recorder recorder;
    private final int channel;
    /** The main stream; given up for the small one when this TV cannot decode it. */
    private volatile boolean sharp;
    /** A recording, played at its own speed; 0 for what is there now. */
    private final long from;
    private final long to;
    private final Surface surface;
    private final Teller teller;
    private final Thread thread;
    private volatile boolean closed;
    private volatile CamStream stream;
    private volatile State told;

    CamPlayer(CamStore.Recorder recorder, int channel, boolean sharp, long from, long to, Surface surface, Teller teller) {
        this.recorder = recorder;
        this.channel = channel;
        this.sharp = sharp;
        this.from = from;
        this.to = to;
        this.surface = surface;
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

    private void run() {
        tell(State.WAITING);
        int tries = 0;
        while (!closed) {
            long since = SystemClock.elapsedRealtime();
            try (CamStream live = from > 0 ? CamStream.kept(recorder, channel, from, to) : CamStream.live(recorder, channel, sharp)) {
                stream = live;
                try (Decoder decoder = new Decoder()) {
                    live.run(decoder);
                }
            } catch (CamStream.Refused no) {
                tell(State.REFUSED);
                return;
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
            try {
                Thread.sleep(AGAIN_MS[Math.min(tries, AGAIN_MS.length - 1)]);
            } catch (InterruptedException end) {
                return;
            }
        }
    }

    /** Comes back once nothing draws on the surface any more. */
    @Override
    public void close() {
        closed = true;
        CamStream live = stream;
        if (live != null) {
            live.close();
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
        private long clock;

        @Override
        public CamFrames opened(boolean hevc, byte[] setup) {
            kind = hevc ? MediaFormat.MIMETYPE_VIDEO_HEVC : MediaFormat.MIMETYPE_VIDEO_AVC;
            return new CamFrames(hevc, setup, this);
        }

        private void open() throws IOException {
            // The real size is in the stream; this one only tells the decoder how much room to keep.
            MediaFormat format = MediaFormat.createVideoFormat(kind, sharp ? 3840 : 1280, sharp ? 2160 : 720);
            format.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, sharp ? 3 * 1024 * 1024 : 1024 * 1024);
            format.setInteger(MediaFormat.KEY_PRIORITY, 0);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                format.setInteger(MediaFormat.KEY_LOW_LATENCY, 1);
            }
            codec = MediaCodec.createDecoderByType(kind);
            codec.configure(format, surface, null, 0);
            codec.start();
            shows = new Thread(this::show, "sdu-camera-show-" + channel);
            shows.start();
        }

        @Override
        public void picture(byte[] data, int length, long timeUs, boolean key) {
            if (waitForKey && !key) {
                return;
            }
            waitForKey = false;
            try {
                if (codec == null) {
                    open();
                }
                long since = SystemClock.elapsedRealtime();
                int at;
                while ((at = codec.dequeueInputBuffer(WAIT_US)) < 0) {
                    if (closed || over) {
                        return;
                    }
                    if (SystemClock.elapsedRealtime() - since > BEHIND_MS) {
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
            } catch (IOException | IllegalStateException | IllegalArgumentException broken) {
                Log.w("SDU", "Camera " + channel + " decoder: " + broken);
                over = true;
                sharp = false;
                CamStream live = stream;
                if (live != null) {
                    live.close();
                }
            }
        }

        private void show() {
            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
            try {
                while (!closed && !over) {
                    int at = codec.dequeueOutputBuffer(info, WAIT_US);
                    if (at >= 0) {
                        if (from > 0) {
                            pace(info.presentationTimeUs / 1000);
                        }
                        codec.releaseOutputBuffer(at, true);
                        tell(State.LIVE);
                    }
                }
            } catch (IllegalStateException ended) {
                over = true;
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
            if (shows != null) {
                try {
                    shows.join(500);
                } catch (InterruptedException hurry) {
                    // Closed all the same.
                }
            }
            if (codec != null) {
                try {
                    codec.stop();
                } catch (IllegalStateException broken) {
                    // Released below.
                }
                codec.release();
            }
        }
    }
}
