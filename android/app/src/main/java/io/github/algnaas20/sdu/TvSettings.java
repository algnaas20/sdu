package io.github.algnaas20.sdu;

import android.app.PendingIntent;
import android.app.slice.Slice;
import android.content.ComponentName;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.res.Resources;
import android.media.AudioManager;
import android.media.tv.TvInputInfo;
import android.net.ConnectivityManager;
import android.net.LinkAddress;
import android.net.LinkProperties;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Build;
import android.provider.Settings;

import java.net.Inet4Address;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * What SDU's settings menu shows on Android, and how it is changed. Three sources: the pages TCL offers to the TV's own
 * settings app (Slices: their names, values and explanations are the TV's own, so a firmware that adds one adds it
 * here), what an app may set itself, and an arrow to the TV's own page for the rest (accounts, networks, picture mode:
 * no app may change those). An entry whose page this TV does not have is left out.
 */
final class TvSettings {
    static final String ROOT = "mainmenu";
    private static final String TCL = "content://com.tcl.settings.slice/";
    private static final String TV_SETTINGS = "com.android.tv.settings";
    /** TCL's own list of everything about the system. */
    private static final String TCL_SYSTEM = "com.android.tv.settings.DEVICES";

    enum Kind { PAGE, SWITCH, CHOICE, SLIDER, FACTS, AWAY, RUN, HEAD, NOTE }

    interface Writer {
        void write(Setting setting) throws Exception;
    }

    static final class Setting {
        final String id;
        final String name;
        final Kind kind;
        String icon = "";
        String shown = "";
        String help = "";
        /** Why it cannot be changed now. */
        String why = "";
        boolean enabled = true;
        boolean on;
        /** A round button that goes through a few values: what they are called, and the one it stands on. */
        List<String> options = new ArrayList<>();
        String value = "";
        String group = "";
        double number;
        double min;
        double max;
        /** The page further in, the app or page of the TV's own, or what it does. */
        String page = "";
        Intent away;
        /** It is a service of the TV's that shows the page. */
        boolean served;
        /** The page is only a way: the row of this name on it is pressed, and what that opens is shown. */
        String through = "";
        PendingIntent press;
        Runnable run;
        Writer writer;
        /** How long the TV needs before what it says about it is true again. */
        long settles = 150;
        volatile boolean waiting;

        Setting(String id, String name, Kind kind) {
            this.id = id;
            this.name = name;
            this.kind = kind;
        }

        boolean same(Setting other) {
            return id.equals(other.id) && name.equals(other.name) && kind == other.kind && shown.equals(other.shown)
                    && enabled == other.enabled && on == other.on && value.equals(other.value) && number == other.number
                    && max == other.max && icon.equals(other.icon);
        }

        /** One press: the switch turns, the button goes on to its next value. */
        void next() {
            if (options.isEmpty()) {
                on = kind == Kind.CHOICE || !on;
                return;
            }
            int at = options.indexOf(value);
            value = options.get((at + 1) % options.size());
            shown = value;
            on = options.indexOf(value) > 0;
        }

        /** It opens inside this menu, not in an app of its own (GlassMenu.away). */
        boolean inside() {
            return served || away != null && away.getComponent() != null
                    && SettingsSkin.knows(away.getComponent().getPackageName());
        }

        void write() {
            try {
                if (writer != null) {
                    writer.write(this);
                }
            } catch (Exception refused) {
                android.util.Log.w("SDU", "Setting " + id + ": " + refused);
            }
        }
    }

    private final Context context;
    private final boolean arabic;
    private final PowerPlan power;
    private final PictureMode picture = new PictureMode();
    private final PictureOrder order;
    private final ContentResolver resolver;
    private final Map<String, Boolean> pages = new HashMap<>();

    TvSettings(Context context, boolean arabic, PowerPlan power, SettingsSkin skin) {
        this.context = context;
        order = new PictureOrder(context, skin);
        this.arabic = arabic;
        this.power = power;
        resolver = context.getContentResolver();
    }

    private String say(String ar, String en) {
        return arabic ? ar : en;
    }

    // ---- Building blocks ------------------------------------------------------------------------------------------------

