package io.github.algnaas20.sdu;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.KeyEvent;

/**
 * A camera saw somebody: a small glass at the corner, over any app, with the picture of that moment. OK opens the camera,
 * Back sends the glass away, and by itself it goes after a few seconds. Main thread only.
 */
final class CamNotice {
    interface Opener {
        void open(int channel);
    }

    private static final int ROOM = 36;
    private static final int WIDTH = 600;
    private static final int HEIGHT = 148;
    private static final int EDGE = 60;
    private static final int PICTURE = 196;
    private static final int STAY_MS = 9_000;
    /** An OK that was already on its way belongs to the film. */
    private static final int NOT_YET_MS = 900;

    private final Context context;
    private final Opener opener;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable leave = this::hide;
    private GlassStage glass;
    private int bodyTint = 0xE6FFFFFF;
    private int channel;
    private int turn;
    private long since;

    CamNotice(Context context, Opener opener) {
        this.context = context;
        this.opener = opener;
    }

    void bodyTint(int argb) {
        bodyTint = argb;
    }

    /** row: its place at the corner, 0 the uppermost. Gives back the number of this showing, for its picture. */
    int show(int camera, String name, String kind, int row) {
        hide();
        android.content.res.Configuration tv = context.getResources().getConfiguration();
        boolean arabic = "ar".equals(tv.getLocales().get(0).getLanguage());
        boolean rightToLeft = tv.getLayoutDirection() == android.view.View.LAYOUT_DIRECTION_RTL;
        channel = camera;
        glass = new GlassStage(context, "SDU camera", rightToLeft, 1920 - EDGE - WIDTH - ROOM,
                EDGE - ROOM + row * (HEIGHT + 24), WIDTH + ROOM * 2, HEIGHT + ROOM * 2);
        GlassStage.Sheet stage = glass.stage;
        stage.light(0);
        double end = ROOM + WIDTH - 28;
        glass.picture(stage, "away-body", 0, 0, WIDTH + ROOM * 2, HEIGHT + ROOM * 2).tint(bodyTint);
        glass.picture(stage, "away-light", ROOM, ROOM, WIDTH, HEIGHT);
        glass.picture(stage, "tile", end - 68, ROOM + 40, 68, 68);
        boolean person = kind.equals(CamEvents.PERSON);
        boolean car = kind.equals(CamEvents.CAR);
        glass.picture(stage, person ? "icon-person" : car ? "icon-car" : "icon-camera", end - 52, ROOM + 56, 36, 36);
        double room = WIDTH - 28 - 88 - PICTURE - 34;
        String what = person ? arabic ? "شخص" : "Person" : car ? arabic ? "سيارة" : "Car" : arabic ? "حركة" : "Motion";
        glass.line(stage, what + " · " + name, end - 88, ROOM + 38, 30, GlassStage.CREAM, room, true, GlassStage.Side.START);
        glass.line(stage, arabic ? "الحين. OK يفتح الكاميرا" : "Now. OK opens the camera", end - 88, ROOM + 82, 21,
                GlassStage.SOFT, room);
        if (!glass.show()) {
            glass = null;
            return -1;
        }
        since = SystemClock.uptimeMillis();
        GlassStage shown = glass;
        Motion.run(shown.fade, .3, shown.stage::light);
        main.postDelayed(leave, STAY_MS);
        return ++turn;
    }

    /** The picture comes a moment after the words. */
    void picture(int showing, byte[] jpeg) {
        if (glass == null || showing != turn || jpeg == null) {
            return;
        }
        BitmapFactory.Options size = new BitmapFactory.Options();
        size.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(jpeg, 0, jpeg.length, size);
        size.inSampleSize = Math.max(1, Integer.highestOneBit(Math.max(1, size.outWidth / 480)));
        size.inJustDecodeBounds = false;
        Bitmap still = BitmapFactory.decodeByteArray(jpeg, 0, jpeg.length, size);
        if (still != null) {
            GlassStage.Sheet sheet = glass.sheet(glass.stage);
            sheet.light(0);
            glass.still(sheet, still, ROOM + 20, ROOM + 19, PICTURE, PICTURE * 9 / 16.0);
            Motion.run(glass.fade + "picture", .25, sheet::light);
        }
    }

    boolean shown() {
        return glass != null;
    }

    boolean takes(int code) {
        if (glass == null || SystemClock.uptimeMillis() - since < NOT_YET_MS) {
            return false;
        }
        return code == KeyEvent.KEYCODE_DPAD_CENTER || code == KeyEvent.KEYCODE_ENTER || code == KeyEvent.KEYCODE_BACK;
    }

    void down(int code) {
        if (glass != null) {
            hide();
            if (code != KeyEvent.KEYCODE_BACK) {
                opener.open(channel);
            }
        }
    }

    void hide() {
        main.removeCallbacks(leave);
        if (glass == null) {
            return;
        }
        GlassStage gone = glass;
        glass = null;
        double from = gone.stage.light();
        Motion.run(gone.fade, .2, part -> gone.stage.light(from * (1 - part)), () -> {
            gone.hide();
            GlassStage.dropPictures();
        });
    }
}
