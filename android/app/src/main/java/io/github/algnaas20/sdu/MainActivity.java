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
    private static final int ICON_MAX = 480;
    private static final int ICON_SIDE = 288;
    /** The maker's own home app, opened by the maker's button at the top of SDU (TCL Home on TCL). */
    private static final String[] MAKER_HOMES = {"com.tcl.dashboard"};
    // SDU's repository; a fork changes this and SDU_REPOSITORY in launcher/src/shared/sduVersion.ts.
    private static final String REPOSITORY = "algnaas20/sdu";
    private static final java.util.regex.Pattern VERSION = java.util.regex.Pattern.compile("\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}");
    private static final java.util.regex.Pattern SHA256 = java.util.regex.Pattern.compile("[0-9a-fA-F]{64}");
    private static final Pattern CPU_TOTAL = Pattern.compile("(\\d+)(?:[.,]\\d+)?% TOTAL");
    private static final Pattern LRU_PROCESS = Pattern.compile("\\s\\d+:([A-Za-z0-9_.]+)[:/]");

    /** System status is read off the page's thread; the page gets the last reading at once. */
    private final ExecutorService healthReader = Executors.newSingleThreadExecutor();
    private final AtomicBoolean healthBusy = new AtomicBoolean();
    private volatile String lastHealth = "{}";

    /** Casting receivers, off by default (lightening); SDU turns them on through the TV's own ADB service. */
    private static final String[] PHONE_CAST = {"com.google.android.apps.mediashell", "com.tcl.miracast"};
    private static final String[] IPHONE_CAST = {"com.realtek.airplay2", "com.mediatek.AirplayAPK", "com.tcl.airplay2"};
    private final ExecutorService adbWorker = Executors.newSingleThreadExecutor();
    private LocalAdb adb;
    private Screensaver screensaver;
    private volatile String castBusy = "";
    private volatile String castError = "";
    private volatile boolean allowRefused;

    /** The apps as the page reads them; read anew only after one was installed or removed. */
    private volatile String appList;
    private volatile int appChanges;
    private final android.content.BroadcastReceiver packageChanges = new android.content.BroadcastReceiver() {
        @Override
        public void onReceive(android.content.Context context, Intent intent) {
            appChanges++;
            appList = null;
        }
    };

    /** The TV was switched on so long ago at most, or Home is only what he came back to. */
    private static final long JUST_ON_MS = 15000;
    private boolean wentOff;
    /** When the screen came on again; 0 once Home knows. */
    private long onAt;
    private final android.content.BroadcastReceiver screen = new android.content.BroadcastReceiver() {
        @Override
        public void onReceive(android.content.Context context, Intent intent) {
            if (Intent.ACTION_SCREEN_OFF.equals(intent.getAction())) {
                wentOff = true;
                radio.stop();
                if (web != null) {
                    web.evaluateJavascript("window.dispatchEvent(new Event('samhan:tv-dark'))", null);
                }
                if (web != null && wasOnScreen()) {
                    // The ground of the greeting is laid now: he would see Home for a moment when the screen comes on.
                    cover();
                    web.evaluateJavascript("window.dispatchEvent(new Event('samhan:tv-off'))", null);
                }
            } else if (wentOff) {
                wentOff = false;
                onAt = android.os.SystemClock.elapsedRealtime();
                welcome();
            }
        }
    };

    /** The TV was switched on and Home is what it shows: the page greets (mountWelcome.tsx). */
    private void welcome() {
        if (onAt == 0 || !resumed || web == null) {
            return;
        }
        boolean now = android.os.SystemClock.elapsedRealtime() - onAt < JUST_ON_MS;
        onAt = 0;
        root.postDelayed(uncover, COVERED_MS);
        WebView page = web;
        page.evaluateJavascript(now ? "window.dispatchEvent(new Event('samhan:tv-on'))" : "0",
                done -> page.postVisualStateCallback(1, new WebView.VisualStateCallback() {
                    @Override
                    public void onComplete(long request) {
                        // Ready to be drawn with the next frame, so one more.
                        root.postOnAnimation(() -> root.postOnAnimation(uncover));
                    }
                }));
    }

    /** A page that does not answer may not keep Home from him. */
    private static final long COVERED_MS = 4000;
    private WelcomeGround ground;
    private final Runnable uncover = this::uncover;

    private void uncover() {
        if (ground != null) {
            root.removeView(ground);
            ground = null;
        }
    }

    private void cover() {
        root.removeCallbacks(uncover);
        if (ground == null) {
            ground = new WelcomeGround(this);
            root.addView(ground);
        }
    }

    /** The Home key, where KeyService answers it. */
    static final String HOME_KEY = "home-key";
    /** The camera a notice was answered for (CamNotice). */
    static final String CAMERA = "camera";

    private android.widget.FrameLayout root;
    private CamPage cameras;
    private Radio radio;
    private Share share;

    private WebView web;
    private boolean resumed;
    private static volatile MainActivity current;
    private static volatile long leftAt;
    /** The TV's screen saver covers Home first and starts right after. */
    private static final long JUST_LEFT_MS = 3000;

    /** True when Home is what the idle screen lies over. */
    static boolean wasOnScreen() {
        MainActivity home = current;
        return home != null && (home.resumed || android.os.SystemClock.elapsedRealtime() - leftAt < JUST_LEFT_MS);
    }

    /** Home as it is on the screen now, the cameras in it; null when it is not in front (SettingsSkin). */
    static void picture(java.util.function.Consumer<android.graphics.Bitmap> ready) {
        MainActivity home = current;
        if (home == null || !home.resumed || home.web == null || home.root.getWidth() == 0) {
            ready.accept(null);
            return;
        }
        android.graphics.Bitmap page = android.graphics.Bitmap.createBitmap(home.root.getWidth(), home.root.getHeight(),
                android.graphics.Bitmap.Config.ARGB_8888);
        try {
            android.view.PixelCopy.request(home.getWindow(), page, result -> {
                if (result == android.view.PixelCopy.SUCCESS) {
                    home.cameras.copy(page, () -> ready.accept(page));
                } else {
                    ready.accept(null);
                }
            }, new android.os.Handler(android.os.Looper.getMainLooper()));
        } catch (IllegalArgumentException gone) {
            ready.accept(null);
        }
    }

    /** The idle screen wants newer words: Home's page, when it is still there, looks and answers with idle(). */
    static void askForIdleFeed() {
        MainActivity home = current;
        if (home != null && home.web != null) {
            home.web.evaluateJavascript("window.dispatchEvent(new Event('sdu-idle-feed'))", null);
        }
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (current != null && current != this && !current.isFinishing()) {
            // Android keeps a Home and an app opened by its name apart; two pages of SDU are one too many for a TV.
            current.finishAndRemoveTask();
        }
        current = this;
        getWindow().getDecorView().setBackgroundColor(Color.BLACK);
        root = new android.widget.FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        setContentView(root);
        cameras = new CamPage(this, root);
        radio = new Radio(this, word -> {
            if (web != null) {
                web.evaluateJavascript("window.dispatchEvent(new CustomEvent('sdu-radio',{detail:'" + word + "'}))", null);
            }
        });
        adb = new LocalAdb(this);
        screensaver = new Screensaver(this, adb);
        android.content.IntentFilter packages = new android.content.IntentFilter(Intent.ACTION_PACKAGE_ADDED);
        packages.addAction(Intent.ACTION_PACKAGE_REMOVED);
        packages.addAction(Intent.ACTION_PACKAGE_CHANGED);
        packages.addDataScheme("package");
        registerReceiver(packageChanges, packages);
        android.content.IntentFilter power = new android.content.IntentFilter(Intent.ACTION_SCREEN_ON);
        power.addAction(Intent.ACTION_SCREEN_OFF);
        registerReceiver(screen, power);
        forgetFinishedUpdate();
        setUpAfterUpdate();
        createWebView();
        openCamera(getIntent());
    }

    private void openCamera(Intent intent) {
        int channel = intent == null ? 0 : intent.getIntExtra(CAMERA, 0);
        if (channel > 0) {
            intent.removeExtra(CAMERA);
            cameras.open(channel);
        }
    }

    @SuppressWarnings("deprecation")
    private void createWebView() {
        // Test builds can be inspected from the PC (chrome://inspect); release builds cannot.
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }
        if (WebEngine.tooOld(this)) {
            // An empty window would be all he sees of his Home. He comes back from the store, and it is asked again.
            root.removeAllViews();
            root.addView(WebEngine.notice(this));
            return;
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
        root.removeAllViews();
        root.addView(web);
        cameras.page(web);
        web.loadUrl(START_URL);
        web.requestFocus(View.FOCUS_DOWN);
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        CamPlayer.moves();
        // Where KeyService does not hear it (SDU not allowed yet, or the menu turned off), the remote's settings key
        // reaches the Home app, which opens the TV's own settings.
        if (KeyService.isSettingsKey(RemoteKeys.code(event))) {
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

    /** The Home key while SDU is already in front (the idle card, a sheet, Settings): the page never sees that key. */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        openCamera(intent);
        if (web != null && (intent.hasCategory(Intent.CATEGORY_HOME) || intent.getBooleanExtra(HOME_KEY, false))) {
            web.evaluateJavascript("window.dispatchEvent(new Event('sdu-home'))", null);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        resumed = true;
        RemoteKeys.read(this);
        if (web == null) {
            createWebView();
        }
        if (web != null) {
            web.onResume();
        }
        if (wentOff) {
            // Android tells a busy TV more than a second late that its screen came on.
            wentOff = false;
            onAt = android.os.SystemClock.elapsedRealtime();
        }
        welcome();
        cameras.resumed();
        adbWorker.execute(() -> {
            adb.renew();
            applyWantedIdle();
            applyKeys();
        });
    }

    @Override
    protected void onPause() {
        resumed = false;
        leftAt = android.os.SystemClock.elapsedRealtime();
        // The page sees document.hidden, like Home on the Samsung TV when an app is in front.
        cameras.left();
        if (web != null) {
            web.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        cameras.close();
        radio.stop();
        healthReader.shutdownNow();
        adbWorker.shutdownNow();
        unregisterReceiver(packageChanges);
        unregisterReceiver(screen);
        if (current == this) {
            current = null;
        }
        if (web != null) {
            dropWebView(web);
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
            // The renderer died (memory): start the page again instead of closing the app. Behind another app it waits
            // for Home: that app needs the memory now.
            dropWebView(view);
            if (resumed) {
                createWebView();
                if (web != null) {
                    web.onResume();
                }
            }
            return true;
        }
    }

    /** Out of the window first: a page destroyed while the window draws it can end the app. */
    private void dropWebView(WebView view) {
        radio.stop();
        ViewGroup parent = (ViewGroup) view.getParent();
        if (parent != null) {
            parent.removeView(view);
        }
        view.destroy();
        web = null;
        cameras.page(null);
    }

    /** The icon at the finest density the app ships: the usual call returns a launcher-size one, soft on a TV tile. */
    private byte[] squareIconPng(PackageManager pm, String packageName) throws PackageManager.NameNotFoundException {
        android.content.pm.ApplicationInfo info = pm.getApplicationInfo(packageName, 0);
        Drawable drawable = null;
        if (info.icon != 0) {
            try {
                drawable = pm.getResourcesForApplication(info)
                        .getDrawableForDensity(info.icon, android.util.DisplayMetrics.DENSITY_XXXHIGH, null);
            } catch (RuntimeException ignored) {
                // Fall through to the system's own copy.
            }
        }
        if (drawable == null) {
            drawable = pm.getApplicationIcon(packageName);
        }
        Bitmap bitmap = Bitmap.createBitmap(ICON_SIDE, ICON_SIDE, Bitmap.Config.ARGB_8888);
        drawable.setBounds(0, 0, ICON_SIDE, ICON_SIDE);
        drawable.draw(new Canvas(bitmap));
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        bitmap.compress(Bitmap.CompressFormat.PNG, 100, out);
        bitmap.recycle();
        return out.toByteArray();
    }

    /** The TV banner (16:9) when the app has one, otherwise its icon, as PNG. */
    private byte[] iconPng(String packageName) {
        try {
            PackageManager pm = getPackageManager();
            Drawable drawable = pm.getApplicationBanner(packageName);
            if (drawable == null) {
                return squareIconPng(pm, packageName);
            }
            int fullWidth = drawable.getIntrinsicWidth() > 0 ? drawable.getIntrinsicWidth() : 320;
            int fullHeight = drawable.getIntrinsicHeight() > 0 ? drawable.getIntrinsicHeight() : 180;
            // Both sides by the same measure, or a 1280x720 banner is squeezed into a square.
            float scale = Math.min(1f, (float) ICON_MAX / Math.max(fullWidth, fullHeight));
            int width = Math.max(1, Math.round(fullWidth * scale));
            int height = Math.max(1, Math.round(fullHeight * scale));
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

    /** The Home any other maker's TV came with: Google's on most of them. */
    private boolean openOtherHome() {
        Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
        for (ResolveInfo found : getPackageManager().queryIntentActivities(home, PackageManager.MATCH_ALL)) {
            // The last one is the settings app's, for a TV without any Home.
            if (!getPackageName().equals(found.activityInfo.packageName) && found.priority > -1000
                    && !found.activityInfo.name.endsWith("FallbackHome")) {
                try {
                    startActivity(home.setClassName(found.activityInfo.packageName, found.activityInfo.name)
                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                    return true;
                } catch (RuntimeException refused) {
                    // The next one.
                }
            }
        }
        return false;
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
            android.content.pm.PackageInfo mine = getPackageManager().getPackageInfo(getPackageName(), 0);
            version = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? mine.getLongVersionCode() : mine.versionCode;
        } catch (PackageManager.NameNotFoundException error) {
            return;
        }
        String me = getPackageName();
        String home = currentHome();
        if (me.equals(home)) {
            prefs.edit().putBoolean("home", true).apply();
        } else if (home != null && !"android".equals(home)) {
            // The owner chose another Home app: an update must not take it back.
            prefs.edit().putBoolean("home", false).apply();
        }
        // An install clears the Home choice; set it again only when SDU was the Home app before it.
        boolean restoreHome = prefs.getBoolean("home", false) && !me.equals(home);
        if (prefs.getLong("version", -1) == version && !restoreHome) {
            // A wish from the time SDU was not allowed, or one the TV never answered.
            adbWorker.execute(this::applyWantedIdle);
            return;
        }
        adbWorker.execute(() -> {
            try {
                adb.run(ownRights(me) + (restoreHome ? "; cmd package set-home-activity " + me + "/.MainActivity" : ""), 20000);
                prefs.edit().putLong("version", version).apply();
            } catch (Exception ignored) {
                // Next start tries again.
            }
            applyWantedIdle();
            applyKeys();
        });
    }

    /** The remote's keys as he chose them; also again after the service that hears them ended by itself. */
    private void applyKeys() {
        try {
            KeyAccess.apply(this, adb);
        } catch (Exception error) {
            Log.w("SDU", "Keys: " + error);
        }
    }

    private void applyWantedIdle() {
        try {
            screensaver.applyWanted();
        } catch (Exception error) {
            Log.w("SDU", "Screen saver: " + error);
        }
    }

    /** Package of the default Home app; "android" while the system asks which one to use. */
    private String currentHome() {
        android.content.pm.ResolveInfo info = getPackageManager().resolveActivity(
                new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), PackageManager.MATCH_DEFAULT_ONLY);
        return info == null || info.activityInfo == null ? null : info.activityInfo.packageName;
    }

    private static String sha256Of(File file) throws java.io.IOException, java.security.NoSuchAlgorithmException {
        java.security.MessageDigest digest = java.security.MessageDigest.getInstance("SHA-256");
        try (java.io.InputStream in = new java.io.FileInputStream(file)) {
            byte[] buffer = new byte[64 * 1024];
            int read;
            while ((read = in.read(buffer)) > 0) {
                digest.update(buffer, 0, read);
            }
        }
        StringBuilder hex = new StringBuilder();
        for (byte b : digest.digest()) {
            hex.append(String.format(java.util.Locale.ROOT, "%02x", b));
        }
        return hex.toString();
    }

    private static java.net.HttpURLConnection openHttps(String address) throws java.io.IOException {
        java.net.HttpURLConnection connection = (java.net.HttpURLConnection) new java.net.URL(address).openConnection();
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(30000);
        connection.setInstanceFollowRedirects(true);
        if (connection.getResponseCode() != 200) {
            connection.disconnect();
            throw new java.io.IOException("HTTP " + connection.getResponseCode());
        }
        return connection;
    }

    /** sha256 from the release's sdu-android-X.Y.Z.apk.sha256 file, when GitHub gave no digest. */
    private static String readChecksumFile(String address) throws java.io.IOException {
        java.net.HttpURLConnection connection = openHttps(address);
        try (java.io.InputStream in = connection.getInputStream()) {
            byte[] head = new byte[200];
            int length = in.read(head);
            java.util.regex.Matcher match = SHA256.matcher(new String(head, 0, Math.max(length, 0), "US-ASCII"));
            return match.find() ? match.group().toLowerCase(java.util.Locale.ROOT) : "";
        } finally {
            connection.disconnect();
        }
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
            } else if ("downloading".equals(status.optString("state"))) {
                // SDU was closed while downloading; the next check starts again.
                updateFile().delete();
                saveUpdate("failed", "download", status.optString("version"));
            }
        } catch (JSONException | PackageManager.NameNotFoundException ignored) {
            prefs.edit().remove("status").apply();
        }
    }

    /**
     * Downloads SDU's own release asset (the address is built here, never taken from the page) and keeps it only when
     * its sha256 matches GitHub's digest or the release's .sha256 file.
     */
    private void downloadUpdate(String version, String sha256) {
        if (!VERSION.matcher(version).matches()) {
            return;
        }
        saveUpdate("downloading", "download", version);
        String address = "https://github.com/" + REPOSITORY + "/releases/download/v" + version
                + "/sdu-android-" + version + ".apk";
        java.net.HttpURLConnection connection = null;
        File target = updateFile();
        try {
            String expected = SHA256.matcher(sha256).matches() ? sha256.toLowerCase(java.util.Locale.ROOT)
                    : readChecksumFile(address + ".sha256");
            if (expected.isEmpty()) {
                throw new java.io.IOException("no checksum");
            }
            connection = openHttps(address);
            try (java.io.InputStream in = connection.getInputStream();
                    java.io.OutputStream out = new java.io.FileOutputStream(target)) {
                byte[] buffer = new byte[64 * 1024];
                int read;
                while ((read = in.read(buffer)) > 0) {
                    out.write(buffer, 0, read);
                }
            }
            if (!expected.equals(sha256Of(target))) {
                target.delete();
                saveUpdate("failed", "checksum", version);
                return;
            }
            getSharedPreferences("sdu-update", MODE_PRIVATE).edit().putString("sha256", expected).apply();
            saveUpdate("ready", "download", version);
        } catch (Exception error) {
            target.delete();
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
        try {
            // Checked again right before installing: the file waited in shared storage since the download.
            String expected = getSharedPreferences("sdu-update", MODE_PRIVATE).getString("sha256", "");
            android.content.pm.PackageInfo archive = getPackageManager().getPackageArchiveInfo(apk.getAbsolutePath(), 0);
            if (expected.isEmpty() || !expected.equals(sha256Of(apk)) || archive == null
                    || !getPackageName().equals(archive.packageName)) {
                apk.delete();
                saveUpdate("failed", "checksum", version);
                return;
            }
        } catch (Exception error) {
            saveUpdate("failed", "checksum", version);
            return;
        }
        saveUpdate("installing", "install", version);
        try {
            // Through a pipe: Android does not let its installer open a file in an app's shared folder by name.
            // In a session of its own: the install ends SDU and with it this connection, and what follows must still
            // run, giving SDU the Home role back (an install can take it away) and opening it again.
            String home = getPackageName() + "/.MainActivity";
            String log = "/data/local/tmp/sdu-update.log";
            // Under the idle screen the TV is woken first: the install ends SDU and so its idle screen, and a TV whose
            // screen saver dies by itself goes to standby. One already switched off stays off.
            // Before Android 11 setsid knows no -w and waits by itself.
            String out = adb.run("W=-w; setsid -w true 2>/dev/null || W=; setsid $W sh -c \"dumpsys power | grep -q mWakefulness=Dreaming && input keyevent 224; "
                    + "cat '" + apk.getAbsolutePath() + "' | pm install -r -S " + apk.length()
                    + " >" + log + " 2>&1; if grep -q Success " + log + "; then "
                    + (getPackageName().equals(currentHome()) ? "cmd package set-home-activity " + home + "; " : "")
                    + "am start -n " + home + "; fi\" </dev/null >/dev/null 2>&1; cat " + log, 120000);
            Log.i("SDU", "Update " + version + ": " + out.trim());
            if (!out.contains("Success")) {
                saveUpdate("failed", "install", version);
            }
        } catch (Exception error) {
            saveUpdate("failed", error instanceof LocalAdb.NotAllowed ? "allow" : "install", version);
        }
    }

    private String[] castPackages(String kind) {
        return "iphone".equals(kind) ? IPHONE_CAST : PHONE_CAST;
    }

    /** JSON for one kind: installed (any of its packages) and on (all installed ones enabled). */
    private JSONObject castState(String kind) throws JSONException {
        boolean any = false;
        boolean on = true;
        for (String packageName : castPackages(kind)) {
            if (Parts.installed(this, packageName)) {
                any = true;
                on &= Parts.enabled(this, packageName);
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
                    if (Parts.installed(this, packageName)) {
                        command.append(on ? "pm enable " : "pm disable-user --user 0 ").append(packageName).append("; ");
                    }
                }
                adb.run(command.toString(), 60000);
                setUpAfterUpdate();
                if (on && open) {
                    runOnUiThread(() -> openCastScreen(kind));
                }
            } catch (Exception error) {
                castError = error instanceof LocalAdb.NotAllowed ? "notAllowed" : "failed";
            } finally {
                castBusy = "";
            }
        });
    }

    /**
     * A new TV, with the owner's yes: SDU gets its rights and becomes the Home app. Where the maker's Home puts itself before
     * every other, SDU answers the Home key itself (RemoteKeys).
     */
    private void becomeHome() throws Exception {
        String me = getPackageName();
        // Shows the TV's own question the first time.
        adb.run("true", 60000);
        getSharedPreferences("sdu-setup", MODE_PRIVATE).edit().putBoolean("home", true).commit();
        adb.run(ownRights(me) + "; cmd package set-home-activity " + me + "/.MainActivity", 20000);
        if (!me.equals(currentHome())) {
            adb.run("settings put global sdu_home 1", 15000);
        }
        applyWantedIdle();
        applyKeys();
    }

    /** The last two are TCL's own: without them it may keep the idle screen from starting. Other TVs refuse them. */
    private static String ownRights(String me) {
        return "pm grant " + me + " android.permission.DUMP; appops set " + me + " GET_USAGE_STATS allow; "
                + "appops set " + me + " AUTO_START allow; appops set " + me + " APP_AUTO_START allow; " + KeyAccess.grants(me);
    }

    private interface Work {
        void run() throws Exception;
    }

    /** Off the page's thread, and then told to it as the event "sdu-parts". */
    private void partsWork(int id, Work work) {
        adbWorker.execute(() -> {
            boolean ok = true;
            try {
                work.run();
            } catch (Exception error) {
                ok = false;
                allowRefused = error instanceof LocalAdb.NotAllowed;
                Log.w("SDU", "Parts: " + error);
            }
            String detail = "{id:" + id + ",ok:" + ok + "}";
            runOnUiThread(() -> {
                if (web != null) {
                    web.evaluateJavascript("window.dispatchEvent(new CustomEvent('sdu-parts',{detail:" + detail + "}))", null);
                }
            });
        });
    }

    /** What the page calls as window.SduAndroid (launcher/src/platform/android/installAndroidPlatform.ts). */
    private final class Bridge {
        @JavascriptInterface
        public String apps() {
            String known = appList;
            if (known != null) {
                return known;
            }
            int changes = appChanges;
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
            String fresh = list.toString();
            if (changes == appChanges) {
                appList = fresh;
            }
            return fresh;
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
            JSONArray list = new JSONArray();
            try {
                for (TvInputs.Input input : TvInputs.read(MainActivity.this)) {
                    if (input.number == 0) {
                        continue;
                    }
                    JSONObject row = new JSONObject().put("id", input.id).put("number", input.number)
                            .put("connected", input.connected);
                    list.put(input.name.isEmpty() ? row : row.put("name", input.name));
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
                startActivity(TvInputs.show(id));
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

        /** Which of these packages the TV has, and whether each is on (Parts). */
        @JavascriptInterface
        public String packages(String names) {
            try {
                return Parts.read(MainActivity.this, names);
            } catch (JSONException error) {
                return "{}";
            }
        }

        @JavascriptInterface
        public void setPackages(String change, int id) {
            partsWork(id, () -> {
                String command = Parts.command(MainActivity.this, change);
                if (!command.isEmpty()) {
                    adb.run(command, 60000);
                }
            });
        }

        @JavascriptInterface
        public void prepare(int id) {
            partsWork(id, MainActivity.this::becomeHome);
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

        /** What the idle screen says from now on (IdleFeed): drawn without this page, also after SDU was closed. */
        @JavascriptInterface
        public void idle(String feed) {
            getSharedPreferences(SaduDream.PREFS, MODE_PRIVATE).edit().putString(SaduDream.FEED, feed).apply();
        }

        /** True while the idle screen lies over Home itself: nobody is watching anything. */
        @JavascriptInterface
        public boolean resting() {
            return SaduDream.restsOverHome();
        }

        /** True once the owner has allowed SDU on the TV's ADB service. */
        @JavascriptInterface
        public boolean allowed() {
            return adb.allowed();
        }

        /** True when the last press of "allow" came to nothing: refused, no answer, or network debugging is off. */
        @JavascriptInterface
        public boolean refused() {
            return allowRefused;
        }

        /** Shows the TV's own question and, once allowed, sets up what needs it: idle over apps, status, updates. */
        @JavascriptInterface
        public void allow() {
            allowRefused = false;
            adbWorker.execute(() -> {
                try {
                    adb.run("true", 60000);
                    setUpAfterUpdate();
                } catch (Exception error) {
                    allowRefused = error instanceof LocalAdb.NotAllowed;
                    Log.w("SDU", "Allow: " + error);
                }
            });
        }

        /** The remote's keys as chosen in Settings: JSON { menu, volume, away (hours), clarity } (GlassChoice). */
        @JavascriptInterface
        public void keys(String choice) {
            if (GlassChoice.write(MainActivity.this, choice)) {
                adbWorker.execute(MainActivity.this::applyKeys);
            }
        }

        /** What is known of the owner's recorder: JSON { status, address?, model?, cameras, phone? }. */
        @JavascriptInterface
        public String cameras() {
            return cameras.state();
        }

        /** What the cameras saw, the newest first: JSON [{ channel, kind, from, to }]. */
        @JavascriptInterface
        public String cameraEvents() {
            String events = CamStore.read(MainActivity.this, CamStore.EVENTS);
            return events.isEmpty() ? "[]" : events;
        }

        /** The owner's choice: JSON { on, alerts, except, cares, names, hidden } (shared/cameras/cameras.ts, CameraChoice). */
        @JavascriptInterface
        public void cameraChoice(String choice) {
            cameras.choose(choice);
            adbWorker.execute(MainActivity.this::applyKeys);
        }

        /** Gives these settings to his other TVs for some minutes, or stops with an empty text: the code for them, or "". */
        @JavascriptInterface
        public synchronized String give(String settings) {
            if (share != null) {
                share.close();
                share = null;
            }
            if (!settings.isEmpty() && settings.length() < 60_000) {
                share = Share.open(settings);
            }
            return share == null ? "" : share.code();
        }

        /** Asks the TV with this code; the page hears "sdu-taken". */
        @JavascriptInterface
        public void take(String code) {
            new Thread(() -> {
                String taken = Share.take(code);
                runOnUiThread(() -> {
                    if (web != null) {
                        web.evaluateJavascript("window.dispatchEvent(new CustomEvent('sdu-taken',{detail:"
                                + org.json.JSONObject.quote(taken) + "}))", null);
                    }
                });
            }, "sdu-take").start();
        }

        /** Plays this stream (Radio), or stops with an empty address. */
        @JavascriptInterface
        public void radio(String url) {
            runOnUiThread(() -> radio.play(url));
        }

        @JavascriptInterface
        public void radioMute(boolean on) {
            runOnUiThread(() -> radio.mute(on));
        }

        /** The games of his teams to come: JSON of shared/goals/goals.ts, GoalPlan. */
        @JavascriptInterface
        public void goalPlan(String plan) {
            if (plan.length() < 50_000 && !plan.equals(CamStore.read(MainActivity.this, GoalWatch.PLAN))) {
                CamStore.write(MainActivity.this, GoalWatch.PLAN, plan);
                adbWorker.execute(MainActivity.this::applyKeys);
            }
        }

        /** When to call to prayer, and how: JSON of shared/prayer/prayerCall.ts, PrayerPlan. */
        @JavascriptInterface
        public void prayerPlan(String plan) {
            if (plan.length() < 200_000 && !plan.equals(CamStore.read(MainActivity.this, PrayerWatch.PLAN))) {
                CamStore.write(MainActivity.this, PrayerWatch.PLAN, plan);
                adbWorker.execute(MainActivity.this::applyKeys);
            }
        }

        /** The owner wants to see and hear it now. */
        @JavascriptInterface
        public void prayerSample() {
            CamStore.write(MainActivity.this, PrayerWatch.SAMPLE, "");
        }

        /** True while SDU's service is there to call over every app; without it the page calls. */
        @JavascriptInterface
        public boolean prayersEverywhere() {
            return KeyAccess.running(MainActivity.this);
        }

        /** Typed with the remote: JSON { address, user, password }. It is never handed back to the page. */
        @JavascriptInterface
        public void cameraLink(String typed) {
            cameras.link(typed);
        }

        @JavascriptInterface
        public void cameraUnlink() {
            cameras.unlink();
        }

        @JavascriptInterface
        public void cameraPhone(boolean on) {
            cameras.phone(on);
        }

        @JavascriptInterface
        public void cameraShow(String views) {
            cameras.show(views);
        }

        @JavascriptInterface
        public void cameraAsk(int id, String question) {
            cameras.ask(id, question);
        }

        @JavascriptInterface
        public int cameraWanted() {
            return cameras.wanted();
        }

        /** The owner wants to see how a notice looks. */
        @JavascriptInterface
        public void cameraSample() {
            CamStore.write(MainActivity.this, CamStore.SAMPLE, "");
        }

        @JavascriptInterface
        public void cameraBack() {
            cameras.back();
        }

        /** True while the TV's screen saver is SDU's idle screen, so the page does not run its own. */
        @JavascriptInterface
        public boolean screensaver() {
            return screensaver.active();
        }

        @JavascriptInterface
        public void setScreensaver(boolean on, int minutes) {
            adbWorker.execute(() -> {
                try {
                    screensaver.choose(on, minutes);
                } catch (Exception error) {
                    Log.w("SDU", "Screen saver: " + error);
                }
            });
        }

        @JavascriptInterface
        public void updateFetch(String version, String sha256) {
            adbWorker.execute(() -> downloadUpdate(version == null ? "" : version, sha256 == null ? "" : sha256));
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
            RemoteKeys.opens(MainActivity.this, id);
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
            RemoteKeys.askForMakersHome(MainActivity.this);
            for (String home : MAKER_HOMES) {
                if (open(home)) {
                    return;
                }
            }
            if (!openOtherHome()) {
                openSettings();
            }
        }
    }
}
