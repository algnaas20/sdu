package io.github.algnaas20.sdu;

import android.content.Context;
import android.content.res.AssetManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.text.TextPaint;
import android.text.TextUtils;
import android.view.View;

import org.json.JSONObject;

import java.io.IOException;
import java.io.InputStream;

/**
 * The idle card of the Samsung (SaduIdleCard.tsx) drawn by hand in the same measures, for a screen 1920 wide: one small,
 * very dim piece of brown glass. It is drawn anew once a minute; SaduDream only moves the finished picture.
 */
final class IdleCard extends View {
    static final float LIGHT = 0.4f;
    /** At night, when he wants that dimmer (shared/nightCalm.ts). */
    static final float CALM = 0.24f;
    static final int WIDTH = 623;
    private static final int SIDE = 35;
    private static final int TOP = 27;
    private static final int WOVEN = 23;
    private static final int TEXT = 0xFFECD9BD;
    private static final int SOFT = 0xFFC9AD8F;
    private static final int WARM = 0xFFE6B27D;
    private static final double TAU = Math.PI * 2;

    private final float unit;
    private final TextPaint paint = new TextPaint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    private final Typeface plex;
    private final Typeface kufi;
    private final Bitmap motif;
    private final Bitmap moon;
    private IdleFeed feed = new IdleFeed("{}");
    private Bitmap light;
    private Bitmap moonFace;
    private int moonDay = -1;
    private int height = 317;

    IdleCard(Context context, float unit) {
        super(context);
        this.unit = unit;
        AssetManager assets = context.getAssets();
        plex = font(assets, "idle/plex.ttf");
        kufi = font(assets, "idle/kufi.ttf");
        motif = picture(assets, "launcher/assets/turaif/sadu-uwairjan.webp");
        moon = picture(assets, "launcher/assets/turaif/moon.webp");
        setAlpha(LIGHT);
    }

    private static Typeface font(AssetManager assets, String name) {
        try {
            return Typeface.createFromAsset(assets, name);
        } catch (RuntimeException missing) {
            return Typeface.SANS_SERIF;
        }
    }

    private static Bitmap picture(AssetManager assets, String name) {
        try (InputStream in = assets.open(name)) {
            return BitmapFactory.decodeStream(in);
        } catch (IOException missing) {
            return null;
        }
    }

    void show(IdleFeed next) {
        feed = next;
        int before = height;
        height = measure(System.currentTimeMillis());
        if (height != before || light == null) {
            light = GlassLight.paint(WIDTH, height, 36);
            requestLayout();
        }
        invalidate();
    }

    int cardHeight() {
        return height;
    }

    private int measure(long now) {
        return TOP + 92 + 17 + 18 + 14 + 44 + (feed.match(now) != null ? 15 + 1 + 14 + 38 : 0) + 29;
    }

    @Override
    protected void onMeasure(int widthSpec, int heightSpec) {
        setMeasuredDimension(Math.round(WIDTH * unit), Math.round(height * unit));
    }

    // ---- Words along a line, from the reading side ---------------------------------------------------------------------

    private void style(float size, int colour, Typeface face) {
        paint.setTextSize(size);
        paint.setColor(colour);
        paint.setTypeface(face);
        paint.setStyle(Paint.Style.FILL);
        paint.setShader(null);
    }

    /** Draws at `from` measured from the reading side and returns where the words end. */
    private float word(Canvas canvas, String text, float from, float baseline) {
        float width = paint.measureText(text);
        canvas.drawText(text, feed.rtl ? WIDTH - from - width : from, baseline, paint);
        return from + width;
    }

    private float words(String text, float size, Typeface face) {
        style(size, TEXT, face);
        return paint.measureText(text);
    }

    private static String left(long ms) {
        long minutes = Math.max(0, (ms + 59999) / 60000);
        return minutes / 60 + ":" + (minutes % 60 < 10 ? "0" : "") + minutes % 60;
    }

    @Override
    protected void onDraw(Canvas canvas) {
        long now = System.currentTimeMillis();
        canvas.scale(unit, unit);
        glass(canvas);
        JSONObject day = feed.day(now);
        top(canvas, now, day);
        IdleFeed.Prayer next = feed.prayer(now);
        float woven = TOP + 92 + 17;
        weave(canvas, woven, next.at > next.before && next.before > 0
                ? (now - next.before) / (float) (next.at - next.before) : 0);
        float baseline = woven + 18 + 14 + 32;
        prayer(canvas, next, now, baseline);
        weather(canvas, feed.weather(now), baseline);
        match(canvas, feed.match(now), baseline + 12);
    }

