package io.github.algnaas20.sdu;

import android.graphics.Bitmap;
import android.os.Process;
import android.util.Base64;
import android.util.Log;

import java.io.ByteArrayOutputStream;
import java.io.IOException;

/**
 * Makes a part of a camera's picture clearer: some pictures of the camera's own stream (CamGrab), laid over each other. The camera
 * stands still, so what is really there adds up while noise and blocks go; where something moved the first picture alone counts.
 * Then the softness of the lens is taken back as far as that can be done without making anything up, and the light is spread.
 * What the camera never saw stays unreadable. shared/cameras/clearPicture.ts is the same for the Samsung.
 */
final class CamClear {
    interface Wanted {
        /** Whether he still waits for it. */
        boolean still();
    }

    private static final int AFTER_OTHERS = 9;
    private static final int LONGEST_MS = 9000;
    private static final int WIDE = 1920;
    private static final int HIGH = 1080;
    /** Of a difference this large (0 to 255) only a third still counts: something moved. Noise is far below it, for the
     *  light is compared as the mean of the points around. */
    private static final int MOVED = 10;
    private static final int AROUND = 2;
    /** How soft the picture of such a camera is, in its own points. */
    private static final double SOFT = 0.9;

    private CamClear() {}

    /** More pictures of a small part, which cost little; fewer of a large one. */
    static int pictures(int points) {
        return points <= 260_000 ? 40 : points <= 1_000_000 ? 24 : 12;
    }

    /** The middle (0 to 1 each way) and how many times larger. A picture for the page, or null. Not on the main thread. */
    static String of(CamStore.Recorder at, int channel, double x, double y, double times, Wanted wanted) {
        // Everything he sees move goes before this.
        int before = Process.getThreadPriority(0);
        Process.setThreadPriority(AFTER_OTHERS);
        try {
            for (boolean chip : new boolean[] {true, false}) {
                Layers layers = new Layers();
                try {
                    CamGrab.take(at, channel, x, y, times, WIDE, LONGEST_MS, chip, (points, wide, high) ->
                            wanted.still() && layers.add(points, wide, high));
                } catch (IOException gone) {
                    Log.i("SDU", "Clearer picture: " + gone);
                }
                if (!wanted.still()) {
                    return null;
                }
                Log.i("SDU", "Clearer picture: " + layers.count + " pictures" + (chip ? "" : " without the video chip"));
                // Fewer than that and the chip was busy, or gives nobody what it decodes.
                if (layers.count >= 4) {
                    return packed(layers);
                }
            }
            return null;
        } finally {
            Process.setThreadPriority(before);
        }
    }

    /** Pictures of the same place over each other. */
    static final class Layers {
        int wide;
        int high;
        int count;
        private int most;
        private byte[] first;
        /** Red, green, blue, and how much of it: for each point one after the other. */
        private float[] sums;
        private final float[] weights = new float[256];

        Layers() {
            for (int apart = 0; apart < 256; apart++) {
                weights[apart] = (float) Math.exp(-(apart * apart) / (double) (MOVED * MOVED));
            }
        }

        /** False once there are enough. */
        boolean add(int[] points, int wideNow, int highNow) {
            if (first == null) {
                if (plain(points)) {
                    // One colour from side to side: no camera sends that, a chip that shows nobody its pictures does.
                    return false;
                }
                wide = wideNow;
                high = highNow;
                most = pictures(points.length);
                sums = new float[points.length * 4];
            }
            byte[] light = lightAround(points, wide, high);
            first = first == null ? light : first;
            for (int at = 0, sum = 0; at < points.length; at++, sum += 4) {
                int point = points[at];
                float weight = weights[Math.abs((light[at] & 255) - (first[at] & 255))];
                sums[sum] += weight * (point >> 16 & 255);
                sums[sum + 1] += weight * (point >> 8 & 255);
                sums[sum + 2] += weight * (point & 255);
                sums[sum + 3] += weight;
            }
            return ++count < most;
        }

        /** The light of each point, finer than any single picture knows it. */
        float[] light() {
            float[] light = new float[wide * high];
            for (int at = 0, sum = 0; at < light.length; at++, sum += 4) {
                light[at] = (.299f * sums[sum] + .587f * sums[sum + 1] + .114f * sums[sum + 2]) / sums[sum + 3];
            }
            return light;
        }

        /** The colours again, with this light instead of their own. */
        int[] with(float[] light) {
            int[] points = new int[light.length];
            for (int at = 0, sum = 0; at < points.length; at++, sum += 4) {
                float all = sums[sum + 3];
                float more = light[at] - (.299f * sums[sum] + .587f * sums[sum + 1] + .114f * sums[sum + 2]) / all;
                points[at] = 0xFF000000 | held(sums[sum] / all + more) << 16 | held(sums[sum + 1] / all + more) << 8
                        | held(sums[sum + 2] / all + more);
            }
            return points;
        }
    }

