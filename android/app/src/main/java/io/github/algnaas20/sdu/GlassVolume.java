package io.github.algnaas20.sdu;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.KeyEvent;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Random;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The volume in SDU's look, as on the Samsung (sdu/watcher/menu/VolumeBar.cs): a slim drop of glass at the left edge
 * whose Sadu band is woven higher as it gets louder, and while the sound is off a small mark that says so. With
 * headphones, a soundbar or a receiver the TV's own bar stays: it knows their names and what they can do, unless that
 * bar is hidden (KeyAccess).
 */
final class GlassVolume {
    private static final int ROOM = 36;
    private static final int LEFT = 30;
    private static final int WIDTH = 58;
    private static final int HEIGHT = 420;
    private static final int TOP = (1080 - HEIGHT) / 2;
    private static final int BAND_TOP = 70;
    private static final int BAND_HEIGHT = 290;
    private static final int REST_MS = 2200;
    private static final int HOLD_MS = 380;
    private static final int AGAIN_MS = 60;
    /** Some TVs (TCL G05) turn the volume by the first press themselves, whoever takes the key. So long it may take. */
    private static final int BY_ITSELF_MS = 90;
    /** So many presses it did nothing: from then on ours comes at once. */
    private static final int LEARNED = 3;
    private static final Pattern DOWN = Pattern.compile("KeyDowns: (\\d+)");
    /** Another key is down that apps do hear (KeyService): that one is not the volume. */
    static volatile boolean otherDown;

    private static final int MARK = 68;
    private static final int MARK_LEFT = 25;
    private static final int MARK_TOP = 90;
    private static final int MARK_BOTTOM = 922;
    private static final int FAR_ENOUGH = 200;
    private static final int STAY_MS = 4000;
    private static final double FADE = .5;

    private final Context context;
    private final AudioManager audio;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Random chance = new Random();
    private boolean wanted;
    private int bodyTint = 0xE6FFFFFF;

    private GlassStage bar;
    private GlassStage.Sheet woven;
    private GlassStage.Mark number;
    private GlassStage.Mark icon;
    private GlassStage.Mark body;
    private boolean shown;
    private double drawn;
    private double slide;
    private double lift;
    /** The light on the last thread that was woven, going out. */
    private double glow;
    private GlassStage.Mark crest;
    private int level = -1;
    private boolean silent;
    private boolean wasSilent;
    /** What was read last, and the way it went since without us: the TV's own answer to the press on its way here. */
    private int known = -1;
    private int went;
    private long wentAt;
    private int quiet;
    private int held;
    private boolean following;
    private int turn;
    private final Runnable hide = this::hide;

    private GlassStage mark;
    /** Its glass, the light on it, and the crossed loudspeaker. */
    private GlassStage.Mark[] drop;
    private boolean marked;
    private int markTurn;
    private int markAt = -1000;

    /** Also turned off or on by something else than the remote. */
    private final BroadcastReceiver changed = new BroadcastReceiver() {
        @Override
        public void onReceive(Context from, Intent intent) {
            // TCL's Android 14 never lets an app hear the volume keys. Its own bar is hidden, so ours comes with the change.
            int now = intent.getIntExtra("android.media.EXTRA_VOLUME_STREAM_VALUE", 0);
            int before = intent.getIntExtra("android.media.EXTRA_PREV_VOLUME_STREAM_VALUE", now);
            if (wanted && now != before && KeyAccess.barHidden(context)
                    && intent.getIntExtra("android.media.EXTRA_VOLUME_STREAM_TYPE", -1) == AudioManager.STREAM_MUSIC) {
                open();
                follow(now > before ? KeyEvent.KEYCODE_VOLUME_UP : KeyEvent.KEYCODE_VOLUME_DOWN);
            }
            say();
        }
    };

    GlassVolume(Context context) {
        this.context = context;
        audio = context.getSystemService(AudioManager.class);
    }

    void bodyTint(int argb) {
        bodyTint = argb;
        if (body != null) {
            body.tint(argb);
        }
    }

    void want(boolean on) {
        if (wanted == on) {
            return;
        }
        wanted = on;
        if (on) {
            IntentFilter news = new IntentFilter("android.media.VOLUME_CHANGED_ACTION");
            news.addAction("android.media.STREAM_MUTE_CHANGED_ACTION");
            context.registerReceiver(changed, news);
            // Small, and kept: the first press finds it ready.
            if (bar == null) {
                draw();
            }
            say();
        } else {
            context.unregisterReceiver(changed);
            hide();
            mark(false);
        }
    }

