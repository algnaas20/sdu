package io.github.algnaas20.sdu;

import android.content.Context;
import android.content.res.AssetManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.LightingColorFilter;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * A see-through window over whatever is on the screen, and what is painted on it: SDU's settings menu, volume bar and
 * notices. The same pictures, fonts and measures as on the Samsung (sdu/watcher/menu/MenuView.cs), for a screen 1920
 * wide. It never takes the keyboard, so the film behind goes on; the keys come from {@link KeyService}.
 */
final class GlassStage {
    static final int CREAM = 0xFFFFF1DC;
    static final int SOFT = 0xFFE9CEB5;
    static final int GOLD = 0xFFFFD69E;
    static final int FAINT = 0x61FFF1DC;
    /** Samsung writes 75 dots to the inch: its size 26 is 27 pixels high. */
    private static final float LETTER = 75f / 72f;

    enum Side { START, MIDDLE, END }

    private static final Map<String, Bitmap> PICTURES = new HashMap<>();
    private static Typeface plex;
    private static Typeface kufi;

    /** Something drawn, at a place of its own on its sheet. */
    static final class Mark {
        final Sheet sheet;
        double x;
        double y;
        double width;
        double height;
        String text = "";
        private Bitmap picture;
        private int border;
        /** A plain round plate in one colour; 0 for everything else. */
        private float radius;
        private TextPaint letters;
        private StaticLayout block;
        private int colour = 0xFFFFFFFF;
        private boolean visible = true;
        private double grown = 1;

        private Mark(Sheet sheet) {
            this.sheet = sheet;
        }

        void moveTo(double left, double top) {
            x = left;
            y = top;
            sheet.changed();
        }

        void resize(double wide, double high) {
            width = wide;
            height = high;
            sheet.changed();
        }

        double grown() {
            return grown;
        }

        /** A picture larger or smaller than it lies there, about its own middle. */
        void grow(double times) {
            grown = times;
            sheet.changed();
        }

        void show(boolean on) {
            visible = on;
            sheet.changed();
        }

        /** Colour with its share of opacity; pictures are multiplied with it. */
        void tint(int argb) {
            colour = argb;
            sheet.changed();
        }

        void delete() {
            sheet.marks.remove(this);
            sheet.changed();
        }

        private void draw(Canvas canvas, double light, Paint paint) {
            int alpha = (int) Math.round((colour >>> 24) * light);
            if (!visible || alpha <= 0) {
                return;
            }
            if (grown != 1) {
                canvas.save();
                canvas.scale((float) grown, (float) grown, (float) (x + sheet.offsetX + width / 2),
                        (float) (y + sheet.offsetY + height / 2));
                paint(canvas, alpha, paint);
                canvas.restore();
            } else {
                paint(canvas, alpha, paint);
            }
        }

        private void paint(Canvas canvas, int alpha, Paint paint) {
            float left = Math.round(x + sheet.offsetX);
            float top = Math.round(y + sheet.offsetY);
            if (picture != null) {
                paint.setAlpha(alpha);
                paint.setColorFilter((colour & 0xFFFFFF) == 0xFFFFFF ? null : new LightingColorFilter(colour, 0));
                stretch(canvas, left, top, paint);
                return;
            }
            if (radius > 0) {
                paint.setColorFilter(null);
                paint.setColor(colour);
                paint.setAlpha(alpha);
                canvas.drawRoundRect(left, top, left + (float) width, top + (float) height, radius, radius, paint);
                return;
            }
            letters.setColor(colour);
            letters.setAlpha(alpha);
            if (block != null) {
                canvas.save();
                canvas.translate(left, top);
                block.draw(canvas);
                canvas.restore();
            } else {
                canvas.drawText(text, left, top - letters.getFontMetrics().ascent, letters);
            }
        }

        /** Nine pieces: the corners keep their size while the rest is stretched. */
        private void stretch(Canvas canvas, float left, float top, Paint paint) {
            float right = left + Math.round(width);
            float bottom = top + Math.round(height);
            if (border == 0) {
                canvas.drawBitmap(picture, null, new RectF(left, top, right, bottom), paint);
                return;
            }
            int wide = picture.getWidth();
            int high = picture.getHeight();
            // Something of the middle has to be left to stretch.
            int corner = Math.min(border, (Math.min(wide, high) - 2) / 2);
            float edgeX = Math.min(corner, (right - left) / 2);
            float edgeY = Math.min(corner, (bottom - top) / 2);
            int[] fromX = {0, corner, wide - corner, wide};
            int[] fromY = {0, corner, high - corner, high};
            float[] toX = {left, left + edgeX, right - edgeX, right};
            float[] toY = {top, top + edgeY, bottom - edgeY, bottom};
            for (int row = 0; row < 3; row++) {
                for (int column = 0; column < 3; column++) {
                    if (toX[column + 1] > toX[column] && toY[row + 1] > toY[row]) {
                        canvas.drawBitmap(picture, new Rect(fromX[column], fromY[row], fromX[column + 1], fromY[row + 1]),
                                new RectF(toX[column], toY[row], toX[column + 1], toY[row + 1]), paint);
                    }
                }
            }
        }
    }

