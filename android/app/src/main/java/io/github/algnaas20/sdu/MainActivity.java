package io.github.algnaas20.sdu;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.drawable.Drawable;
import android.content.pm.ApplicationInfo;
import android.os.Bundle;
import android.util.Log;
import android.webkit.ConsoleMessage;
import android.webkit.WebChromeClient;
import android.provider.Settings;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * SDU on Android TV: the same launcher bundle as the Samsung build, from this app's assets, in the system WebView.
 * The page talks to the TV through {@link Bridge} ("SduAndroid"); app icons come from {@link #ICON_ORIGIN}.
 */
public final class MainActivity extends Activity {
    private static final String START_URL = "file:///android_asset/launcher/index.html";
    /** Must match ANDROID_ICON_ORIGIN in launcher/src/platform/android/installAndroidPlatform.ts. */
    private static final String ICON_ORIGIN = "https://sdu-android.invalid/icon/";
    private static final int ICON_MAX = 640;

    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().getDecorView().setBackgroundColor(Color.BLACK);
        createWebView();
    }

    @SuppressWarnings("deprecation")
    private void createWebView() {
        // Test builds can be inspected from the PC (chrome://inspect); release builds cannot.
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        web.setFocusable(true);
        web.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        // The bundle reads its own files with XHR, as on the Samsung widget.
        settings.setAllowFileAccess(true);
        settings.setAllowFileAccessFromFileURLs(true);
        settings.setAllowUniversalAccessFromFileURLs(true);
        // The page is laid out for 1920 CSS pixels (meta viewport) and scaled to the screen.
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setTextZoom(100);
        settings.setSupportZoom(false);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.addJavascriptInterface(new Bridge(), "SduAndroid");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage message) {
                if (message.messageLevel() == ConsoleMessage.MessageLevel.ERROR
                        || message.messageLevel() == ConsoleMessage.MessageLevel.WARNING) {
                    Log.w("SDU", message.message() + " (" + message.sourceId() + ":" + message.lineNumber() + ")");
                }
                return true;
            }
        });
        setContentView(web);
        web.loadUrl(START_URL);
        web.requestFocus(View.FOCUS_DOWN);
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        // Back never leaves SDU: the page receives it as Escape, its own "back" key.
        if (event.getKeyCode() == KeyEvent.KEYCODE_BACK && web != null) {
            web.dispatchKeyEvent(new KeyEvent(event.getDownTime(), event.getEventTime(), event.getAction(),
                    KeyEvent.KEYCODE_ESCAPE, event.getRepeatCount(), event.getMetaState()));
            return true;
        }
        return super.dispatchKeyEvent(event);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) {
            web.onResume();
        }
    }

    @Override
    protected void onPause() {
        // The page sees document.hidden, like Home on the Samsung TV when an app is in front.
        if (web != null) {
            web.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    private final class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            // Only the bundled launcher runs in this window.
            return true;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            String url = request.getUrl().toString();
            if (!url.startsWith(ICON_ORIGIN)) {
                return null;
            }
            byte[] png = iconPng(android.net.Uri.decode(url.substring(ICON_ORIGIN.length())));
            if (png == null) {
                return new WebResourceResponse("image/png", null, 404, "Not Found", null, null);
            }
            Map<String, String> headers = new LinkedHashMap<>();
            headers.put("Access-Control-Allow-Origin", "*");
            headers.put("Cache-Control", "max-age=86400");
            return new WebResourceResponse("image/png", null, 200, "OK", headers, new ByteArrayInputStream(png));
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            // The renderer died (memory): start the page again instead of closing the app.
            ViewGroup parent = (ViewGroup) view.getParent();
            if (parent != null) {
                parent.removeView(view);
            }
            view.destroy();
            web = null;
            createWebView();
            return true;
        }
    }

    /** The TV banner (16:9) when the app has one, otherwise its icon, as PNG. */
    private byte[] iconPng(String packageName) {
        try {
            PackageManager pm = getPackageManager();
            Drawable drawable = pm.getApplicationBanner(packageName);
            if (drawable == null) {
                drawable = pm.getApplicationIcon(packageName);
            }
            int width = Math.max(1, Math.min(ICON_MAX, drawable.getIntrinsicWidth() > 0 ? drawable.getIntrinsicWidth() : 320));
            int height = Math.max(1, Math.min(ICON_MAX, drawable.getIntrinsicHeight() > 0 ? drawable.getIntrinsicHeight() : 180));
            Bitmap bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(bitmap);
            drawable.setBounds(0, 0, width, height);
            drawable.draw(canvas);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            bitmap.compress(Bitmap.CompressFormat.PNG, 100, out);
            bitmap.recycle();
            return out.toByteArray();
        } catch (PackageManager.NameNotFoundException | RuntimeException error) {
            return null;
        }
    }

    /** What the page calls as window.SduAndroid (launcher/src/platform/android/installAndroidPlatform.ts). */
    private final class Bridge {
        @JavascriptInterface
        public String apps() {
            PackageManager pm = getPackageManager();
            Map<String, String> found = new LinkedHashMap<>();
            for (String category : new String[] {Intent.CATEGORY_LEANBACK_LAUNCHER, Intent.CATEGORY_LAUNCHER}) {
                Intent query = new Intent(Intent.ACTION_MAIN).addCategory(category);
                List<ResolveInfo> rows = pm.queryIntentActivities(query, 0);
                for (ResolveInfo row : rows) {
                    String id = row.activityInfo.packageName;
                    if (!id.equals(getPackageName()) && !found.containsKey(id)) {
                        found.put(id, String.valueOf(row.activityInfo.applicationInfo.loadLabel(pm)));
                    }
                }
            }
            JSONArray list = new JSONArray();
            try {
                for (Map.Entry<String, String> app : found.entrySet()) {
                    list.put(new JSONObject().put("id", app.getKey()).put("name", app.getValue()));
                }
            } catch (JSONException error) {
                return "[]";
            }
            return list.toString();
        }

        @JavascriptInterface
        public boolean launch(String id) {
            PackageManager pm = getPackageManager();
            Intent intent = pm.getLeanbackLaunchIntentForPackage(id);
            if (intent == null) {
                intent = pm.getLaunchIntentForPackage(id);
            }
            if (intent == null) {
                return false;
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                startActivity(intent);
                return true;
            } catch (RuntimeException error) {
                return false;
            }
        }

        @JavascriptInterface
        public void openSettings() {
            try {
                startActivity(new Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } catch (RuntimeException ignored) {
                // No settings screen on this TV.
            }
        }
    }
}