    static boolean knows(int code) {
        return code == KeyEvent.KEYCODE_VOLUME_UP || code == KeyEvent.KEYCODE_VOLUME_DOWN || code == KeyEvent.KEYCODE_VOLUME_MUTE;
    }

    /** The TV's own loudspeakers, whose volume is ours to show. */
    boolean ours() {
        if (!wanted || audio.isVolumeFixed()) {
            return false;
        }
        if (KeyAccess.barHidden(context)) {
            return true;
        }
        for (AudioDeviceInfo device : audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
            switch (device.getType()) {
                case AudioDeviceInfo.TYPE_BLUETOOTH_A2DP:
                case AudioDeviceInfo.TYPE_WIRED_HEADPHONES:
                case AudioDeviceInfo.TYPE_WIRED_HEADSET:
                case AudioDeviceInfo.TYPE_USB_HEADSET:
                case AudioDeviceInfo.TYPE_HDMI_ARC:
                case 26: // TYPE_BLE_HEADSET
                case 27: // TYPE_BLE_SPEAKER
                case 29: // TYPE_HDMI_EARC
                    return false;
                default:
                    break;
            }
        }
        return true;
    }

    void down(int code) {
        held = code;
        int mine = ++turn;
        if (code == KeyEvent.KEYCODE_VOLUME_MUTE) {
            press(code);
        } else {
            first(code);
        }
        if (code != KeyEvent.KEYCODE_VOLUME_MUTE) {
            main.postDelayed(() -> again(code, mine, SystemClock.uptimeMillis()), HOLD_MS);
        }
    }

    void up(int code) {
        if (held == code) {
            held = 0;
            rest();
        }
    }

    private void again(int code, int mine, long since) {
        if (held != code || mine != turn || SystemClock.uptimeMillis() - since > 20_000) {
            return;
        }
        press(code);
        main.postDelayed(() -> again(code, mine, since), AGAIN_MS);
    }

    /**
     * A held volume key we never hear: while an app filters keys the TV turns one step and no more. But it knows which keys
     * are down, so as long as one is, the steps go on from here.
     */
    private void follow(int code) {
        if (held != 0 || following) {
            return;
        }
        following = true;
        Thread steps = new Thread(() -> {
            try {
                Thread.sleep(HOLD_MS);
                for (int step = 0; step < 200 && keyDown(); step++) {
                    main.post(() -> press(code));
                    // The question itself takes a moment: two steps for each.
                    Thread.sleep(AGAIN_MS * 2 / 3);
                    main.post(() -> press(code));
                }
            } catch (InterruptedException | IOException end) {
                // The next press begins anew.
            }
            // What the last step changed is told a moment later, and is no new press.
            main.postDelayed(() -> following = false, BY_ITSELF_MS * 2);
        }, "sdu-volume");
        steps.setDaemon(true);
        steps.start();
    }

    /** Needs the right to dump, which SDU gives itself with the others. */
    private static boolean keyDown() throws IOException {
        Process asks = new ProcessBuilder("dumpsys", "input").redirectErrorStream(true).start();
        try (BufferedReader lines = new BufferedReader(new InputStreamReader(asks.getInputStream(), StandardCharsets.UTF_8))) {
            int down = 0;
            for (String line = lines.readLine(); line != null; line = lines.readLine()) {
                Matcher keys = DOWN.matcher(line);
                down += keys.find() ? Integer.parseInt(keys.group(1)) : 0;
            }
            return down > (otherDown ? 1 : 0);
        } finally {
            asks.destroy();
        }
    }

    private int now() {
        return audio.getStreamVolume(AudioManager.STREAM_MUSIC);
    }

    /** Looks whether the volume moved without us. */
    private void look() {
        int now = now();
        if (known >= 0 && now != known) {
            went = now > known ? 1 : -1;
            wentAt = SystemClock.uptimeMillis();
        }
        known = now;
    }