    private static boolean plain(int[] points) {
        int least = 255;
        int most = 0;
        for (int at = 0; at < points.length; at += 37) {
            int light = light(points[at]);
            least = Math.min(least, light);
            most = Math.max(most, light);
        }
        return most - least < 8;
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

    private static final float[] SPREAD = spreadOf(SOFT);

    /** How the light of one point lies on those beside it: the middle, then one, two and three away. */
    private static float[] spreadOf(double soft) {
        float[] spread = new float[4];
        double all = 0;
        for (int away = 0; away < 4; away++) {
            spread[away] = (float) Math.exp(-(away * away) / (2 * soft * soft));
            all += away == 0 ? spread[away] : 2 * spread[away];
        }
        for (int away = 0; away < 4; away++) {
            spread[away] /= (float) all;
        }
        return spread;
    }

    /** The same picture as soft as the lens makes it. */
    private static void soften(float[] from, float[] into, float[] room, int wide, int high) {
        for (int y = 0; y < high; y++) {
            int line = y * wide;
            for (int x = 0; x < wide; x++) {
                float sum = from[line + x] * SPREAD[0];
                for (int away = 1; away < 4; away++) {
                    sum += SPREAD[away] * (from[line + Math.max(0, x - away)] + from[line + Math.min(wide - 1, x + away)]);
                }
                room[line + x] = sum;
            }
        }
        for (int y = 0; y < high; y++) {
            int line = y * wide;
            for (int x = 0; x < wide; x++) {
                float sum = room[line + x] * SPREAD[0];
                for (int away = 1; away < 4; away++) {
                    sum += SPREAD[away] * (room[Math.max(0, y - away) * wide + x] + room[Math.min(high - 1, y + away) * wide + x]);
                }
                into[line + x] = sum;
            }
        }
    }

    /** Which picture becomes this one when it is as soft as that (Richardson and Lucy): so many steps towards it. */
    static float[] unsoftened(float[] seen, int wide, int high, int steps) {
        float[] guess = new float[seen.length];
        for (int at = 0; at < seen.length; at++) {
            seen[at] = Math.max(.5f, seen[at]);
            guess[at] = seen[at];
        }
        float[] soft = new float[seen.length];
        float[] room = new float[seen.length];
        for (int step = 0; step < steps; step++) {
            soften(guess, soft, room, wide, high);
            for (int at = 0; at < seen.length; at++) {
                soft[at] = seen[at] / Math.max(.5f, soft[at]);
            }
            soften(soft, soft, room, wide, high);
            for (int at = 0; at < seen.length; at++) {
                guess[at] *= soft[at];
            }
        }
        return guess;
    }

    /** The more pictures lie in it, the less noise there is to be drawn out with the rest. */
    private static int steps(int count) {
        return count >= 30 ? 14 : count >= 16 ? 9 : 5;
    }

    private static String packed(Layers layers) {
        int[] points = layers.with(unsoftened(layers.light(), layers.wide, layers.high, steps(layers.count)));
        spread(points);
        int[] all = layers.wide >= WIDE ? points : enlarged(points, layers.wide, layers.high, WIDE, HIGH);
        Bitmap large = Bitmap.createBitmap(all, layers.wide >= WIDE ? layers.wide : WIDE, layers.wide >= WIDE ? layers.high : HIGH,
                Bitmap.Config.ARGB_8888);
        ByteArrayOutputStream jpeg = new ByteArrayOutputStream();
        large.compress(Bitmap.CompressFormat.JPEG, 92, jpeg);
        large.recycle();
        return "data:image/jpeg;base64," + Base64.encodeToString(jpeg.toByteArray(), Base64.NO_WRAP);
    }

    private static double lanczos(double away) {
        double x = Math.abs(away) * Math.PI;
        return x < 1e-6 ? 1 : x >= 3 * Math.PI ? 0 : 3 * Math.sin(x) * Math.sin(x / 3) / (x * x);
    }

    /** Larger without steps and without a veil: each point out of the six beside it, first across and then down (Lanczos). */
    static int[] enlarged(int[] points, int wide, int high, int toWide, int toHigh) {
        float[] across = new float[toWide * high * 3];
        int[] places = new int[toWide * 6];
        float[] parts = new float[toWide * 6];
        weigh(places, parts, wide, toWide);
        for (int y = 0; y < high; y++) {
            for (int x = 0; x < toWide; x++) {
                float red = 0;
                float green = 0;
                float blue = 0;
                for (int one = x * 6; one < x * 6 + 6; one++) {
                    int point = points[y * wide + places[one]];
                    red += parts[one] * (point >> 16 & 255);
                    green += parts[one] * (point >> 8 & 255);
                    blue += parts[one] * (point & 255);
                }
                int at = (y * toWide + x) * 3;
                across[at] = red;
                across[at + 1] = green;
                across[at + 2] = blue;
            }
        }
        places = new int[toHigh * 6];
        parts = new float[toHigh * 6];
        weigh(places, parts, high, toHigh);
        int[] large = new int[toWide * toHigh];
        for (int y = 0; y < toHigh; y++) {
            for (int x = 0; x < toWide; x++) {
                float red = 0;
                float green = 0;
                float blue = 0;
                for (int one = y * 6; one < y * 6 + 6; one++) {
                    int at = (places[one] * toWide + x) * 3;
                    red += parts[one] * across[at];
                    green += parts[one] * across[at + 1];
                    blue += parts[one] * across[at + 2];
                }
                large[y * toWide + x] = 0xFF000000 | held(red) << 16 | held(green) << 8 | held(blue);
            }
        }
        return large;
    }

    private static void weigh(int[] places, float[] parts, int from, int to) {
        for (int one = 0; one < to; one++) {
            double middle = (one + .5) * from / to - .5;
            int first = (int) Math.floor(middle) - 2;
            double all = 0;
            for (int beside = 0; beside < 6; beside++) {
                double part = lanczos(middle - first - beside);
                places[one * 6 + beside] = Math.max(0, Math.min(from - 1, first + beside));
                parts[one * 6 + beside] = (float) part;
                all += part;
            }
            for (int beside = 0; beside < 6; beside++) {
                parts[one * 6 + beside] /= (float) all;
            }
        }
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
        return (int) Math.max(0, Math.min(255, Math.round(value)));
    }
}