    /** The first of these pages this TV has; null when it has none. */
    private Intent there(Intent... wanted) {
        for (Intent intent : wanted) {
            ResolveInfo found = context.getPackageManager().resolveActivity(intent, 0);
            if (found != null && found.activityInfo != null && found.activityInfo.exported
                    && !found.activityInfo.name.endsWith("EmptyStubActivity")) {
                return new Intent(intent)
                        .setComponent(new ComponentName(found.activityInfo.packageName, found.activityInfo.name))
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            }
        }
        return null;
    }

    private static Intent[] actions(String... names) {
        return Arrays.stream(names).map(Intent::new).toArray(Intent[]::new);
    }

    private void away(List<Setting> group, String id, String name, String help, String... actions) {
        Intent intent = there(actions(actions));
        if (intent != null) {
            Setting setting = new Setting(id, name, Kind.AWAY);
            setting.away = intent;
            setting.help = help;
            group.add(setting);
        }
    }

    /**
     * TCL's settings (Android 11) leave some pages empty when they are asked for by themselves, and fill them when he comes
     * from the page before. So that one is opened and its row pressed, out of sight; word is the TV's own name for the row.
     */
    private void through(List<Setting> group, String before, String word) {
        Intent way = there(new Intent(TCL_SYSTEM)) == null ? null : there(new Intent(before));
        if (way == null || group.isEmpty()) {
            return;
        }
        try {
            Resources words = context.getPackageManager().getResourcesForApplication(TV_SETTINGS);
            int name = words.getIdentifier(word, "string", TV_SETTINGS);
            if (name != 0) {
                Setting last = group.get(group.size() - 1);
                last.away = way;
                last.through = words.getString(name);
            }
        } catch (PackageManager.NameNotFoundException | Resources.NotFoundException none) {
            // Asked for by itself, then.
        }
    }

    private static Setting facts(String id, String name, String shown) {
        Setting setting = new Setting(id, name, Kind.FACTS);
        setting.shown = shown;
        return setting;
    }

    private static Setting page(String id, String name, String icon) {
        Setting setting = new Setting(id, name, Kind.PAGE);
        setting.page = id;
        setting.icon = icon;
        return setting;
    }

    private Setting flip(String id, String name, String help, boolean on, boolean may, Writer writer) {
        Setting setting = new Setting(id, name, Kind.SWITCH);
        setting.on = on;
        setting.help = help;
        setting.enabled = may;
        setting.why = say("يحتاج موافقتك مرة وحدة: من الترس في سمحان، السكون، اسمح الآن.",
                "Needs your yes once: the gear in Samhan, Idle, Allow now.");
        setting.writer = writer;
        return setting;
    }

    private boolean secure() {
        return context.checkSelfPermission("android.permission.WRITE_SECURE_SETTINGS") == PackageManager.PERMISSION_GRANTED;
    }

    // ---- Pages of the TV's own (slices) ---------------------------------------------------------------------------------

    /** What a row says under its name is its value when it is short, and an explanation when it is a sentence. */
    private static boolean explains(String text) {
        return text.length() > 32 || text.endsWith(".");
    }

    private Setting from(Slices.Row row, String page) {
        Kind kind = row.category ? Kind.HEAD
                : !row.selectable ? Kind.NOTE
                : row.press != null ? Kind.RUN
                : row.toggle != null ? row.button == 2 ? Kind.CHOICE : Kind.SWITCH
                : !row.target.isEmpty() ? Kind.PAGE : Kind.FACTS;
        Setting setting = new Setting(row.key.isEmpty() ? page + row.title : row.key, row.title, kind);
        boolean sentence = explains(row.subtitle) || kind == Kind.SWITCH || kind == Kind.CHOICE;
        setting.help = sentence ? row.subtitle : row.help.equals(row.title) ? "" : row.help;
        setting.shown = sentence ? "" : row.subtitle;
        setting.enabled = row.enabled;
        setting.on = row.on;
        setting.group = row.group;
        setting.page = row.target;
        setting.press = row.press;
        setting.settles = 600;
        PendingIntent toggle = row.toggle;
        if (toggle != null) {
            setting.writer = changed -> toggle.send(context, 0,
                    new Intent().putExtra(Slice.EXTRA_TOGGLE_STATE, changed.on).addFlags(Intent.FLAG_RECEIVER_FOREGROUND));
        }
        return setting;
    }