    /** One press is one step, on TVs that turn the volume themselves and on those that leave it to us. */
    private void first(int code) {
        int way = code == KeyEvent.KEYCODE_VOLUME_UP ? 1 : -1;
        look();
        if (known == (way > 0 ? audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC) : 0) && went == 0) {
            open();
            say();
            bump(way);
            return;
        }
        if (went == way && SystemClock.uptimeMillis() - wentAt < BY_ITSELF_MS * 2) {
            went = 0;
            quiet = 0;
            open();
            say();
            return;
        }
        if (quiet >= LEARNED) {
            press(code);
            return;
        }
        int before = known;
        open();
        say();
        main.postDelayed(() -> {
            look();
            if (known == before) {
                quiet++;
                press(code);
            } else {
                went = 0;
                quiet = 0;
                say();
            }
        }, BY_ITSELF_MS);
    }

    private void press(int code) {
        int way = code == KeyEvent.KEYCODE_VOLUME_UP ? AudioManager.ADJUST_RAISE
                : code == KeyEvent.KEYCODE_VOLUME_DOWN ? AudioManager.ADJUST_LOWER : AudioManager.ADJUST_TOGGLE_MUTE;
        try {
            audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, way, 0);
        } catch (SecurityException refused) {
            // Not while the TV is set to "do not disturb".
        }
        known = now();
        open();
        say();
    }

    private void rest() {
        main.removeCallbacks(hide);
        if (held == 0) {
            main.postDelayed(hide, REST_MS);
        }
    }

    private void draw() {
        bar = new GlassStage(context, "SDU volume", true, LEFT - ROOM, TOP - ROOM, WIDTH + ROOM * 2, HEIGHT + ROOM * 2);
        GlassStage.Sheet stage = bar.stage;
        stage.light(0);
        body = bar.picture(stage, "volume-body", 0, 0, WIDTH + ROOM * 2, HEIGHT + ROOM * 2);
        body.tint(bodyTint);
        bar.picture(stage, "volume-light", ROOM, ROOM, WIDTH, HEIGHT);
        bar.picture(stage, "volume-weave-dim", ROOM + 14, ROOM + BAND_TOP, 30, BAND_HEIGHT);
        woven = bar.sheet(stage);
        bar.picture(woven, "volume-weave", ROOM + 14, ROOM + BAND_TOP, 30, BAND_HEIGHT);
        number = bar.line(stage, "0", ROOM + WIDTH / 2.0, ROOM + 42, 28, GlassStage.CREAM, WIDTH, false, GlassStage.Side.MIDDLE);
        crest = bar.picture(stage, "volume-crest", ROOM + 14, ROOM, 30, 40);
        crest.tint(0x00FFFFFF);
        icon = bar.picture(stage, "volume-on", ROOM + 15, ROOM + 374, 28, 28);
    }

    private void open() {
        rest();
        if (shown) {
            return;
        }
        if (!bar.show()) {
            return;
        }
        shown = true;
        level = -1;
        mark(false);
        double from = bar.stage.light();
        lift = 0;
        Motion.time("volume-stage", .3, part -> {
            bar.stage.light(from + (1 - from) * Math.min(1, part * 2));
            slide = -40 * (1 - from) * (1 - Motion.spring(part));
            lie();
        });
    }

    private void hide() {
        main.removeCallbacks(hide);
        if (!shown) {
            return;
        }
        shown = false;
        double from = bar.stage.light();
        Motion.run("volume-stage", .2, part -> bar.stage.light(from * (1 - part)), () -> {
            if (!shown) {
                bar.hide();
                mark(silent);
            }
        });
    }

    /** What the TV says now, on the bar when it is there. */
    private void say() {
        look();
        int now = known;
        silent = audio.isStreamMute(AudioManager.STREAM_MUSIC);
        if (!shown) {
            mark(silent && wanted && ours());
            return;
        }
        boolean first = level < 0;
        boolean turned = silent != wasSilent;
        int way = Integer.compare(now, level);
        level = now;
        wasSilent = silent;
        if (!number.text.equals(String.valueOf(now))) {
            bar.write(number, String.valueOf(now), ROOM + WIDTH / 2.0, ROOM + 42, WIDTH, GlassStage.Side.MIDDLE);
        }
        number.tint(silent ? GlassStage.FAINT : GlassStage.CREAM);
        int most = Math.max(1, audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC));
        bar.change(icon, silent ? "volume-off" : now * 3 < most ? "volume-low" : "volume-on");
        double from = drawn;
        double to = silent ? 0 : now / (double) most;
        if (first) {
            weave(to);
            return;
        }
        if (turned) {
            // Off and on again: it unravels, and is woven anew.
            boolean off = silent;
            Motion.time("volume-band", off ? .3 : .42,
                    part -> weave(from + (to - from) * (off ? Motion.out(part) : Motion.spring(part))));
            Motion.time("volume-icon", .32, part -> icon.grow(.4 + .6 * Motion.spring(part)));
            if (off) {
                return;
            }
        } else if (way == 0) {
            return;
        } else {
            // A step is quick, so that a held key runs on without a stop.
            Motion.run("volume-band", .16, part -> weave(from + (to - from) * part));
            Motion.time("volume-icon", .2, part -> icon.grow(1 + (way > 0 ? .24 : -.18) * Motion.swing(part)));
            // The figure rolls in from below when it gets louder, from above when it gets softer.
            double rest = ROOM + 42 - number.height / 2;
            Motion.run("volume-number", .15, part -> number.moveTo(number.x, rest + way * 13 * (1 - part)));
        }
        Motion.time("volume-crest", .6, part -> {
            glow = 1 - part;
            lie();
        });
    }

    private void weave(double part) {
        drawn = part;
        lie();
    }

    /** At the end of the way it gives a little and comes back: he feels that there is no more. */
    private void bump(int way) {
        Motion.time("volume-bump", .24, part -> {
            lift = -way * 9 * Motion.swing(part) * (1 - part * .4);
            lie();
        });
    }

    /** Everything at its place: the bar on its way in or at its end, the band as high as it is woven, its last thread. */
    private void lie() {
        double high = Math.round(BAND_HEIGHT * Motion.within(drawn));
        double top = ROOM + BAND_TOP + BAND_HEIGHT - high;
        bar.stage.shift(slide, lift);
        woven.shift(slide, lift);
        woven.cut(ROOM + slide, top + lift, WIDTH, high);
        crest.moveTo(crest.x, top - 20);
        crest.tint((int) (high > 0 && high < BAND_HEIGHT ? glow * 230 : 0) << 24 | 0xFFFFFF);
    }

    // ---- While the sound is off: it fades and comes back at another height, so that nothing burns into the panel. -------

    private void mark(boolean on) {
        if (marked == on) {
            return;
        }
        marked = on;
        int mine = ++markTurn;
        if (on) {
            if (mark == null) {
                mark = new GlassStage(context, "SDU mute", true, MARK_LEFT - ROOM, MARK_TOP - ROOM, MARK + ROOM * 2,
                        MARK + ROOM * 2);
                drop = new GlassStage.Mark[] {
                        mark.picture(mark.stage, "mute-body", 0, 0, MARK + ROOM * 2, MARK + ROOM * 2),
                        mark.picture(mark.stage, "mute-light", ROOM, ROOM, MARK, MARK),
                        mark.picture(mark.stage, "volume-off", ROOM + (MARK - 28) / 2.0, ROOM + (MARK - 28) / 2.0, 28, 28)};
                drop[0].tint(bodyTint);
                mark.stage.light(0);
            }
            come(mine);
            return;
        }
        if (mark != null) {
            GlassStage gone = mark;
            double from = gone.stage.light();
            Motion.run("mute", .15, part -> gone.stage.light(from * (1 - part)), () -> {
                if (mine == markTurn) {
                    gone.hide();
                    mark = null;
                }
            });
        }
    }

    private void come(int mine) {
        if (mine != markTurn) {
            return;
        }
        int next;
        do {
            next = MARK_TOP + chance.nextInt(MARK_BOTTOM - MARK_TOP);
        } while (Math.abs(next - markAt) < FAR_ENOUGH);
        markAt = next;
        mark.moveTo(MARK_LEFT - ROOM, next - ROOM);
        if (!mark.show()) {
            return;
        }
        // A drop that forms: glass first, the loudspeaker a moment later.
        Motion.time("mute", FADE, part -> {
            mark.stage.light(part * 1.8);
            double size = .6 + .4 * Motion.spring(Math.min(1, part * 1.25));
            drop[0].grow(size);
            drop[1].grow(size);
            drop[2].grow(.3 + .7 * Motion.spring(Motion.within(part * 1.4 - .4)));
        });
        main.postDelayed(() -> {
            if (mine == markTurn) {
                Motion.run("mute", FADE, part -> mark.stage.light(1 - part), () -> {
                    if (mine == markTurn) {
                        mark.hide();
                        come(mine);
                    }
                });
            }
        }, (long) (FADE * 1000) + STAY_MS);
    }
}