    private void glass(Canvas canvas) {
        RectF box = new RectF(0, 0, WIDTH, height);
        RadialGradient body = new RadialGradient(0, 0, 1, new int[] {0xFF24130B, 0xFF0E0704}, new float[] {0, 0.7f},
                Shader.TileMode.CLAMP);
        Matrix place = new Matrix();
        place.setScale(0.9f * WIDTH, 1.2f * height);
        place.postTranslate(0.18f * WIDTH, 0);
        body.setLocalMatrix(place);
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(0xFFFFFFFF);
        paint.setShader(body);
        canvas.drawRoundRect(box, 36, 36, paint);
        paint.setShader(null);
        if (light != null) {
            paint.setAlpha(77);
            canvas.drawBitmap(light, 0, 0, paint);
            paint.setAlpha(255);
        }
    }

    private void top(Canvas canvas, long now, JSONObject day) {
        float at = SIDE;
        if (feed.showTime) {
            style(88, TEXT, plex);
            at = word(canvas, feed.clock(now), at, TOP + 76);
            String period = feed.period(now);
            if (!period.isEmpty()) {
                style(23, 0xFFC9A583, plex);
                at = word(canvas, period, at + 9, TOP + 76) + 9;
            }
            at += 11;
        }
        if (feed.showDate && day != null) {
            // A long month beside a wide hour is written a little smaller, never under the moon.
            float room = WIDTH - SIDE - 70 - 14 - at;
            String hijri = day.optString("hijri");
            String date = day.optString("date");
            float widest = Math.max(words(hijri, 21, plex), words(date, 21, plex));
            style(widest > room ? 21 * room / widest : 21, SOFT, plex);
            word(canvas, hijri, at, TOP + 37);
            word(canvas, date, at, TOP + 70);
        }
        if (day != null && moon != null) {
            face(day.optInt("moon", 15));
            float x = feed.rtl ? SIDE : WIDTH - SIDE - 70;
            paint.setAlpha(204);
            canvas.drawBitmap(moonFace, null, new RectF(x, TOP + 11, x + 70, TOP + 81), paint);
            paint.setAlpha(255);
        }
    }