    /** The rows of one page; a heading begins a new card. */
    private List<List<Setting>> slice(String uri) {
        List<List<Setting>> groups = new ArrayList<>();
        Slices.Page page = Slices.read(context, uri);
        if (page == null) {
            return groups;
        }
        List<Setting> group = new ArrayList<>();
        for (Slices.Row row : page.rows) {
            if (row.title.isEmpty()) {
                continue;
            }
            if (row.category && !group.isEmpty()) {
                groups.add(group);
                group = new ArrayList<>();
            }
            group.add(from(row, uri));
        }
        if (!group.isEmpty()) {
            groups.add(group);
        }
        return groups;
    }

    /** The rows of a page of the TV's own, among ours. */
    private void inline(List<List<Setting>> page, String path) {
        page.addAll(slice(TCL + path));
    }

    /** Asked once: a firmware does not grow a page while the TV is on. */
    private boolean has(String path) {
        return pages.computeIfAbsent(path, missing -> !slice(TCL + missing).isEmpty());
    }

    /** One entry that leads to a page of the TV's own, when the TV has it. */
    private void leads(List<Setting> group, String path, String name, String help) {
        if (has(path)) {
            Setting setting = page(TCL + path, name, "");
            setting.help = help;
            group.add(setting);
        }
    }

    // ---- The first panel --------------------------------------------------------------------------------------------------

    private void tile(List<Setting> tiles, Setting tile, String icon) {
        if (tile != null) {
            tile.icon = icon;
            tiles.add(tile);
        }
    }

    private Setting one(String id, String name, String help, String... actions) {
        List<Setting> found = new ArrayList<>();
        away(found, id, name, help, actions);
        return found.isEmpty() ? null : found.get(0);
    }

    /**
     * In the order of the Samsung's (sdu/watcher/menu/Screens.cs), which is the pattern for every TV: what this one does not
     * have is left out, and what only Android has comes at the end.
     */
    List<Setting> tiles() {
        List<Setting> tiles = new ArrayList<>();
        tile(tiles, page(ROOT, say("كل الإعدادات", "All settings"), ""), "settings");
        Setting mode = pictureMode();
        tile(tiles, mode, "picturemode");
        tile(tiles, led("game_mode_auto", say("وضع الألعاب", "Game mode")), "game");
        Setting network = one("network", say("الشبكة", "Network"), "", Settings.ACTION_WIFI_SETTINGS);
        if (network != null) {
            network.shown = network()[0];
        }
        tile(tiles, network, wired() ? "lan" : "connection");
        // Without modes to go through, the button before is this page already.
        tile(tiles, mode != null && mode.kind == Kind.CHOICE ? picture(say("السطوع", "Brightness")) : null, "brightness");
        tile(tiles, led("intelligent_setting", say("الوضع الذكي", "Smart mode")), "ai");
        tile(tiles, page("sound", say("الصوت", "Sound"), ""), "sound");
        tile(tiles, sleep(), "sleep");
        tile(tiles, one("bluetooth", say("البلوتوث", "Bluetooth"), "", ACCESSORIES), "bluetooth");
        tile(tiles, captions(), "captions");
        tile(tiles, one("android", say("إعدادات أندرويد", "Android's settings"), "", Settings.ACTION_SETTINGS), "original");
        tile(tiles, page("power", say("إطفاء وتشغيل", "Power"), ""), "power");
        tile(tiles, page("support", say("الدعم", "Support"), ""), "support");
        tile(tiles, page("account", say("الحسابات", "Accounts"), ""), "account");
        tile(tiles, one("apps", say("التطبيقات", "Apps"), "", Settings.ACTION_MANAGE_APPLICATIONS_SETTINGS,
                Settings.ACTION_APPLICATION_SETTINGS), "apps");
        return tiles;
    }

    private Setting led(String path, String name) {
        List<Setting> found = new ArrayList<>();
        leads(found, path, name, "");
        return found.isEmpty() ? null : found.get(0);
    }

    private static final String[] ACCESSORIES = {"com.android.tv.settings.ACCESSORIES_CONNECTED_DEVICES",
            Settings.ACTION_BLUETOOTH_SETTINGS, "com.google.android.intent.action.CONNECT_INPUT"};
    private static final String[] ACCOUNTS = {"android.settings.USER_SETTINGS", Settings.ACTION_SYNC_SETTINGS};

