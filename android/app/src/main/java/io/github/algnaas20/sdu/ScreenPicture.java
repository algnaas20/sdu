package io.github.algnaas20.sdu;

import android.accessibilityservice.AccessibilityService;
import android.annotation.TargetApi;
import android.graphics.Bitmap;
import android.hardware.HardwareBuffer;
import android.os.Build;
import android.view.Display;

import java.util.function.Consumer;

/**
 * The screen as it stands before SDU's menu opens, so that it stays in sight while the TV's own settings work behind the
 * glass (SettingsSkin). It lives in the graphics memory only as long as the menu does and goes nowhere. A class of its own,
 * because Android 8 to 10 do not know what it is made of.
 */
@TargetApi(Build.VERSION_CODES.R)
final class ScreenPicture implements AccessibilityService.TakeScreenshotCallback {
    private final Consumer<Bitmap> ready;

    private ScreenPicture(Consumer<Bitmap> ready) {
        this.ready = ready;
    }

    /** Not told at all when Android gives none: twice in one second, or not to this service yet. */
    static void take(AccessibilityService service, Consumer<Bitmap> ready) {
        try {
            service.takeScreenshot(Display.DEFAULT_DISPLAY, service.getMainExecutor(), new ScreenPicture(ready));
        } catch (RuntimeException refused) {
            android.util.Log.i("SDU", "No picture of the screen: " + refused);
        }
    }

    @Override
    public void onSuccess(AccessibilityService.ScreenshotResult result) {
        try (HardwareBuffer buffer = result.getHardwareBuffer()) {
            Bitmap picture = Bitmap.wrapHardwareBuffer(buffer, result.getColorSpace());
            if (picture != null) {
                ready.accept(picture);
            }
        }
    }

    @Override
    public void onFailure(int why) {
        android.util.Log.i("SDU", "No picture of the screen: " + why);
    }
}
