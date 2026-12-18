package io.github.algnaas20.sdu;

import android.Manifest;
import android.app.Activity;
import android.app.ActivityManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.drawable.Drawable;
import android.content.pm.ApplicationInfo;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.webkit.ConsoleMessage;
import android.webkit.WebChromeClient;
import android.media.tv.TvContract;
import android.media.tv.TvInputInfo;
import android.media.tv.TvInputManager;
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
import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStreamReader;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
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
    /** The maker's own home app, opened by the maker's button at the top of SDU (TCL Home on TCL). */
    private static final String[] MAKER_HOMES = {"com.tcl.dashboard"};
    private static final Pattern CPU_TOTAL = Pattern.compile("(\\d+)(?:[.,]\\d+)?% TOTAL");
    private static final Pattern LRU_PROCESS = Pattern.compile("\\s\\d+:([A-Za-z0-9_.]+)[:/]");

    /** System status is read off the page's thread; the page gets the last reading at once. */
    private final ExecutorService healthReader = Executors.newSingleThreadExecutor();
    private final AtomicBoolean healthBusy = new AtomicBoolean();
    private volatile String lastHealth = "{}";

    /** Casting receivers, off by default (lightening); SDU turns them on through the TV's own ADB service. */
    private static final String[] PHONE_CAST = {"com.google.android.apps.mediashell", "com.tcl.miracast"};
    private static final String[] IPHONE_CAST = {"com.realtek.airplay2"};
    private final ExecutorService adbWorker = Executors.newSingleThreadExecutor();
    private LocalAdb adb;
    private volatile String castBusy = "";
    private volatile String castError = "";

    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().getDecorView().setBackgroundColor(Color.BLACK);
        adb = new LocalAdb(this);
        forgetFinishedUpdate();
        setUpAfterUpdate();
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
        // The remote's settings key (TCL sends 83) reaches the Home app, which opens the TV settings panel
        // (picture, sound, network), as the previous launcher did.
        if (event.getKeyCode() == KeyEvent.KEYCODE_NOTIFICATION || event.getKeyCode() == KeyEvent.KEYCODE_SETTINGS) {
            if (event.getAction() == KeyEvent.ACTION_UP) {
                openSettings();
            }
            return true;
        }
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
        healthReader.shutdownNow();
        adbWorker.shutdownNow();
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

    private boolean open(String packageName) {
        PackageManager pm = getPackageManager();
        Intent intent = pm.getLeanbackLaunchIntentForPackage(packageName);
        if (intent == null) {
            intent = pm.getLaunchIntentForPackage(packageName);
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

    private void openSettings() {
        try {
            startActivity(new Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (RuntimeException ignored) {
            // No settings screen on this TV.
        }
    }

    /** Output of a dumpsys command; empty when SDU has no DUMP permission (granted once over adb, see ANDROID.md). */
    private String dumpsys(String... args) {
        if (checkSelfPermission(Manifest.permission.DUMP) != PackageManager.PERMISSION_GRANTED) {
            return "";
        }
        String[] command = new String[args.length + 1];
        command[0] = "dumpsys";
        System.arraycopy(args, 0, command, 1, args.length);
        StringBuilder out = new StringBuilder();
        Process process = null;
        try {
            process = new ProcessBuilder(command).redirectErrorStream(true).start();
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(process.getInputStream()))) {
                String line;
                while ((line = reader.readLine()) != null && out.length() < 200_000) {
                    out.append(line).append('\n');
                }
            }
        } catch (Exception error) {
            return "";
        } finally {
            if (process != null) {
                process.destroy();
            }
        }
        return out.toString();
    }

    private Set<String> launchablePackages() {
        PackageManager pm = getPackageManager();
        Set<String> found = new HashSet<>();
        for (String category : new String[] {Intent.CATEGORY_LEANBACK_LAUNCHER, Intent.CATEGORY_LAUNCHER}) {
            for (ResolveInfo row : pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(category), 0)) {
                found.add(row.activityInfo.packageName);
            }
        }
        found.remove(getPackageName());
        return found;
    }

    /** Sorts hardware inputs by the number at the end of their id (TCL: .../HW15 is HDMI 1). */
    private static int portNumber(String id) {
        Matcher digits = Pattern.compile("(\\d+)$").matcher(id);
        return digits.find() ? Integer.parseInt(digits.group(1)) : Integer.MAX_VALUE;
    }

    private long[] lastCpu;

    /** Processor use since the last reading, from /proc/stat, or dumpsys cpuinfo where the TV allows it. */
    private Integer processorUse() {
        try (BufferedReader reader = new BufferedReader(new java.io.FileReader("/proc/stat"))) {
            String[] parts = reader.readLine().trim().split("\\s+");
            long total = 0;
            for (int i = 1; i < parts.length; i++) {
                total += Long.parseLong(parts[i]);
            }
            long idle = Long.parseLong(parts[4]) + (parts.length > 5 ? Long.parseLong(parts[5]) : 0);
            long[] before = lastCpu;
            lastCpu = new long[] {total, idle};
            if (before != null && total > before[0]) {
                return (int) Math.round(100.0 * (1 - (double) (idle - before[1]) / (total - before[0])));
            }
        } catch (Exception ignored) {
            // Not readable for apps on this TV.
        }
        Matcher cpu = CPU_TOTAL.matcher(dumpsys("cpuinfo"));
        return cpu.find() ? Integer.valueOf(Integer.parseInt(cpu.group(1))) : null;
    }

    private void readHealth() {
        try {
            ActivityManager.MemoryInfo memory = new ActivityManager.MemoryInfo();
            ((ActivityManager) getSystemService(ACTIVITY_SERVICE)).getMemoryInfo(memory);
            JSONObject health = new JSONObject()
                    .put("availableMb", memory.availMem / (1024 * 1024))
                    .put("totalMb", memory.totalMem / (1024 * 1024));
            Integer cpu = processorUse();
            if (cpu != null) {
                health.put("cpu", cpu);
            }
            String lru = dumpsys("activity", "lru");
            if (lru.contains("ACTIVITY MANAGER LRU")) {
                // Apps with a process that are not on screen: the ones Android keeps in the background.
                Set<String> launchable = launchablePackages();
                Set<String> background = new java.util.LinkedHashSet<>();
                for (String line : lru.split("\n")) {
                    Matcher process = LRU_PROCESS.matcher(line);
                    if (process.find() && !line.contains(" TOP ") && launchable.contains(process.group(1))) {
                        background.add(process.group(1));
                    }
                }
                health.put("background", new JSONArray(background));
            }
            lastHealth = health.toString();
        } catch (JSONException | RuntimeException ignored) {
            // Keep the last reading.
        } finally {
            healthBusy.set(false);
        }
    }

    /**
     * After an install or update, once the owner has allowed SDU's key: the grants the system status needs, and SDU
     * as the Home app again (an update clears that choice).
     */
    private void setUpAfterUpdate() {
        if (!adb.allowed()) {
            return;
        }
        android.content.SharedPreferences prefs = getSharedPreferences("sdu-setup", MODE_PRIVATE);
        long version;
        try {
            version = getPackageManager().getPackageInfo(getPackageName(), 0).getLongVersionCode();
        } catch (PackageManager.NameNotFoundException error) {
            return;
        }
        if (prefs.getLong("version", -1) == version) {
            return;
        }
        String me = getPackageName();
        adbWorker.execute(() -> {
            try {
                adb.run("pm grant " + me + " android.permission.DUMP; appops set " + me
                        + " GET_USAGE_STATS allow; cmd package set-home-activity " + me + "/.MainActivity", 20000);
                prefs.edit().putLong("version", version).apply();
            } catch (Exception ignored) {
                // Next start tries again.
            }
        });
    }

    private File updateFile() {
        File folder = getExternalCacheDir() != null ? getExternalCacheDir() : getCacheDir();
        return new File(folder, "sdu-update.apk");
    }

    private void saveUpdate(String state, String stage, String version) {
        try {
            getSharedPreferences("sdu-update", MODE_PRIVATE).edit()
                    .putString("status", new JSONObject().put("state", state).put("stage", stage)
                            .put("version", version).toString())
                    .apply();
        } catch (JSONException ignored) {
            // Status stays as it was.
        }
    }

    /** After an update this app runs the new version: the download and its status are no longer needed. */
    private void forgetFinishedUpdate() {
        android.content.SharedPreferences prefs = getSharedPreferences("sdu-update", MODE_PRIVATE);
        try {
            JSONObject status = new JSONObject(prefs.getString("status", "{}"));
            String running = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            if (running != null && running.equals(status.optString("version"))) {
                prefs.edit().remove("status").apply();
                updateFile().delete();
            } else if ("installing".equals(status.optString("state"))) {
                // The install did not take (SDU restarted on the old version).
                saveUpdate("failed", "install", status.optString("version"));
            }
        } catch (JSONException | PackageManager.NameNotFoundException ignored) {
            prefs.edit().remove("status").apply();
        }
    }

    private void downloadUpdate(String address, String sha256, String version) {
        saveUpdate("downloading", "download", version);
        java.net.HttpURLConnection connection = null;
        try {
            java.net.URL url = new java.net.URL(address);
            if (!"https".equals(url.getProtocol())) {
                throw new java.io.IOException("not https");
            }
            connection = (java.net.HttpURLConnection) url.openConnection();
            connection.setConnectTimeout(15000);
            connection.setReadTimeout(30000);
            connection.setInstanceFollowRedirects(true);
            if (connection.getResponseCode() != 200) {
                throw new java.io.IOException("HTTP " + connection.getResponseCode());
            }
            java.security.MessageDigest digest = java.security.MessageDigest.getInstance("SHA-256");
            File target = updateFile();
            try (java.io.InputStream in = connection.getInputStream();
                    java.io.OutputStream out = new java.io.FileOutputStream(target)) {
                byte[] buffer = new byte[64 * 1024];
                int read;
                while ((read = in.read(buffer)) > 0) {
                    digest.update(buffer, 0, read);
                    out.write(buffer, 0, read);
                }
            }
            StringBuilder hex = new StringBuilder();
            for (byte b : digest.digest()) {
                hex.append(String.format(java.util.Locale.ROOT, "%02x", b));
            }
            if (!sha256.isEmpty() && !sha256.equalsIgnoreCase(hex.toString())) {
                target.delete();
                saveUpdate("failed", "checksum", version);
                return;
            }
            saveUpdate("ready", "download", version);
        } catch (Exception error) {
            saveUpdate("failed", "download", version);
        } finally {
            if (connection != null) {
                connection.disconnect();
            }
        }
    }

    /** Installs the downloaded update with pm through the TV's ADB service; Android restarts SDU on success. */
    private void installUpdate(String version) {
        File apk = updateFile();
        if (!apk.isFile()) {
            saveUpdate("failed", "download", version);
            return;
        }
        saveUpdate("installing", "install", version);
        try {
            String out = adb.run("pm install -r '" + apk.getAbsolutePath() + "'", 120000);
            if (!out.contains("Success")) {
                saveUpdate("failed", "install", version);
            }
        } catch (Exception error) {
            saveUpdate("failed", adb.allowed() ? "install" : "allow", version);
        }
    }

    private String[] castPackages(String kind) {
        return "iphone".equals(kind) ? IPHONE_CAST : PHONE_CAST;
    }

    private boolean installed(String packageName) {
        try {
            getPackageManager().getApplicationInfo(packageName, PackageManager.MATCH_DISABLED_COMPONENTS);
            return true;
        } catch (PackageManager.NameNotFoundException error) {
            return false;
        }
    }

    private boolean enabled(String packageName) {
        try {
            int state = getPackageManager().getApplicationEnabledSetting(packageName);
            return state == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT
                    || state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED;
        } catch (IllegalArgumentException missing) {
            return false;
        }
    }

    /** JSON for one kind: installed (any of its packages) and on (all installed ones enabled). */
    private JSONObject castState(String kind) throws JSONException {
        boolean any = false;
        boolean on = true;
        for (String packageName : castPackages(kind)) {
            if (installed(packageName)) {
                any = true;
                on &= enabled(packageName);
            }
        }
        return new JSONObject().put("installed", any).put("on", any && on);
    }

    /** The screen where a phone finds the TV: TCL screen sharing, AirPlay's page, or the Cast settings. */
    private void openCastScreen(String kind) {
        String[] actions = "iphone".equals(kind)
                ? new String[] {"com.realtek.media.airplay2.LAUNCH_SETTINGS"}
                : new String[] {"com.tcl.miracast.app.DEAMONSINK", "com.google.android.settings.CAST_RECEIVER_SETTINGS"};
        for (String action : actions) {
            try {
                startActivity(new Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                return;
            } catch (RuntimeException next) {
                // Try the next screen.
            }
        }
        openSettings();
    }

    private void setCastingNow(String kind, boolean on, boolean open) {
        castBusy = kind;
        castError = "";
        adbWorker.execute(() -> {
            try {
                StringBuilder command = new StringBuilder();
                for (String packageName : castPackages(kind)) {
                    if (installed(packageName)) {
                        command.append(on ? "pm enable " : "pm disable-user --user 0 ").append(packageName).append("; ");
                    }
                }
                adb.run(command.toString(), 60000);
                if (on && open) {
                    runOnUiThread(() -> openCastScreen(kind));
                }
            } catch (Exception error) {
                castError = adb.allowed() ? "failed" : "notAllowed";
            } finally {
                castBusy = "";
            }
        });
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
        public String brand() {
            return Build.MANUFACTURER == null ? "" : Build.MANUFACTURER;
        }

        @JavascriptInterface
        public String health() {
            if (healthBusy.compareAndSet(false, true)) {
                try {
                    healthReader.execute(MainActivity.this::readHealth);
                } catch (RuntimeException error) {
                    healthBusy.set(false);
                }
            }
            return lastHealth;
        }

        /** HDMI inputs, port order: JSON [{ "id", "number", "name"?, "connected" }]. */
        @JavascriptInterface
        public String inputs() {
            TvInputManager tv = (TvInputManager) getSystemService(TV_INPUT_SERVICE);
            if (tv == null) {
                return "[]";
            }
            List<TvInputInfo> all = tv.getTvInputList();
            List<TvInputInfo> ports = new java.util.ArrayList<>();
            Map<String, String> devices = new LinkedHashMap<>();
            for (TvInputInfo info : all) {
                if (info.getType() != TvInputInfo.TYPE_HDMI) {
                    continue;
                }
                if (info.getParentId() == null) {
                    ports.add(info);
                } else {
                    // A device found over HDMI-CEC (e.g. a console) is a child input whose label names its port.
                    devices.put(info.getParentId(), String.valueOf(info.loadLabel(MainActivity.this)));
                }
            }
            ports.sort((a, b) -> Integer.compare(portNumber(a.getId()), portNumber(b.getId())));
            JSONArray list = new JSONArray();
            try {
                for (int i = 0; i < ports.size(); i++) {
                    TvInputInfo info = ports.get(i);
                    JSONObject row = new JSONObject()
                            .put("id", info.getId())
                            .put("number", i + 1)
                            // A device on standby (TCL reports most HDMI devices so) is still plugged in.
                            .put("connected", tv.getInputState(info.getId()) != TvInputManager.INPUT_STATE_DISCONNECTED);
                    CharSequence custom = info.loadCustomLabel(MainActivity.this);
                    String name = custom != null && custom.length() > 0 ? custom.toString() : devices.get(info.getId());
                    if (name != null && !name.isEmpty()) {
                        row.put("name", name);
                    }
                    list.put(row);
                }
            } catch (JSONException | RuntimeException error) {
                return "[]";
            }
            return list.toString();
        }

        /** Shows an input full screen in the TV's own player. */
        @JavascriptInterface
        public boolean openInput(String id) {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, TvContract.buildChannelUriForPassthroughInput(id))
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                return true;
            } catch (RuntimeException error) {
                return false;
            }
        }

        /** JSON { phone: { installed, on }, iphone: { installed, on }, busy: kind or "", error: "" | ... }. */
        @JavascriptInterface
        public String casting() {
            try {
                return new JSONObject()
                        .put("phone", castState("phone"))
                        .put("iphone", castState("iphone"))
                        .put("busy", castBusy)
                        .put("error", castError)
                        .toString();
            } catch (JSONException error) {
                return "{}";
            }
        }

        /** Turns phone or iPhone casting on or off; the first time the TV asks to allow SDU. Returns at once. */
        @JavascriptInterface
        public void setCasting(String kind, boolean on) {
            setCastingNow(kind, on, false);
        }

        /** Opens the screen a phone connects to, turning the receiver on first when it is off. */
        @JavascriptInterface
        public void openCasting(String kind) {
            try {
                if (castState(kind).getBoolean("on")) {
                    runOnUiThread(() -> openCastScreen(kind));
                    return;
                }
            } catch (JSONException ignored) {
                // Turn it on below.
            }
            setCastingNow(kind, true, true);
        }

        @JavascriptInterface
        public void updateFetch(String url, String sha256, String version) {
            adbWorker.execute(() -> downloadUpdate(url, sha256 == null ? "" : sha256, version));
        }

        @JavascriptInterface
        public void updateInstall(String version) {
            adbWorker.execute(() -> installUpdate(version));
        }

        @JavascriptInterface
        public String updateStatus() {
            return getSharedPreferences("sdu-update", MODE_PRIVATE).getString("status", "null");
        }

        @JavascriptInterface
        public boolean launch(String id) {
            return open(id);
        }

        @JavascriptInterface
        public void openStore() {
            if (!open("com.android.vending")) {
                openSettings();
            }
        }

        @JavascriptInterface
        public void openTvHome() {
            for (String home : MAKER_HOMES) {
                if (open(home)) {
                    return;
                }
            }
            openSettings();
        }
    }
}