    /** Each press goes on to the next mode; a TV that lets no app do that keeps the arrow to its own page. */
    private Setting pictureMode() {
        PictureMode.Mode now = picture.now();
        Setting setting = new Setting("picture-mode", say("وضع الصورة", "Picture mode"), Kind.CHOICE);
        if (now == null && !order.names().isEmpty()) {
            setting.options.addAll(order.names());
            setting.value = order.now();
            setting.shown = setting.value;
            setting.on = setting.options.indexOf(setting.value) > 0;
            setting.writer = changed -> order.choose(changed.value);
            return setting;
        }
        if (now == null) {
            return picture(say("الصورة", "Picture"));
        }
        for (PictureMode.Mode mode : picture.modes()) {
            setting.options.add(say(mode.ar, mode.en));
        }
        setting.value = say(now.ar, now.en);
        setting.shown = setting.value;
        setting.on = setting.options.indexOf(setting.value) > 0;
        setting.writer = changed -> picture.choose(picture.modes()[changed.options.indexOf(changed.value)]);
        return setting;
    }

    /** What a page of TCL's said: the picture mode that is on. */
    void seen(List<Setting> rows) {
        for (Setting row : rows) {
            if (row.name.contains("صور") || row.name.toLowerCase(java.util.Locale.ROOT).contains("picture")) {
                order.seen(row.shown);
            }
        }
    }

    /** The TV's own page for the picture. Android's settings app has none of its own: there it lies with the sound. */
    private Setting picture(String name) {
        Setting own = one("picture-mode", name, "", Settings.ACTION_DISPLAY_SETTINGS);
        if (own != null) {
            return own;
        }
        Intent both = there(new Intent(Settings.ACTION_SOUND_SETTINGS));
        String page = both == null || both.getComponent() == null ? "" : both.getComponent().getClassName();
        return page.substring(page.lastIndexOf('.') + 1).contains("Display")
                ? one("picture-mode", name, "", Settings.ACTION_SOUND_SETTINGS)
                : one("picture-mode", name, say("ادخل «الشاشة والصوت» ثم الصورة.", "Go to display and sound, then picture."),
                        Settings.ACTION_SETTINGS);
    }

    private Setting captions() {
        return flip("captions", say("الترجمة", "Captions"), say("تظهر في البرامج اللي تعتمد على إعداد الشاشة.",
                "Shown in apps that follow the TV's setting."),
                Settings.Secure.getInt(resolver, "accessibility_captioning_enabled", 0) == 1, secure(),
                setting -> Settings.Secure.putInt(resolver, "accessibility_captioning_enabled", setting.on ? 1 : 0));
    }

    private Setting sleep() {
        Setting setting = new Setting("sleep", say("مؤقت الإيقاف", "Sleep timer"), Kind.CHOICE);
        setting.options.add(say("إيقاف", "Off"));
        for (int minutes : PowerPlan.SLEEP_MINUTES) {
            setting.options.add(minutes + say(" دقيقة", " min"));
        }
        int chosen = power.sleepMinutes();
        for (int index = 0; index < PowerPlan.SLEEP_MINUTES.length; index++) {
            if (PowerPlan.SLEEP_MINUTES[index] == chosen) {
                setting.value = setting.options.get(index + 1);
            }
        }
        if (setting.value.isEmpty()) {
            setting.value = setting.options.get(0);
        }
        setting.shown = setting.value;
        setting.on = chosen > 0;
        setting.writer = changed -> {
            int at = changed.options.indexOf(changed.value);
            power.sleepAfter(at <= 0 ? 0 : PowerPlan.SLEEP_MINUTES[at - 1]);
        };
        return setting;
    }

    // ---- The sources ------------------------------------------------------------------------------------------------------

    private static String iconOf(TvInputs.Input input) {
        String name = input.name.toLowerCase(java.util.Locale.ROOT);
        if (input.type == TvInputInfo.TYPE_TUNER) {
            return "tv";
        }
        if (name.matches(".*(ألعاب|العاب|بلايستيشن|game|play ?station|ps[345]|xbox|switch|nintendo).*")) {
            return "game";
        }
        if (name.matches(".*(dvd|blu-?ray|بلو).*")) {
            return "disc";
        }
        if (name.matches(".*(كابل|كيبل|رسيفر|cable|receiver|box|stc|mbc).*")) {
            return "receiver";
        }
        return name.matches(".*(كمبيوتر|حاسب|computer|laptop|\\bpc\\b).*") ? "picture" : "hdmi";
    }

