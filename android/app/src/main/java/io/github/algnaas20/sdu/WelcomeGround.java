package io.github.algnaas20.sdu;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RadialGradient;
import android.graphics.Shader;
import android.view.View;

/**
 * The ground of the greeting (Welcome.module.css), drawn by the app itself. The page shows its last picture, Home, for more
 * than a second when the TV is switched on; this lies over it from the moment the screen goes off until the page has drawn
 * its own ground.
 */
final class WelcomeGround extends View {
    private final Paint paint = new Paint();

    WelcomeGround(Context context) {
        super(context);
    }

    @Override
    protected void onSizeChanged(int width, int height, int oldWidth, int oldHeight) {
        float x = width * 0.5f;
        float y = height * 0.46f;
        // As far as the farthest corner, like a circle in CSS.
        paint.setShader(new RadialGradient(x, y, Math.max(1, (float) Math.hypot(x, height - y)),
                new int[] {0xFF3A2412, 0xFF1C120B, 0xFF120B07, 0xFF120B07}, new float[] {0, 0.48f, 0.78f, 1},
                Shader.TileMode.CLAMP));
    }

    @Override
    protected void onDraw(Canvas canvas) {
        canvas.drawPaint(paint);
    }
}
