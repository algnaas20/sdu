package io.github.algnaas20.sdu;

import android.util.Base64;

import java.io.ByteArrayOutputStream;
import java.util.Locale;

/**
 * Puts the pieces a recorder sends (RTP) together to whole pictures, each piece behind a start code as Android's decoders
 * want them. H.264 (RFC 6184) and H.265 (RFC 7798). One instance for one stream; no thread of its own.
 */
final class CamFrames {
    interface Taker {
        /** One whole picture; the first ever is always one that needs none before it. */
        void picture(byte[] data, int length, long timeUs, boolean key);
    }

    private static final byte[] START = {0, 0, 0, 1};
    /** Larger than any picture of an 8-megapixel camera; what is longer is broken. */
    private static final int MOST = 4 * 1024 * 1024;

    final boolean hevc;
    private final Taker taker;
    /** What a decoder has to know before the first picture (VPS, SPS, PPS), from the description of the stream. */
    private final byte[] setup;
    private final Growing whole = new Growing();
    private long time = Long.MIN_VALUE;
    private long firstTime = Long.MIN_VALUE;
    private long turns;
    private int lastSequence = -1;
    private boolean key;
    private boolean ownSetup;
    private boolean broken;
    private boolean started;

    private static final class Growing extends ByteArrayOutputStream {
        Growing() {
            super(256 * 1024);
        }

        byte[] bytes() {
            return buf;
        }
    }

    CamFrames(boolean hevc, byte[] setup, Taker taker) {
        this.hevc = hevc;
        this.setup = setup;
        this.taker = taker;
    }

    /** The parameter sets of an SDP "a=fmtp" line. */
    static byte[] setup(boolean hevc, String fmtp) {
        ByteArrayOutputStream all = new ByteArrayOutputStream();
        String[] names = hevc ? new String[] {"sprop-vps", "sprop-sps", "sprop-pps"} : new String[] {"sprop-parameter-sets"};
        for (String name : names) {
            int at = fmtp.toLowerCase(Locale.ROOT).indexOf(name + "=");
            if (at < 0) {
                continue;
            }
            String value = fmtp.substring(at + name.length() + 1).split("[;\\s]", 2)[0];
            for (String one : value.split(",")) {
                try {
                    byte[] set = Base64.decode(one, Base64.DEFAULT);
                    if (set.length > 0) {
                        all.write(START, 0, 4);
                        all.write(set, 0, set.length);
                    }
                } catch (IllegalArgumentException unreadable) {
                    // The stream brings them as well.
                }
            }
        }
        return all.toByteArray();
    }

    /** One RTP packet. */
    void packet(byte[] data, int offset, int length) {
        if (length < 13 || (data[offset] & 0xC0) != 0x80) {
            return;
        }
        int head = 12 + (data[offset] & 0x0F) * 4;
        int end = offset + length;
        if ((data[offset] & 0x20) != 0) {
            end -= data[end - 1] & 0xFF;
        }
        if ((data[offset] & 0x10) != 0 && offset + head + 4 <= end) {
            head += 4 + 4 * ((data[offset + head + 2] & 0xFF) << 8 | data[offset + head + 3] & 0xFF);
        }
        int at = offset + head;
        if (at + 2 >= end) {
            return;
        }
        int sequence = (data[offset + 2] & 0xFF) << 8 | data[offset + 3] & 0xFF;
        if (lastSequence >= 0 && sequence != (lastSequence + 1 & 0xFFFF)) {
            // Something is missing: this picture and all that lean on it are not shown.
            broken = true;
        }
        lastSequence = sequence;
        long now = (data[offset + 4] & 0xFFL) << 24 | (data[offset + 5] & 0xFFL) << 16 | (data[offset + 6] & 0xFFL) << 8
                | data[offset + 7] & 0xFFL;
        if (time != Long.MIN_VALUE && now != time && whole.size() > 0) {
            finish();
        }
        if (time != Long.MIN_VALUE && now < time && time - now > 0x80000000L) {
            turns++;
        }
        time = now;
        if (hevc) {
            hevc(data, at, end);
        } else {
            avc(data, at, end);
        }
        if ((data[offset + 1] & 0x80) != 0) {
            finish();
        }
    }

    private void hevc(byte[] data, int at, int end) {
        int type = data[at] >> 1 & 0x3F;
        if (type == 48) {
            at += 2;
            while (at + 2 < end) {
                int size = (data[at] & 0xFF) << 8 | data[at + 1] & 0xFF;
                at += 2;
                if (size < 2 || at + size > end) {
                    broken = true;
                    return;
                }
                unit(data, at, size, data[at] >> 1 & 0x3F);
                at += size;
            }
        } else if (type == 49) {
            if (at + 3 >= end) {
                return;
            }
            int piece = data[at + 2];
            if ((piece & 0x80) != 0) {
                int inner = piece & 0x3F;
                begin(inner);
                whole.write(START, 0, 4);
                whole.write(data[at] & 0x81 | inner << 1);
                whole.write(data[at + 1]);
            }
            add(data, at + 3, end - at - 3);
        } else {
            unit(data, at, end - at, type);
        }
    }

    private void avc(byte[] data, int at, int end) {
        int type = data[at] & 0x1F;
        if (type == 24) {
            at++;
            while (at + 2 < end) {
                int size = (data[at] & 0xFF) << 8 | data[at + 1] & 0xFF;
                at += 2;
                if (size < 1 || at + size > end) {
                    broken = true;
                    return;
                }
                unit(data, at, size, data[at] & 0x1F);
                at += size;
            }
        } else if (type == 28) {
            int piece = data[at + 1];
            if ((piece & 0x80) != 0) {
                begin(piece & 0x1F);
                whole.write(START, 0, 4);
                whole.write(data[at] & 0xE0 | piece & 0x1F);
            }
            add(data, at + 2, end - at - 2);
        } else {
            unit(data, at, end - at, type);
        }
    }

    private void unit(byte[] data, int at, int size, int type) {
        begin(type);
        whole.write(START, 0, 4);
        add(data, at, size);
    }

    private void begin(int type) {
        if (hevc ? type >= 16 && type <= 21 : type == 5) {
            key = true;
        }
        ownSetup |= hevc ? type == 33 : type == 7;
    }

    private void add(byte[] data, int at, int size) {
        if (whole.size() + size > MOST) {
            broken = true;
            return;
        }
        whole.write(data, at, size);
    }

    private void finish() {
        if (whole.size() == 0) {
            return;
        }
        if (!broken && (started || key && (ownSetup || setup.length > 0))) {
            long full = turns << 32 | time;
            if (firstTime == Long.MIN_VALUE) {
                firstTime = full;
            }
            long timeUs = (full - firstTime) * 100 / 9;
            if (key && !ownSetup) {
                byte[] data = new byte[setup.length + whole.size()];
                System.arraycopy(setup, 0, data, 0, setup.length);
                System.arraycopy(whole.bytes(), 0, data, setup.length, whole.size());
                taker.picture(data, data.length, timeUs, true);
            } else {
                taker.picture(whole.bytes(), whole.size(), timeUs, key);
            }
            started = true;
        } else {
            // Wait for the next picture that stands on its own.
            started = false;
        }
        broken = false;
        key = false;
        ownSetup = false;
        whole.reset();
    }
}
