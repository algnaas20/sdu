package io.github.algnaas20.sdu;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapRegionDecoder;
import android.graphics.Rect;
import android.os.Process;
import android.os.SystemClock;
import android.util.Base64;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.FutureTask;

/**
 * Makes a part of a camera's picture clearer: a few stills of full size from the recorder, one after the other, laid over
 * each other. The camera stands still, so what is really there adds up while noise and blocks go; where something moved the
 * first still alone counts. Then its light is spread and its edges are drawn tighter. Nothing is guessed. Only the part he
 * looks at is ever unpacked. shared/cameras/clearPicture.ts is the same for the Samsung.
 */
final class CamClear {
    interface Stills {
        /** One more, as JPEG; null when the recorder gives none. */
        byte[] next();
    }

    private static final int PICTURES = 8;
    private static final int LONGEST_MS = 6000;
    private static final int AFTER_OTHERS = 9;
    /** Of a difference this large (0 to 255) only a third still counts: something moved. Noise is far below it, for the
     *  light is compared as the mean of the points around. */
    private static final int MOVED = 10;
    private static final int AROUND = 2;
    private static final double SHARPER = 1.4;
    /** An edge weaker than this is what is left of the noise and is not drawn tighter. */
    private static final int WEAK = 5;
    private static final int WIDE = 1920;
    private static final int HIGH = 1080;

    private CamClear() {}

    /** The middle (0 to 1 each way) and how many times larger. A picture for the page, or null. Not on the main thread. */
    static String of(Stills stills, double x, double y, double times) throws IOException {
        // Everything he sees move goes before this.
        int before = Process.getThreadPriority(0);
        Process.setThreadPriority(AFTER_OTHERS);
        try {
            return made(stills, x, y, times);
        } finally {
            Process.setThreadPriority(before);
        }
    }

    private static String made(Stills stills, double x, double y, double times) throws IOException {
        long until = SystemClock.elapsedRealtime() + LONGEST_MS;
        Rect part = null;
        byte[] first = null;
        long[] sums = null;
        int[] points = null;
        int high = 0;
        FutureTask<byte[]> coming = ask(stills);
        for (int count = 1; coming != null; count++) {
            byte[] jpeg = got(coming);
            // The next still is on its way while this one is worked on.
            coming = jpeg != null && count < PICTURES && SystemClock.elapsedRealtime() < until ? ask(stills) : null;
            if (jpeg == null) {
                break;
            }
            part = part == null ? part(jpeg, x, y, times) : part;
            Bitmap one = part == null ? null : cut(jpeg, part);
            if (one == null) {
                break;
            }
            points = points == null ? new int[one.getWidth() * one.getHeight()] : points;
            one.getPixels(points, 0, one.getWidth(), 0, 0, one.getWidth(), one.getHeight());
            high = one.getHeight();
            one.recycle();
            byte[] light = lightAround(points, points.length / high, high);
            if (first == null) {
                first = light;
                sums = new long[points.length];
            }
            add(first, light, points, sums);
        }
        if (sums == null) {
            return null;
        }
        // Into the same memory once more: the sums can go before the large picture is made.
        merge(sums, points);
        sums = null;
        return packed(points, points.length / high, high);
    }

    private static FutureTask<byte[]> ask(Stills stills) {
        FutureTask<byte[]> task = new FutureTask<>(stills::next);
        new Thread(task, "sdu-camera-still").start();
        return task;
    }

    private static byte[] got(FutureTask<byte[]> coming) {
        try {
            return coming.get();
        } catch (InterruptedException | ExecutionException none) {
            return null;
        }
    }

    private static Rect part(byte[] jpeg, double x, double y, double times) {
        BitmapFactory.Options size = new BitmapFactory.Options();
        size.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(jpeg, 0, jpeg.length, size);
        int wide = (int) (size.outWidth / times);
        int high = (int) (size.outHeight / times);
        if (wide < 16 || high < 16) {
            return null;
        }
        int left = (int) Math.max(0, Math.min(size.outWidth - wide, x * size.outWidth - wide / 2.0));
        int top = (int) Math.max(0, Math.min(size.outHeight - high, y * size.outHeight - high / 2.0));
        return new Rect(left, top, left + wide, top + high);
    }

    @SuppressWarnings("deprecation")
    private static Bitmap cut(byte[] jpeg, Rect part) throws IOException {
        BitmapRegionDecoder decoder = BitmapRegionDecoder.newInstance(jpeg, 0, jpeg.length, false);
        try {
            BitmapFactory.Options size = new BitmapFactory.Options();
            // Never more points than the TV shows: without zoom a 4K still would take four times the memory for nothing.
            size.inSampleSize = Math.max(1, Integer.highestOneBit(part.width() / WIDE));
            return decoder.decodeRegion(part, size);
        } finally {
            decoder.recycle();
        }
    }

    /** Eight pictures of 31 parts of 255 stay below 16 bits, so that a point needs no more than one number. */
    private static final int MOST_WEIGHT = 31;
    private static final int[] WEIGHTS = new int[256];

    static {
        for (int apart = 0; apart < 256; apart++) {
            WEIGHTS[apart] = (int) Math.round(MOST_WEIGHT * Math.exp(-(apart * apart) / (double) (MOVED * MOVED)));
        }
    }