    List<Setting> sources() {
        List<Setting> sources = new ArrayList<>();
        boolean aerial = false;
        for (TvInputs.Input input : TvInputs.read(context)) {
            boolean tuner = input.type == TvInputInfo.TYPE_TUNER;
            if (tuner && aerial) {
                continue;
            }
            aerial |= tuner;
            String plug = input.number > 0 ? "HDMI " + input.number : input.name;
            Setting source = new Setting(input.id, tuner ? say("التلفزيون", "TV") : input.name.isEmpty() ? plug : input.name,
                    Kind.AWAY);
            source.icon = iconOf(input);
            source.enabled = tuner || input.connected;
            source.shown = !source.enabled ? say("ما فيه شي موصول", "Nothing plugged in")
                    : source.name.equals(plug) || tuner ? "" : plug;
            source.away = tuner ? there(new Intent(Intent.ACTION_VIEW, android.media.tv.TvContract.Channels.CONTENT_URI))
                    : TvInputs.show(input.id);
            if (source.away != null) {
                sources.add(source);
            }
        }
        List<Setting> names = new ArrayList<>();
        leads(names, "channel_inputs/inputs", say("أسماء المداخل", "Names"),
                say("سمّ كل مدخل، وأخفِ اللي ما تستخدمه، وتحكم HDMI.", "Name each plug, hide unused ones, HDMI control."));
        tile(sources, names.isEmpty() ? null : names.get(0), "settings");
        return sources;
    }

    // ---- All settings -------------------------------------------------------------------------------------------------------

    List<List<Setting>> page(String id) {
        List<List<Setting>> page = new ArrayList<>();
        switch (id) {
            case ROOT: root(page); break;
            case "picture": picture(page); break;
            case "sound": sound(page); break;
            case "source": inline(page, "channel_inputs"); break;
            case "connection": connection(page); break;
            case "smartfeature": features(page); break;
            case "account": account(page); break;
            case "apps": apps(page); break;
            case "system": system(page); break;
            case "support": support(page); break;
            case "power": power(page); break;
            case "restart": restart(page); break;
            default: page.addAll(slice(id)); break;
        }
        page.removeIf(List::isEmpty);
        return page;
    }

    /** The six parts of the Samsung's menu in its order and with its names; what only Android has comes under them. */
    private void root(List<List<Setting>> page) {
        List<Setting> group = new ArrayList<>();
        page.add(group);
        group.add(page("picture", say("الصورة", "Picture"), "picture"));
        group.add(page("sound", say("الصوت", "Sound"), "sound"));
        group.add(page("connection", say("الاتصالات", "Connection"), "connection"));
        if (has("intelligent_setting") || has("game_mode_auto")) {
            group.add(page("smartfeature", say("الميزات المتقدمة", "Advanced features"), "smartfeature"));
        }
        group.add(page("system", say("عام والخصوصية", "General and privacy"), "system"));
        group.add(page("support", say("الدعم", "Support"), "support"));
        if (has("channel_inputs")) {
            group.add(page("source", say("المداخل والقنوات", "Inputs and channels"), "source"));
        }
        group.add(page("apps", say("التطبيقات", "Apps"), "apps"));
        group.add(page("account", say("الحسابات وتسجيل الدخول", "Accounts and sign-in"), "account"));
        Setting all = one("android", say("إعدادات أندرويد كاملة", "All of Android's settings"), "", Settings.ACTION_SETTINGS);
        if (all != null) {
            all.icon = "original";
            group.add(all);
        }
    }

    private void features(List<List<Setting>> page) {
        inline(page, "intelligent_setting");
        List<Setting> game = new ArrayList<>();
        page.add(game);
        leads(game, "game_mode_auto", say("وضع الألعاب", "Game mode"), "");
    }

