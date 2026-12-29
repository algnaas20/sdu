package io.github.algnaas20.sdu;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * SDU's Home is drawn by the TV's web engine (Android System WebView), which the store keeps new on any Android. A TV that
 * was never updated can still have one from the day it was made: then these words stand there instead of an empty screen.
 */
final class WebEngine {
    private static final String GOOGLES = "com.google.android.webview";

    private WebEngine() {}

    static boolean tooOld(Context context) {
        PackageInfo engine = WebView.getCurrentWebViewPackage();
        if (engine == null) {
            return true;
        }
        String version = String.valueOf(engine.versionName).split("\\D", 2)[0];
        // A number that cannot be read is nobody's reason to keep Home from him.
        return !version.isEmpty() && version.length() < 6
                && Integer.parseInt(version) < context.getResources().getInteger(R.integer.oldest_web_engine);
    }

    static View notice(Activity home) {
        boolean arabic = "ar".equals(home.getResources().getConfiguration().getLocales().get(0).getLanguage());
        PackageInfo engine = WebView.getCurrentWebViewPackage();
        String name = engine == null ? GOOGLES : engine.packageName;
        LinearLayout page = new LinearLayout(home);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setGravity(Gravity.CENTER);
        page.setBackgroundColor(0xFF1B100B);
        words(page, arabic ? "باقي خطوة وحدة" : "One step left", 30, 0xFFFFF1DC);
        words(page, arabic ? "حدّث «Android System WebView» من متجر Google Play، وارجع هنا وتفتح واجهة سمحان."
                : "Update “Android System WebView” from Google Play, then come back and Samhan opens.", 18, 0xFFE9CEB5);
        words(page, engine == null ? "" : engine.packageName + " " + engine.versionName, 12, 0x99E9CEB5);
        button(page, arabic ? "افتح المتجر" : "Open the store", new Intent(Intent.ACTION_VIEW,
                Uri.parse("market://details?id=" + name))).requestFocus();
        button(page, arabic ? "إعدادات الشاشة" : "TV settings", new Intent(Settings.ACTION_SETTINGS));
        return page;
    }

    private static int dp(View view, int size) {
        return Math.round(size * view.getResources().getDisplayMetrics().density);
    }

    private static void words(LinearLayout page, String text, int size, int colour) {
        TextView line = new TextView(page.getContext());
        line.setText(text);
        line.setTextSize(TypedValue.COMPLEX_UNIT_DIP, size);
        line.setTextColor(colour);
        line.setGravity(Gravity.CENTER);
        line.setPadding(dp(page, 60), dp(page, 6), dp(page, 60), dp(page, 6));
        page.addView(line);
    }

    private static GradientDrawable plate(View view, int fill) {
        GradientDrawable plate = new GradientDrawable();
        plate.setCornerRadius(dp(view, 14));
        plate.setColor(fill);
        return plate;
    }

    private static Button button(LinearLayout page, String text, Intent opens) {
        Button button = new Button(page.getContext());
        button.setText(text);
        button.setAllCaps(false);
        button.setTypeface(Typeface.DEFAULT_BOLD);
        button.setTextSize(TypedValue.COMPLEX_UNIT_DIP, 18);
        button.setOnFocusChangeListener((view, on) -> {
            button.setBackground(plate(page, on ? 0xFFFFD69E : 0xFF3A2418));
            button.setTextColor(on ? 0xFF2A170E : 0xFFFFF1DC);
        });
        button.setBackground(plate(page, 0xFF3A2418));
        button.setTextColor(0xFFFFF1DC);
        button.setOnClickListener(view -> {
            try {
                view.getContext().startActivity(opens.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } catch (RuntimeException missing) {
                button.setText(text + " ✕");
            }
        });
        LinearLayout.LayoutParams place = new LinearLayout.LayoutParams(dp(page, 320), dp(page, 54));
        place.topMargin = dp(page, 14);
        page.addView(button, place);
        return button;
    }
}