    /** How light it is around each point: the mean of a square, first along the lines and then down them. */
    static byte[] lightAround(int[] points, int wide, int high) {
        int[] along = new int[points.length];
        for (int y = 0; y < high; y++) {
            int line = y * wide;
            int sum = 0;
            for (int x = -AROUND; x <= AROUND; x++) {
                sum += light(points[line + Math.max(0, Math.min(wide - 1, x))]);
            }
            for (int x = 0; x < wide; x++) {
                along[line + x] = sum;
                sum += light(points[line + Math.min(wide - 1, x + AROUND + 1)]) - light(points[line + Math.max(0, x - AROUND)]);
            }
        }
        byte[] around = new byte[points.length];
        int[] sums = new int[wide];
        for (int y = -AROUND; y <= AROUND; y++) {
            int line = Math.max(0, Math.min(high - 1, y)) * wide;
            for (int x = 0; x < wide; x++) {
                sums[x] += along[line + x];
            }
        }
        int size = (2 * AROUND + 1) * (2 * AROUND + 1);
        for (int y = 0; y < high; y++) {
            int in = Math.min(high - 1, y + AROUND + 1) * wide;
            int out = Math.max(0, y - AROUND) * wide;
            for (int x = 0; x < wide; x++) {
                around[y * wide + x] = (byte) (sums[x] / size);
                sums[x] += along[in + x] - along[out + x];
            }
        }
        return around;
    }

    /** The three colours and the weight of a point in one number, 16 bits each. */
    static void add(byte[] first, byte[] light, int[] points, long[] sums) {
        for (int at = 0; at < points.length; at++) {
            int point = points[at];
            long weight = WEIGHTS[Math.abs((light[at] & 255) - (first[at] & 255))];
            sums[at] += weight << 48 | weight * (point >> 16 & 255) << 32 | weight * (point >> 8 & 255) << 16
                    | weight * (point & 255);
        }
    }

    static void merge(long[] sums, int[] points) {
        for (int at = 0; at < sums.length; at++) {
            long sum = sums[at];
            int by = Math.max(1, (int) (sum >>> 48));
            points[at] = 0xFF000000 | (int) (sum >> 32 & 0xFFFF) / by << 16 | (int) (sum >> 16 & 0xFFFF) / by << 8
                    | (int) (sum & 0xFFFF) / by;
        }
    }

    private static String packed(int[] points, int wide, int high) {
        spread(points);
        Bitmap small = Bitmap.createBitmap(points, wide, high, Bitmap.Config.ARGB_8888);
        Bitmap large = Bitmap.createScaledBitmap(small, WIDE, HIGH, true);
        if (small != large) {
            small.recycle();
        }
        int[] all = new int[WIDE * HIGH];
        large.getPixels(all, 0, WIDE, 0, 0, WIDE, HIGH);
        large.recycle();
        Bitmap sharp = Bitmap.createBitmap(sharpened(all, WIDE, HIGH, Math.max(1, WIDE / wide)), WIDE, HIGH,
                Bitmap.Config.ARGB_8888);
        ByteArrayOutputStream jpeg = new ByteArrayOutputStream();
        sharp.compress(Bitmap.CompressFormat.JPEG, 92, jpeg);
        sharp.recycle();
        return "data:image/jpeg;base64," + Base64.encodeToString(jpeg.toByteArray(), Base64.NO_WRAP);
    }

    private static int light(int point) {
        return (77 * (point >> 16 & 255) + 150 * (point >> 8 & 255) + 29 * (point & 255)) >> 8;
    }

    /** The darkest hundredth becomes dark and the lightest light, but never more than twice as strong. */
    static void spread(int[] points) {
        int[] counts = new int[256];
        for (int point : points) {
            counts[light(point)]++;
        }
        int few = points.length / 100;
        int low = 0;
        for (int sum = counts[0]; sum < few && low < 255; ) {
            sum += counts[++low];
        }
        int most = 255;
        for (int sum = counts[255]; sum < few && most > 0; ) {
            sum += counts[--most];
        }
        double gain = Math.min(2, 255.0 / Math.max(1, most - low));
        double middle = (low + most) / 2.0;
        double aim = Math.max(middle * .5 + 63.75, 90);
        for (int at = 0; at < points.length; at++) {
            int point = points[at];
            points[at] = 0xFF000000 | held((point >> 16 & 255) * gain - middle * gain + aim) << 16
                    | held((point >> 8 & 255) * gain - middle * gain + aim) << 8 | held((point & 255) * gain - middle * gain + aim);
        }
    }

    private static int held(double value) {
        return (int) Math.max(0, Math.min(255, value));
    }

    /** Each point away from the mean of those around it, as far apart as one point of the camera is large here. */
    static int[] sharpened(int[] points, int wide, int high, int reach) {
        int[] sharp = new int[points.length];
        for (int y = 0; y < high; y++) {
            int above = Math.max(0, y - reach) * wide;
            int below = Math.min(high - 1, y + reach) * wide;
            for (int x = 0; x < wide; x++) {
                int at = y * wide + x;
                int left = points[y * wide + Math.max(0, x - reach)];
                int right = points[y * wide + Math.min(wide - 1, x + reach)];
                int up = points[above + x];
                int down = points[below + x];
                int point = points[at];
                double edge = light(point) - (light(left) + light(right) + light(up) + light(down)) / 4.0;
                double more = Math.abs(edge) <= WEAK ? 0 : (edge - Math.copySign(WEAK, edge)) * SHARPER;
                sharp[at] = 0xFF000000 | held((point >> 16 & 255) + more) << 16 | held((point >> 8 & 255) + more) << 8
                        | held((point & 255) + more);
            }
        }
        return sharp;
    }
}
