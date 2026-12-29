package io.github.algnaas20.sdu;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.KeyEvent;

import java.io.IOException;

/**
 * A prayer begins: the same drop of glass at the corner as the other notices, over any app and over the idle card, and
 * the adhan with it. The film is asked to pause and goes on afterwards. Any key ends it. A goal comes in the same drop,
 * without a voice, and takes no key (GoalWatch). Main thread only.
 */
final class PrayerNotice {
    private static final int ROOM = 36;
    private static final int WIDTH = 600;
    private static final int HEIGHT = 148;
    private static final int EDGE = 60;
    private static final int BAND = 544;
    private static final int STAY_MS = 20_000;
    private static final int GOAL_MS = 12_000;
    private static final int WORDS_MS = 7_000;
    /** A key that was already on its way belongs to the film. */
    private static final int NOT_YET_MS = 900;

    private final Context context;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable leave = this::hide;
    private final Runnable follow = this::follow;
    private GlassStage glass;
    private GlassStage.Sheet woven;
    private GlassStage.Mark words;
    private String[] said;
    private int bodyTint = 0xE6FFFFFF;
    private long since;
    private boolean goal;
    private MediaPlayer player;
    private boolean plays;
    private AudioFocusRequest focus;

    PrayerNotice(Context context) {
        this.context = context;
    }

    void bodyTint(int argb) {
        bodyTint = argb;
    }

    boolean shown() {
        return glass != null;
    }

    /** row: how many other notices stand at the corner already. */
    void show(PrayerWatch.Moment moment, int row) {
        if (moment.goal && glass != null && !goal) {
            // A goal does not take the place of a prayer.
            return;
        }
        hide();
        goal = moment.goal;
        boolean rightToLeft = context.getResources().getConfiguration().getLayoutDirection()
                == android.view.View.LAYOUT_DIRECTION_RTL;
        glass = new GlassStage(context, "SDU prayer", rightToLeft, 1920 - EDGE - WIDTH - ROOM,
                EDGE - ROOM + row * (HEIGHT + 24), WIDTH + ROOM * 2, HEIGHT + ROOM * 2);
        GlassStage.Sheet stage = glass.stage;
        double end = ROOM + WIDTH - 28;
        stage.light(0);
        glass.picture(stage, "away-body", 0, 0, WIDTH + ROOM * 2, HEIGHT + ROOM * 2).tint(bodyTint);
        glass.picture(stage, "away-light", ROOM, ROOM, WIDTH, HEIGHT);
        glass.picture(stage, "tile", end - 68, ROOM + 22, 68, 68);
        glass.picture(stage, goal ? "icon-trophy" : "icon-prayer", end - 52, ROOM + 38, 36, 36);
        glass.line(stage, goal ? moment.title : moment.title + " " + moment.name, end - 88, ROOM + 40, 30, GlassStage.CREAM, 340, true,
                GlassStage.Side.START);
        words = glass.line(stage, moment.by.isEmpty() ? moment.stop : moment.by, end - 88, ROOM + 80, 21, GlassStage.SOFT, 340);
        said = new String[] {moment.stop, moment.by};
        turnWords(1);
        glass.line(stage, moment.time, ROOM + 78, ROOM + 58, 32, GlassStage.GOLD, 150, false, GlassStage.Side.MIDDLE);
        glass.picture(stage, "away-weave-dim", ROOM + 28, ROOM + 110, BAND, 20);
        woven = glass.sheet(stage);
        glass.picture(woven, "away-weave", ROOM + 28, ROOM + 110, BAND, 20);
        weave(goal ? 1 : 0);
        since = SystemClock.uptimeMillis();
        if (glass.show()) {
            GlassStage shown = glass;
            Motion.run(shown.fade, .3, shown.stage::light);
        }
        main.postDelayed(leave, goal ? GOAL_MS : STAY_MS);
        if (moment.sound != null) {
            play(moment.sound, moment.volume);
        }
    }

    /** One line for two things: whose voice it is, and that any key ends it. */
    private void turnWords(int next) {
        GlassStage mine = glass;
        if (!said[1].isEmpty()) {
            main.postDelayed(() -> {
                if (glass == mine) {
                    glass.write(words, said[(next + 1) % 2], ROOM + WIDTH - 28 - 88, ROOM + 80, 340, GlassStage.Side.START);
                    turnWords(next + 1);
                }
            }, WORDS_MS);
        }
    }

    private void weave(double part) {
        double wide = Math.round(BAND * part);
        woven.cut(ROOM + 28 + BAND - wide, ROOM + 110, wide, 20);
    }

    // ---- The adhan --------------------------------------------------------------------------------------------------------

    private void play(String from, float volume) {
        AudioAttributes voice = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build();
        MediaPlayer next = new MediaPlayer();
        player = next;
        try {
            next.setAudioAttributes(voice);
            next.setDataSource(from);
            next.setVolume(volume, volume);
            next.setOnCompletionListener(done -> hide());
            next.setOnErrorListener((broken, what, extra) -> {
                // Its words stay for their usual time.
                quiet();
                return true;
            });
            next.setOnPreparedListener(ready -> {
                if (player != ready) {
                    return;
                }
                // The film pauses while somebody else has the sound, and goes on by itself when it is given back.
                focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT).setAudioAttributes(voice)
                        .setOnAudioFocusChangeListener(change -> {
                            if (change == AudioManager.AUDIOFOCUS_LOSS) {
                                hide();
                            }
                        }, main).build();
                context.getSystemService(AudioManager.class).requestAudioFocus(focus);
                main.removeCallbacks(leave);
                plays = true;
                ready.start();
                follow();
            });
            next.prepareAsync();
        } catch (IOException | IllegalStateException | IllegalArgumentException broken) {
            android.util.Log.w("SDU", "Adhan: " + broken);
            quiet();
        }
    }

    private void follow() {
        if (plays && player != null && glass != null) {
            int whole = player.getDuration();
            weave(whole > 0 ? Math.min(1, player.getCurrentPosition() / (double) whole) : 0);
            main.postDelayed(follow, 500);
        }
    }

    private void quiet() {
        main.removeCallbacks(follow);
        if (player != null) {
            MediaPlayer gone = player;
            player = null;
            gone.release();
        }
        if (plays) {
            plays = false;
            main.postDelayed(leave, 2_000);
        }
        if (focus != null) {
            context.getSystemService(AudioManager.class).abandonAudioFocusRequest(focus);
            focus = null;
        }
    }

    // ---- The remote -------------------------------------------------------------------------------------------------------

    boolean takes(int code) {
        if (glass == null || goal || SystemClock.uptimeMillis() - since < NOT_YET_MS) {
            return false;
        }
        switch (code) {
            case KeyEvent.KEYCODE_BACK:
            case KeyEvent.KEYCODE_ESCAPE:
            case KeyEvent.KEYCODE_ENTER:
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_DPAD_UP:
            case KeyEvent.KEYCODE_DPAD_DOWN:
            case KeyEvent.KEYCODE_DPAD_LEFT:
            case KeyEvent.KEYCODE_DPAD_RIGHT:
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
            case KeyEvent.KEYCODE_MEDIA_PLAY:
            case KeyEvent.KEYCODE_MEDIA_PAUSE:
            case KeyEvent.KEYCODE_MEDIA_STOP:
                return true;
            default:
                return false;
        }
    }

    void hide() {
        quiet();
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