    private void picture(List<List<Setting>> page) {
        PictureMode.Mode now = picture.now();
        if (now != null) {
            List<Setting> modes = new ArrayList<>();
            page.add(modes);
            modes.add(new Setting("modes", say("وضع الصورة", "Picture mode"), Kind.HEAD));
            for (PictureMode.Mode mode : picture.modes()) {
                Setting one = new Setting("mode-" + mode.number, say(mode.ar, mode.en), Kind.CHOICE);
                one.group = "picture-mode";
                one.on = mode == now;
                one.settles = 400;
                one.writer = chosen -> picture.choose(mode);
                modes.add(one);
            }
        }
        if (now == null && !order.names().isEmpty()) {
            order.ask();
            List<Setting> modes = new ArrayList<>();
            page.add(modes);
            modes.add(new Setting("modes", say("وضع الصورة", "Picture mode"), Kind.HEAD));
            for (String name : order.names()) {
                Setting one = new Setting("mode-" + name, name, Kind.CHOICE);
                one.group = "picture-mode";
                one.on = name.equals(order.now());
                one.settles = 900;
                one.writer = chosen -> order.choose(name);
                modes.add(one);
            }
        }
        List<Setting> group = new ArrayList<>();
        page.add(group);
        Setting mode = picture(now == null && order.names().isEmpty()
                ? say("وضع الصورة والسطوع والألوان", "Mode, brightness, colours")
                : say("السطوع والألوان والتفاصيل", "Brightness, colours and more"));
        if (mode != null) {
            group.add(mode);
        }
    }

    private void sound(List<List<Setting>> page) {
        AudioManager audio = context.getSystemService(AudioManager.class);
        List<Setting> own = new ArrayList<>();
        page.add(own);
        String mode = say("وضع الصوت ومخرجه", "Sound mode and output");
        Intent window = new Intent("com.tcl.settings.SHOW_WINDOW").setClassName("com.tcl.settings",
                "com.tcl.settings.ShowWindowService").putExtra("Type", "sound")
                // Back leads to the film, not to Android's settings.
                .putExtra("exitStartGoogleSettings", false);
        ResolveInfo shows = context.getPackageManager().resolveService(window, 0);
        if (shows != null && shows.serviceInfo.exported) {
            // On TCL's Android 11 the page is a window of this service, and Android's own page of that name ends at once.
            Setting setting = new Setting("sound-mode", mode, Kind.AWAY);
            setting.away = window;
            setting.served = true;
            own.add(setting);
        } else {
            away(own, "sound-mode", mode, "", "com.android.tv.action.VIEW_SOUND_SETTINGS", Settings.ACTION_SOUND_SETTINGS);
        }
        List<Setting> group = new ArrayList<>();
        page.add(group);
        Setting volume = new Setting("volume", say("مستوى الصوت", "Volume"), Kind.SLIDER);
        volume.max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
        volume.number = audio.getStreamVolume(AudioManager.STREAM_MUSIC);
        volume.shown = String.valueOf((int) volume.number);
        volume.enabled = !audio.isVolumeFixed();
        volume.writer = setting -> audio.setStreamVolume(AudioManager.STREAM_MUSIC, (int) setting.number, 0);
        group.add(volume);
        group.add(flip("mute", say("كتم الصوت", "Mute"), "", audio.isStreamMute(AudioManager.STREAM_MUSIC),
                !audio.isVolumeFixed(), setting -> audio.adjustStreamVolume(AudioManager.STREAM_MUSIC,
                        setting.on ? AudioManager.ADJUST_MUTE : AudioManager.ADJUST_UNMUTE, 0)));
    }