    /** Tonight's moon, as turaifPainter.ts paints it: a faint whole disc and its lit part. */
    private void face(int hijriDay) {
        if (hijriDay == moonDay) {
            return;
        }
        moonDay = hijriDay;
        int size = 184;
        float r = size / 2f;
        double age = Math.min(0.94, Math.max(0.06, (hijriDay - 0.5) / 29.5));
        boolean waxing = age <= 0.5;
        int side = waxing ? 1 : -1;
        Bitmap mask = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas shape = new Canvas(mask);
        Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        fill.setColor(0xFFFFFFFF);
        fill.setAlpha(43);
        fill.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.ADD));
        shape.translate(r, r);
        shape.rotate((float) Math.toDegrees(waxing ? 0.7 : -0.7));
        for (int index = 0; index < 6; index++) {
            double bulge = Math.cos(TAU * Math.min(0.999, Math.max(0.001, age + (index / 6.0 - 0.5) * 0.035)));
            Path path = new Path();
            for (int step = 0; step <= 60; step++) {
                double angle = -Math.PI / 2 + Math.PI * step / 60;
                float x = (float) (side * Math.cos(angle) * r);
                float y = (float) (Math.sin(angle) * r);
                if (step == 0) {
                    path.moveTo(x, y);
                } else {
                    path.lineTo(x, y);
                }
            }
            for (int step = 60; step >= 0; step--) {
                double angle = -Math.PI / 2 + Math.PI * step / 60;
                path.lineTo((float) (side * Math.cos(angle) * r * bulge), (float) (Math.sin(angle) * r));
            }
            path.close();
            shape.drawPath(path, fill);
        }
        Bitmap disc = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas whole = new Canvas(disc);
        RectF box = new RectF(0, 0, size, size);
        Paint plain = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        whole.drawBitmap(moon, null, box, plain);
        plain.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.DST_IN));
        whole.drawBitmap(mask, 0, 0, plain);
        moonFace = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas face = new Canvas(moonFace);
        plain.setXfermode(null);
        plain.setAlpha(36);
        face.drawBitmap(moon, null, box, plain);
        plain.setAlpha(255);
        face.drawBitmap(disc, 0, 0, plain);
    }

    private void weave(Canvas canvas, float y, float part) {
        if (motif == null) {
            return;
        }
        float step = (WIDTH - 2 * SIDE) / (float) WOVEN;
        int done = Math.round(Math.min(1, part) * WOVEN);
        for (int index = 0; index < WOVEN; index++) {
            float x = feed.rtl ? WIDTH - SIDE - (index + 1) * step : SIDE + index * step;
            paint.setAlpha(index < done ? 255 : 56);
            canvas.drawBitmap(motif, null, new RectF(x, y, x + step, y + 18), paint);
        }
        paint.setAlpha(255);
    }

    private void prayer(Canvas canvas, IdleFeed.Prayer next, long now, float baseline) {
        style(29, TEXT, kufi);
        float at = word(canvas, next.name, SIDE, baseline);
        if (!next.fasting.isEmpty()) {
            style(21, WARM, plex);
            at = word(canvas, next.fasting, at + 11, baseline);
        }
        if (next.at > now) {
            style(24, SOFT, plex);
            at = word(canvas, next.time, at + 14, baseline) + 14;
            style(24, WARM, plex);
            word(canvas, left(next.at - now), at, baseline);
        }
    }

    private void weather(Canvas canvas, JSONObject weather, float baseline) {
        if (weather == null) {
            return;
        }
        String degrees = weather.optString("temp");
        String text = weather.optString("text");
        float width = 30 + 9 + words(degrees, 29, plex) + 9 + words(text, 21, plex) + 9;
        float at = WIDTH - SIDE - width;
        float x = feed.rtl ? WIDTH - at - 30 : at;
        canvas.save();
        canvas.translate(x, baseline - 25);
        canvas.scale(30 / 24f, 30 / 24f);
        sky(canvas, weather.optString("icon"));
        canvas.restore();
        style(29, TEXT, plex);
        at = word(canvas, degrees, at + 39, baseline);
        style(21, SOFT, plex);
        word(canvas, text, at + 9, baseline);
    }

    /** The sky signs of the launcher (lucide, ISC) in their 24 x 24 box. */
    private void sky(Canvas canvas, String kind) {
        paint.setShader(null);
        paint.setColor(0xFFD8B083);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(2);
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setStrokeJoin(Paint.Join.ROUND);
        Path path = new Path();
        if ("sun".equals(kind)) {
            path.addCircle(12, 12, 4, Path.Direction.CW);
            for (int ray = 0; ray < 8; ray++) {
                double angle = ray * Math.PI / 4;
                path.moveTo((float) (12 + 8 * Math.cos(angle)), (float) (12 + 8 * Math.sin(angle)));
                path.lineTo((float) (12 + 10 * Math.cos(angle)), (float) (12 + 10 * Math.sin(angle)));
            }
        } else if ("moon".equals(kind)) {
            path.addArc(new RectF(3, 3, 21, 21), 3, 264);
            path.arcTo(new RectF(11, 1, 23, 13), 212, -154);
            path.close();
        } else if ("cloud".equals(kind)) {
            path.addArc(new RectF(2, 5, 16, 19), 90, 253.4f);
            path.lineTo(17.5f, 10);
            path.arcTo(new RectF(13, 10, 22, 19), -90, 180);
            path.close();
        } else {
            path.addArc(new RectF(2, 3, 16, 17), 135.6f, 207.8f);
            path.lineTo(17.5f, 8);
            path.arcTo(new RectF(13, 8, 22, 17), -90, 146.3f);
            if ("fog".equals(kind)) {
                path.moveTo(7, 17);
                path.lineTo(16, 17);
                path.moveTo(9, 21);
                path.lineTo(17, 21);
            } else if ("storm".equals(kind)) {
                path.moveTo(13, 12);
                path.lineTo(10, 17);
                path.lineTo(14, 17);
                path.lineTo(11, 22);
            } else {
                path.moveTo(16, 14);
                path.lineTo(16, 20);
                path.moveTo(8, 14);
                path.lineTo(8, 20);
                path.moveTo(12, 16);
                path.lineTo(12, 22);
            }
        }
        canvas.drawPath(path, paint);
        paint.setStyle(Paint.Style.FILL);
    }

    private void match(Canvas canvas, JSONObject match, float y) {
        if (match == null) {
            return;
        }
        float line = y + 15;
        paint.setShader(null);
        paint.setColor(0x26E6C9A3);
        canvas.drawRect(SIDE, line, WIDTH - SIDE, line + 1, paint);
        float baseline = line + 14 + 28;
        String home = match.optString("home");
        String away = match.optString("away");
        String when = match.optString("when");
        String score = match.optString("score");
        boolean played = !score.isEmpty();
        // Numbers alone are laid out from left to right: the mark keeps each side's goals beside its name in Arabic.
        String middle = played ? (feed.rtl ? "\u200F" : "") + score : "–";
        float gap = played ? 15 : 12;
        float end = WIDTH - SIDE - words(when, 21, plex);
        float room = end - 18 - SIDE - 2 * gap - words(middle, played ? 27 : 24, plex);
        float homeWidth = words(home, 24, plex);
        float awayWidth = words(away, 24, plex);
        if (homeWidth + awayWidth > room) {
            // The longer name gives way first.
            home = fit(home, Math.max(room / 2, room - awayWidth));
            away = fit(away, Math.max(room / 2, room - homeWidth));
        }
        style(24, TEXT, plex);
        float at = word(canvas, home, SIDE, baseline);
        style(played ? 27 : 24, played ? 0xFFFFD9A0 : SOFT, plex);
        at = word(canvas, middle, at + gap, baseline) + gap;
        style(24, TEXT, plex);
        word(canvas, away, at, baseline);
        style(21, SOFT, plex);
        word(canvas, when, end, baseline);
    }

    /** The words in the paint's present style, cut with a sign when they are wider than the room. */
    private String fit(String text, float room) {
        return TextUtils.ellipsize(text, paint, Math.max(0, room), TextUtils.TruncateAt.END).toString();
    }
}