    /** Marks that move, fade and end at an edge together; what lies on the sheet is drawn before the sheets inside it. */
    final class Sheet {
        final List<Mark> marks = new ArrayList<>();
        private final List<Sheet> inner = new ArrayList<>();
        private final Sheet over;
        private final RectF edge = new RectF(0, 0, width, height);
        double offsetX;
        double offsetY;
        private double light = 1;

        private Sheet(Sheet over) {
            this.over = over;
            if (over != null) {
                over.inner.add(this);
            }
        }

        private void changed() {
            view.invalidate();
        }

        void cut(double x, double y, double wide, double high) {
            double left = across(x, wide);
            edge.set((float) left, (float) y, (float) (left + wide), (float) (y + high));
            changed();
        }

        double light() {
            return light;
        }

        void light(double share) {
            light = Math.max(0, Math.min(1, share));
            changed();
        }

        void shift(double x, double y) {
            offsetX = x;
            offsetY = y;
            changed();
        }

        void clear() {
            marks.clear();
            changed();
        }

        void delete() {
            marks.clear();
            inner.clear();
            if (over != null) {
                over.inner.remove(this);
            }
            changed();
        }

        private void draw(Canvas canvas, double shining, Paint paint) {
            double now = shining * light;
            if (now <= 0) {
                return;
            }
            canvas.save();
            canvas.clipRect(edge);
            for (int index = 0; index < marks.size(); index++) {
                marks.get(index).draw(canvas, now, paint);
            }
            for (int index = 0; index < inner.size(); index++) {
                inner.get(index).draw(canvas, now, paint);
            }
            canvas.restore();
        }
    }

    private final class Face extends View {
        private final Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG);

        Face(Context context) {
            super(context);
        }

        @Override
        protected void onMeasure(int across, int down) {
            if (part) {
                // As large as what is painted, whatever room there is.
                setMeasuredDimension(Math.round(width * unit), Math.round(height * unit));
            } else {
                super.onMeasure(across, down);
            }
        }