    private boolean wired() {
        ConnectivityManager net = context.getSystemService(ConnectivityManager.class);
        NetworkCapabilities how = net.getNetworkCapabilities(net.getActiveNetwork());
        return how != null && how.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET);
    }

    /** How the TV is connected, and its address at home. */
    private String[] network() {
        ConnectivityManager net = context.getSystemService(ConnectivityManager.class);
        Network active = net.getActiveNetwork();
        LinkProperties link = active == null ? null : net.getLinkProperties(active);
        if (link == null) {
            return new String[] {say("غير متصل", "Not connected"), ""};
        }
        String address = "";
        for (LinkAddress one : link.getLinkAddresses()) {
            if (one.getAddress() instanceof Inet4Address) {
                address = one.getAddress().getHostAddress();
            }
        }
        return new String[] {wired() ? say("سلك", "Cable") : say("واي فاي", "Wi-Fi"), address};
    }

    private void connection(List<List<Setting>> page) {
        List<Setting> group = new ArrayList<>();
        page.add(group);
        String[] now = network();
        group.add(facts("network-now", say("الاتصال الحين", "Connected by"),
                now[1].isEmpty() ? now[0] : now[0] + "  \u2066" + now[1] + "\u2069"));
        away(group, "wifi", say("شبكات الواي فاي", "Wi-Fi networks"), "", Settings.ACTION_WIFI_SETTINGS);
        List<Setting> devices = new ArrayList<>();
        page.add(devices);
        away(devices, "bluetooth", say("البلوتوث والريموت", "Bluetooth and remotes"), "", ACCESSORIES);
        away(devices, "device-name", say("اسم الشاشة", "Name of the TV"),
                say("الاسم اللي يطلع في الجوال إذا بغيت تتصل فيها.", "What a phone calls it."), "android.settings.DEVICE_NAME");
    }

    private void account(List<List<Setting>> page) {
        List<Setting> group = new ArrayList<>();
        page.add(group);
        away(group, "accounts", say("حساباتي", "My accounts"),
                say("حسابات Google المسجّلة في الشاشة: تبديل وحذف ومزامنة.", "The Google accounts on this TV."), ACCOUNTS);
        through(group, Settings.ACTION_SETTINGS, "accounts_category_title");
        away(group, "add-account", say("تسجيل دخول Gmail أو حساب جديد", "Sign in with Gmail or another account"),
                say("تسجيل الدخول نفسه تكمله في صفحة Google.", "Google's own page does the sign-in."),
                Settings.ACTION_ADD_ACCOUNT);
        List<Setting> store = new ArrayList<>();
        page.add(store);
        Intent play = context.getPackageManager().getLeanbackLaunchIntentForPackage("com.android.vending");
        if (play == null) {
            play = context.getPackageManager().getLaunchIntentForPackage("com.android.vending");
        }
        if (play != null) {
            Setting setting = new Setting("play", say("متجر Google Play", "Google Play"), Kind.AWAY);
            setting.away = play.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            store.add(setting);
        }
    }

    private void apps(List<List<Setting>> page) {
        List<Setting> group = new ArrayList<>();
        page.add(group);
        away(group, "all-apps", say("كل التطبيقات", "All apps"),
                say("مسح الذاكرة، إيقاف تطبيق، أو حذفه.", "Clear, stop or remove an app."),
                "android.settings.MANAGE_ALL_APPLICATIONS_SETTINGS", Settings.ACTION_MANAGE_APPLICATIONS_SETTINGS);
        away(group, "storage", say("مساحة التخزين", "Storage"), "", "com.android.tv.settings.STORAGE",
                Settings.ACTION_INTERNAL_STORAGE_SETTINGS);
        List<Setting> rights = new ArrayList<>();
        page.add(rights);
        away(rights, "unknown-sources", say("تثبيت من خارج المتجر", "Apps from outside the store"), "",
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
        away(rights, "usage-access", say("الوصول لبيانات الاستخدام", "Usage access"), "", Settings.ACTION_USAGE_ACCESS_SETTINGS);
        away(rights, "notification-access", say("الوصول للتنبيهات", "Notification access"), "",
                Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
    }

    private void system(List<List<Setting>> page) {
        List<Setting> access = new ArrayList<>();
        page.add(access);
        away(access, "accessibility", say("تسهيلات الاستخدام", "Accessibility"), "", "android.settings.ACCESSIBILITY_TV_OEM_LINK",
                Settings.ACTION_ACCESSIBILITY_SETTINGS);
        access.add(captions());
        away(access, "caption-look", say("شكل الترجمة", "How captions look"), "", Settings.ACTION_CAPTIONING_SETTINGS);
        List<Setting> privacy = new ArrayList<>();
        page.add(privacy);
        away(privacy, "location", say("الموقع", "Location"), "", Settings.ACTION_LOCATION_SOURCE_SETTINGS);
        away(privacy, "energy", say("الطاقة والإطفاء التلقائي", "Power and energy"), "",
                "com.google.android.tv.settings.energymodes");
        away(privacy, "security", say("الأمان والقيود", "Security"), "", Settings.ACTION_SECURITY_SETTINGS);
        List<Setting> time = new ArrayList<>();
        page.add(time);
        time.add(flip("auto-time", say("الوقت من الإنترنت", "Time from the network"), "",
                Settings.Global.getInt(resolver, Settings.Global.AUTO_TIME, 1) == 1, secure(),
                setting -> Settings.Global.putInt(resolver, Settings.Global.AUTO_TIME, setting.on ? 1 : 0)));
        away(time, "date", say("التاريخ والوقت", "Date and time"), "", Settings.ACTION_DATE_SETTINGS);
        away(time, "language", say("اللغة", "Language"), "", Settings.ACTION_LOCALE_SETTINGS);
        through(time, TCL_SYSTEM, "system_language");
        List<Setting> input = new ArrayList<>();
        page.add(input);
        away(input, "keyboard", say("لوحة المفاتيح", "Keyboard"), "", Settings.ACTION_INPUT_METHOD_SETTINGS);
        input.add(flip("tones", say("نغمة أزرار أندرويد", "Android key tones"),
                say("نغمة النظام نفسه في صفحاته وفي بعض البرامج. نغمة سمحان من الترس.",
                        "The system's own tone. Samhan's sound is chosen from its gear."),
                Settings.System.getInt(resolver, Settings.System.SOUND_EFFECTS_ENABLED, 0) == 1,
                Settings.System.canWrite(context), setting -> Settings.System.putInt(resolver,
                        Settings.System.SOUND_EFFECTS_ENABLED, setting.on ? 1 : 0)));
        inline(page, "advanced_settings");
        List<Setting> last = new ArrayList<>();
        page.add(last);
        away(last, "system-all", say("كل إعدادات النظام", "All system settings"),
                say("AirPlay، قفل الأطفال، حساب TCL، وغيرها.", "AirPlay, the parents' lock, the TCL account and more."), TCL_SYSTEM);
        away(last, "developer", say("خيارات المطوّر", "Developer options"), "", Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS);
        last.add(page("power", say("إطفاء وتشغيل", "Power"), ""));
        away(last, "reset", say("إعادة ضبط المصنع", "Factory reset"),
                say("تمسح كل شي في الشاشة. تسألك صفحة أندرويد قبل ما تبدأ.", "Erases the TV. Android asks before it starts."),
                "android.settings.FACTORY_RESET_TV_OEM_LINK");
    }

    private static Setting run(String id, String name, Runnable does) {
        Setting setting = new Setting(id, name, Kind.RUN);
        setting.run = does;
        return setting;
    }

    private void power(List<List<Setting>> page) {
        List<Setting> group = new ArrayList<>();
        page.add(group);
        group.add(run("off", say("أطفئ الشاشة", "Turn the TV off"), power::turnOff));
        Setting again = page("restart", say("أعد التشغيل", "Restart"), "");
        again.help = say("تفيد إذا صار شي يعلّق.", "Helps when something hangs.");
        group.add(again);
    }

    private void restart(List<List<Setting>> page) {
        List<Setting> group = new ArrayList<>();
        page.add(group);
        group.add(new Setting("restart-note", say("الشاشة تطفى وترجع لحالها خلال دقيقة تقريبًا.",
                "The TV goes dark and comes back by itself in about a minute."), Kind.NOTE));
        group.add(run("restart-now", say("إيه، أعد التشغيل", "Yes, restart"), power::restart));
    }

    private void support(List<List<Setting>> page) {
        List<Setting> more = new ArrayList<>();
        page.add(more);
        away(more, "about", say("عن الشاشة وتحديث النظام", "About and system update"), "", Settings.ACTION_DEVICE_INFO_SETTINGS);
        List<Setting> group = new ArrayList<>();
        page.add(group);
        group.add(facts("model", say("الشاشة", "TV"), Build.MANUFACTURER + " " + Build.MODEL));
        group.add(facts("android", say("نظام أندرويد", "Android"), Build.VERSION.RELEASE));
        String version = "";
        try {
            version = context.getPackageManager().getPackageInfo(context.getPackageName(), 0).versionName;
        } catch (PackageManager.NameNotFoundException never) {
            // This app is installed.
        }
        group.add(facts("sdu", say("سمحان TV", "Samhan TV"), version));
        group.add(facts("address", say("عنوان الشاشة في الشبكة", "Address at home"), network()[1]));
    }
}
