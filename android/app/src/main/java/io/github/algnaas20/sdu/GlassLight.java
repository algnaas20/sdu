package io.github.algnaas20.sdu;

import android.graphics.Bitmap;

/** How light plays on a drop of glass of this size: launcher/src/shared/turaif/glassLight.ts, line by line. */
final class GlassLight {
    private static final int[] LIGHT = {255, 245, 230};
    private static final int[] SHADE = {122, 58, 22};
    private static final double[] KEY = {-0.57, -0.7, 0.43};
    private static final double[] FILL = {0.57, 0.7, 0.43};

    private GlassLight() {}

    private static double clamp(double value) {
        return Math.min(1, Math.max(0, value));
    }

    private static double ease(double from, double to, double value) {
        double part = clamp((value - from) / (to - from));
        return part * part * (3 - 2 * part);
    }

    static Bitmap paint(int width, int height, double radius) {
        int[] pixels = new int[width * height];
        double halfWidth = width / 2.0;
        double halfHeight = height / 2.0;
        double corner = Math.min(radius, Math.min(halfWidth, halfHeight));
        double rim = Math.min(32, Math.max(11, Math.min(width, height) * 0.2));
        for (int row = 0; row < height; row++) {
            double y = row + 0.5 - halfHeight;
            int signY = y < 0 ? -1 : 1;
            double outY = Math.abs(y) - (halfHeight - corner);
            for (int column = 0; column < width; column++) {
                double x = column + 0.5 - halfWidth;
                int signX = x < 0 ? -1 : 1;
                double outX = Math.abs(x) - (halfWidth - corner);
                double inside;
                double awayX = 0;
                double awayY = 0;
                if (outX > 0 && outY > 0) {
                    double reach = Math.sqrt(outX * outX + outY * outY);
                    inside = corner - reach;
                    awayX = signX * outX / reach;
                    awayY = signY * outY / reach;
                } else if (outX > outY) {
                    inside = corner - outX;
                    awayX = signX;
                } else {
                    inside = corner - outY;
                    awayY = signY;
                }
                if (inside <= -1) {
                    continue;
                }
                double fall = 1 - clamp(inside / rim);
                double slope = Math.min(3.4, fall * fall * fall / Math.pow(Math.max(0.004, 1 - Math.pow(fall, 4)), 0.75));
                double tiltX = awayX * slope + x / halfWidth * 0.07;
                double tiltY = awayY * slope + y / halfHeight * 0.1;
                double size = Math.sqrt(tiltX * tiltX + tiltY * tiltY + 1);
                double facing = 1 / size;
                double mirrorX = 2 * facing * (tiltX / size);
                double mirrorY = 2 * facing * (tiltY / size);
                double mirrorZ = 2 * facing * facing - 1;
                double edge = Math.pow(1 - facing, 2.2);
                double key = mirrorX * KEY[0] + mirrorY * KEY[1] + mirrorZ * KEY[2];
                double fill = mirrorX * FILL[0] + mirrorY * FILL[1] + mirrorZ * FILL[2];
                double crescent = ease(0.66, 0.99, key) * 1.1 + ease(0.9, 1, key) * 0.6
                        + ease(0.66, 0.99, fill) + ease(0.9, 1, fill) * 0.5;
                double across = x / halfWidth;
                double border = halfHeight * (0.12 - 0.42 * across - 0.16 * across * across);
                double sheet = ease(0, 0.3, (border - y) / (halfHeight * 1.5))
                        * (0.03 + 0.1 * clamp((border - y) / (halfHeight * 1.3))) * (1 - fall * fall);
                double light = clamp((crescent + edge * (0.4 + 0.34 * Math.max(0, -awayY)) + sheet) * clamp(inside + 0.6));
                double body = Math.exp(-inside / (rim * 1.5));
                double shade = clamp((body * 0.46 + (1 - facing) * 0.24) * (1 - Math.min(1, crescent))) * clamp(inside + 0.6);
                double alpha = light + shade * (1 - light);
                if (alpha > 0) {
                    int colour = (int) Math.round(alpha * 255) << 24;
                    for (int channel = 0; channel < 3; channel++) {
                        double value = (LIGHT[channel] * light + SHADE[channel] * shade * (1 - light)) / alpha;
                        colour |= (int) Math.round(value) << (16 - channel * 8);
                    }
                    pixels[row * width + column] = colour;
                }
            }
        }
        return Bitmap.createBitmap(pixels, width, height, Bitmap.Config.ARGB_8888);
    }
}