        @Override
        protected void onDraw(Canvas canvas) {
            canvas.scale(unit, unit);
            stage.draw(canvas, 1, paint);
            fade(canvas, 0, softLeft);
            fade(canvas, getWidth() / unit, -softRight);
            if (softBottom > 0) {
                float end = getHeight() / unit;
                Paint nothing = new Paint();
                nothing.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.DST_IN));
                nothing.setShader(new LinearGradient(0, end - softBottom, 0, end, 0xFF000000, 0, Shader.TileMode.CLAMP));
                canvas.drawRect(0, end - softBottom, getWidth() / unit, end, nothing);
            }
        }

        /** Out of nothing at the edge to all of it so far inside. */
        private void fade(Canvas canvas, float edge, float inside) {
            if (inside != 0) {
                Paint nothing = new Paint();
                nothing.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.DST_IN));
                nothing.setShader(new LinearGradient(edge, 0, edge + inside, 0, 0, 0xFF000000, Shader.TileMode.CLAMP));
                canvas.drawRect(Math.min(edge, edge + inside), 0, Math.max(edge, edge + inside), getHeight() / unit, nothing);
            }
        }
    }

    private static int made;

    final int width;
    final int height;
    final Sheet stage;
    /** The name its coming and going has in {@link Motion}: one window never ends the going of another. */
    final String fade = "fade" + ++made;
    private final Context context;
    private final boolean rightToLeft;
    private final float unit;
    private final Face view;
    private final WindowManager.LayoutParams place;
    private boolean shown;
    private boolean part;
    private int softLeft;
    private int softRight;
    private int softBottom;

    /** Its place and size in pixels of a screen 1920 wide. */
    GlassStage(Context context, String name, boolean rightToLeft, int x, int y, int width, int height) {
        this.context = context;
        this.rightToLeft = rightToLeft;
        this.width = width;
        this.height = height;
        unit = context.getResources().getDisplayMetrics().widthPixels / 1920f;
        view = new Face(context);
        stage = new Sheet(null);
        place = new WindowManager.LayoutParams(Math.round(width * unit), Math.round(height * unit),
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.TRANSLUCENT);
        place.gravity = Gravity.TOP | Gravity.LEFT;
        place.x = Math.round(x * unit);
        place.y = Math.round(y * unit);
        place.setTitle(name);
    }

    /** Without a window of its own: a part of somebody else's (the keyboard), the same in every language. */
    GlassStage(Context context, int width, int height) {
        this(context, "", true, 0, 0, width, height);
        part = true;
    }

    View view() {
        return view;
    }

    private WindowManager windows() {
        return context.getSystemService(WindowManager.class);
    }

    private int askedWide;
    private int askedHigh;

    /** False when the TV refuses the window. */
    boolean show() {
        if (!shown) {
            askedWide = place.width;
            askedHigh = place.height;
            try {
                windows().addView(view, place);
                shown = true;
            } catch (RuntimeException refused) {
                return false;
            }
        }
        return true;
    }

    void hide() {
        if (shown) {
            shown = false;
            windows().removeViewImmediate(view);
        }
    }

    /** So wide the glass comes out of nothing at its left and right end. */
    void soften(int left, int right) {
        softLeft = left;
        softRight = right;
        view.invalidate();
    }

    /** So high it goes out at its lower end. */
    void softenBottom(int high) {
        if (softBottom != high) {
            softBottom = high;
            view.invalidate();
        }
    }

    /** Only this part of it is a window: the rest of the screen stays the film's. What is painted keeps its place. */
    void window(int x, int y, int wide, int high) {
        place.width = Math.round(wide * unit);
        place.height = Math.round(high * unit);
        moveTo(x, y);
    }

    void moveTo(int x, int y) {
        int left = Math.round(x * unit);
        int top = Math.round(y * unit);
        // What was asked for last, not what the view measures: that comes a frame later.
        if (place.x == left && place.y == top && askedWide == place.width && askedHigh == place.height) {
            return;
        }
        place.x = left;
        place.y = top;
        askedWide = place.width;
        askedHigh = place.height;
        if (shown) {
            windows().updateViewLayout(view, place);
        }
    }

    Sheet sheet(Sheet over) {
        return new Sheet(over);
    }

    // ---- Everything is laid out as Arabic reads it; other languages see it in the mirror. -------------------------------

    double across(double x, double wide) {
        return rightToLeft ? x : width - x - wide;
    }

    String onward() {
        return rightToLeft ? "arrow-left" : "arrow-right";
    }

    String backward() {
        return rightToLeft ? "arrow-right" : "arrow-left";
    }

    boolean rightToLeft() {
        return rightToLeft;
    }

    // ---- The kit ---------------------------------------------------------------------------------------------------------

    private Bitmap art(String name) {
        return PICTURES.computeIfAbsent(name, missing -> {
            try (InputStream in = context.getAssets().open("glass/" + missing + ".png")) {
                return BitmapFactory.decodeStream(in);
            } catch (IOException none) {
                return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888);
            }
        });
    }

    /** A picture that is not of the kit: a camera's. */
    Mark still(Sheet sheet, Bitmap still, double x, double y, double wide, double high) {
        Mark mark = new Mark(sheet);
        mark.picture = still;
        mark.x = across(x, wide);
        mark.y = y;
        mark.width = wide;
        mark.height = high;
        sheet.marks.add(mark);
        sheet.changed();
        return mark;
    }

    /** Seen for a few seconds and here all day: the pictures are read again the next time. */
    static void dropPictures() {
        PICTURES.clear();
    }

    private static Typeface font(AssetManager assets, String name) {
        try {
            return Typeface.createFromAsset(assets, "idle/" + name);
        } catch (RuntimeException missing) {
            return Typeface.SANS_SERIF;
        }
    }

    private TextPaint letters(float size, boolean heading) {
        if (plex == null) {
            plex = font(context.getAssets(), "plex.ttf");
            kufi = font(context.getAssets(), "kufi.ttf");
        }
        TextPaint paint = new TextPaint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
        paint.setTypeface(heading ? kufi : plex);
        paint.setTextSize(size * LETTER);
        return paint;
    }

    Mark picture(Sheet sheet, String name, double x, double y, double wide, double high) {
        return picture(sheet, name, x, y, wide, high, 0);
    }

    /** A border keeps its corners while the rest is stretched. */
    Mark picture(Sheet sheet, String name, double x, double y, double wide, double high, int border) {
        return placed(sheet, name, across(x, wide), y, wide, high, border);
    }

    /** A plate nothing shines through. */
    Mark plate(Sheet sheet, double x, double y, double wide, double high, double radius, int colour) {
        Mark mark = new Mark(sheet);
        mark.radius = (float) radius;
        mark.colour = colour;
        mark.x = across(x, wide);
        mark.y = y;
        mark.width = wide;
        mark.height = high;
        sheet.marks.add(mark);
        sheet.changed();
        return mark;
    }

    /** At a place that is the screen's own, the same in every language. */
    Mark placed(Sheet sheet, String name, double left, double y, double wide, double high, int border) {
        Mark mark = new Mark(sheet);
        mark.picture = art(name);
        mark.border = border;
        mark.x = left;
        mark.y = y;
        mark.width = wide;
        mark.height = high;
        sheet.marks.add(mark);
        sheet.changed();
        return mark;
    }

    /** A picture of the whole screen. */
    void whole(Sheet sheet, Bitmap picture) {
        Mark mark = new Mark(sheet);
        mark.picture = picture;
        mark.width = 1920;
        mark.height = 1080;
        sheet.marks.add(mark);
        sheet.changed();
    }

    /** Turaif at this time of the day, the picture Home is painted from, under a dark glass that calms it. */
    void scene(Sheet sheet, String phase) {
        for (String part : new String[] {"sky", "land"}) {
            Mark mark = new Mark(sheet);
            mark.picture = PICTURES.computeIfAbsent(phase + part, missing -> {
                try (InputStream in = context.getAssets().open("launcher/assets/turaif/" + phase + "-" + part + ".webp")) {
                    return BitmapFactory.decodeStream(in);
                } catch (IOException none) {
                    return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888);
                }
            });
            mark.width = 1920;
            mark.height = 1080;
            sheet.marks.add(mark);
        }
        Mark dim = new Mark(sheet);
        dim.picture = PICTURES.computeIfAbsent("dim", missing -> {
            Bitmap one = Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888);
            one.eraseColor(0xFF1A0D07);
            return one;
        });
        dim.width = 1920;
        dim.height = 1080;
        dim.colour = 0x59FFFFFF;
        sheet.marks.add(dim);
        sheet.changed();
    }

    void change(Mark mark, String name) {
        mark.picture = art(name);
        mark.sheet.changed();
    }

    /** Whether its first letter is of a script written from right to left. */
    private static boolean leftward(String text) {
        for (int index = 0; index < text.length(); index++) {
            char letter = text.charAt(index);
            if (Character.isLetter(letter)) {
                return letter >= 0x590 && letter < 0x900 || letter >= 0xfb1d && letter < 0xff00;
            }
        }
        return false;
    }

    /** One line; x is its start in the reading direction (or its middle), y the middle of its height. */
    Mark line(Sheet sheet, String text, double x, double y, float size, int colour, double room, boolean heading, Side side) {
        Mark mark = new Mark(sheet);
        mark.letters = letters(size, heading && leftward(text));
        // A long title is written smaller before it is cut.
        for (float smaller = size; heading && smaller > 22 && mark.letters.measureText(text) > room; smaller -= 2) {
            mark.letters.setTextSize((smaller - 2) * LETTER);
        }
        mark.colour = colour;
        sheet.marks.add(mark);
        write(mark, text, x, y, room, side);
        return mark;
    }

    Mark line(Sheet sheet, String text, double x, double y, float size, int colour, double room) {
        return line(sheet, text, x, y, size, colour, room, false, Side.START);
    }

    void write(Mark mark, String text, double x, double y, double room, Side side) {
        mark.text = TextUtils.ellipsize(text, mark.letters, (float) room, TextUtils.TruncateAt.END).toString();
        Paint.FontMetrics lines = mark.letters.getFontMetrics();
        mark.width = mark.letters.measureText(mark.text);
        mark.height = lines.descent - lines.ascent;
        double left = side == Side.START ? x - mark.width : side == Side.MIDDLE ? x - mark.width / 2 : x;
        mark.moveTo(across(left, mark.width), y - mark.height / 2);
    }

    /** Words that lie on the film itself and not on glass: a soft dark edge, for a bright picture. */
    static Mark shade(Mark mark) {
        mark.letters.setShadowLayer(5, 0, 1, 0xCC0E0704);
        return mark;
    }

    /** Several lines, as high as they need. */
    Mark paragraph(Sheet sheet, String text, double x, double y, double wide, float size, int colour) {
        Mark mark = new Mark(sheet);
        mark.letters = letters(size, false);
        mark.colour = colour;
        mark.block = StaticLayout.Builder.obtain(text, 0, text.length(), mark.letters, (int) wide)
                .setAlignment(rightToLeft == leftward(text) ? Layout.Alignment.ALIGN_NORMAL : Layout.Alignment.ALIGN_OPPOSITE)
                .setLineSpacing(0, 1.06f).setIncludePad(false).build();
        mark.width = wide;
        mark.height = mark.block.getHeight();
        mark.x = across(x, wide);
        mark.y = y;
        sheet.marks.add(mark);
        sheet.changed();
        return mark;
    }
}
