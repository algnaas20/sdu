package io.github.algnaas20.sdu;

import android.content.Context;

import java.util.ArrayList;
import java.util.List;

/**
 * The slider the TV leaves at the bottom of the screen while a film's brightness or colour is set, in SDU's glass: the
 * TV's own lies right under it and takes the keys, this one follows what it says ({@link SettingsSkin}).
 */
final class GlassStrip {
    private static final int ROOM = 36;
    /** Beyond the TV's own on each side, so that its corners stay under the round ones. */
    private static final int OVER = 16;
    private static final int ROW = 150;

    private static final class Row {
        double knob;
        double drawn;
        GlassStage.Mark name;
        GlassStage.Mark fill;
        GlassStage.Mark dot;
        GlassStage.Mark value;
    }

    private final Context context;
    private final List<Row> rows = new ArrayList<>();
    private GlassStage glass;
    private int bodyTint = 0xE6FFFFFF;
    private double from;
    private double length;

    GlassStrip(Context context) {
        this.context = context;
    }

    void bodyTint(int argb) {
        bodyTint = argb;
    }

    boolean shown() {
        return glass != null;
    }

    /** The TV's own place, in pixels of a screen 1920 wide. */
    void show(android.graphics.Rect place, List<TvSettings.Setting> settings, boolean rightToLeft) {
        boolean fresh = glass == null || rows.size() != settings.size();
        if (fresh) {
            draw(place, settings, rightToLeft);
        }
        for (int index = 0; index < rows.size(); index++) {
            Row row = rows.get(index);
            TvSettings.Setting setting = settings.get(index);
            double part = setting.max > setting.min ? (setting.number - setting.min) / (setting.max - setting.min) : 0;
            if (!row.value.text.equals(setting.shown)) {
                glass.write(row.value, setting.shown, row.value.x, row.value.y, 90, GlassStage.Side.MIDDLE);
            }
            double was = row.drawn;
            if (fresh) {
                stand(row, part);
            } else if (part != row.knob) {
                Motion.run(glass.fade + "row" + index, .12, share -> stand(row, was + (part - was) * share));
            }
            row.knob = part;
        }
    }

    private void draw(android.graphics.Rect place, List<TvSettings.Setting> settings, boolean rightToLeft) {
        hide();
        int wide = place.width() + OVER * 2;
        int high = ROW * settings.size() + OVER * 2;
        GlassStage stage = new GlassStage(context, "SDU slider", rightToLeft, place.left - OVER - ROOM,
                place.top - OVER - ROOM, wide + ROOM * 2, high + ROOM * 2);
        glass = stage;
        rows.clear();
        stage.stage.light(0);
        // The whole of the TV's own has to stay out of sight.
        stage.plate(stage.stage, ROOM + 1, ROOM + 1, wide - 2, high - 2, 44, 0xFF33190E);
        stage.picture(stage.stage, "list-body", 0, 0, wide + ROOM * 2, high + ROOM * 2, 90).tint(bodyTint);
        stage.picture(stage.stage, "list-light", ROOM, ROOM, wide, high, 60);
        double end = ROOM + wide - 48;
        from = ROOM + 150;
        length = wide - 150 - 300;
        for (int index = 0; index < settings.size(); index++) {
            TvSettings.Setting setting = settings.get(index);
            double middle = ROOM + OVER + ROW * index + ROW / 2.0;
            Row row = new Row();
            row.name = stage.line(stage.stage, setting.name, end, middle, 27, GlassStage.CREAM, 220);
            stage.placed(stage.stage, "track", bar(), middle - 4, length, 8, 3);
            row.fill = stage.placed(stage.stage, "fill", bar(), middle - 4, 8, 8, 3);
            row.dot = stage.placed(stage.stage, "knob", bar(), middle - 18, 36, 36, 0);
            row.value = stage.line(stage.stage, setting.shown, ROOM + 78, middle, 27, GlassStage.GOLD, 90, false,
                    GlassStage.Side.MIDDLE);
            rows.add(row);
        }
        stage.show();
        Motion.run(stage.fade, .18, stage.stage::light);
    }

    private double bar() {
        return glass.across(from, length);
    }

    /** The TV's sliders grow from left to right in every language. */
    private void stand(Row row, double part) {
        row.drawn = part;
        row.fill.resize(Math.max(8, length * part), 8);
        row.dot.moveTo(bar() + length * part - 18, row.dot.y);
    }

    void hide() {
        if (glass != null) {
            GlassStage gone = glass;
            for (int index = 0; index < rows.size(); index++) {
                Motion.stop(gone.fade + "row" + index);
            }
            glass = null;
            rows.clear();
            double light = gone.stage.light();
            Motion.run(gone.fade, .14, part -> gone.stage.light(light * (1 - part)), gone::hide);
        }
    }
}
