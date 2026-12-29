package io.github.algnaas20.sdu;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import java.io.IOException;
import java.util.function.Consumer;

/**
 * Plays a radio stream for Home. The page cannot do it alone: under the idle card Android's browser falls silent after
 * some seconds (seen on the G05). Whoever else wants the sound gets it, the adhan for as long as it lasts. Main thread.
 */
final class Radio {
    private final Context context;
    /** "playing", "stuck" or "broken" (shared/ownTiles/radioPlayer.ts). */
    private final Consumer<String> tell;
    private final Handler main = new Handler(Looper.getMainLooper());
    private MediaPlayer player;
    private AudioFocusRequest focus;
    private boolean muted;
    private boolean quiet;

    Radio(Context context, Consumer<String> tell) {
        this.context = context;
        this.tell = tell;
    }

    void play(String url) {
        stop();
        if (!url.startsWith("https://")
                || !context.getSystemService(android.os.PowerManager.class).isInteractive()) {
            // Nobody hears it from a dark TV.
            return;
        }
        AudioAttributes voice = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build();
        MediaPlayer next = new MediaPlayer();
        player = next;
        try {
            next.setAudioAttributes(voice);
            next.setDataSource(url);
            next.setOnPreparedListener(ready -> {
                if (player == ready) {
                    listen(voice);
                    volume();
                    ready.start();
                    tell.accept("playing");
                }
            });
            next.setOnInfoListener((which, what, extra) -> {
                if (player == which && what == MediaPlayer.MEDIA_INFO_BUFFERING_START) {
                    tell.accept("stuck");
                } else if (player == which && what == MediaPlayer.MEDIA_INFO_BUFFERING_END) {
                    tell.accept("playing");
                }
                return false;
            });
            next.setOnCompletionListener(this::broken);
            next.setOnErrorListener((which, what, extra) -> {
                Log.w("SDU", "Radio: " + what + " " + extra);
                broken(which);
                return true;
            });
            next.prepareAsync();
        } catch (IOException | IllegalStateException | IllegalArgumentException refused) {
            Log.w("SDU", "Radio: " + refused);
            broken(next);
        }
    }

    private void broken(MediaPlayer which) {
        if (player == which) {
            stop();
            tell.accept("broken");
        }
    }

    private void listen(AudioAttributes voice) {
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN).setAudioAttributes(voice)
                .setOnAudioFocusChangeListener(change -> {
                    quiet = change < 0;
                    volume();
                }, main).build();
        quiet = false;
        context.getSystemService(AudioManager.class).requestAudioFocus(focus);
    }

    private void volume() {
        if (player != null) {
            float loud = muted || quiet ? 0 : 1;
            player.setVolume(loud, loud);
        }
    }

    void mute(boolean on) {
        muted = on;
        volume();
    }

    void stop() {
        if (player != null) {
            MediaPlayer gone = player;
            player = null;
            gone.release();
        }
        if (focus != null) {
            context.getSystemService(AudioManager.class).abandonAudioFocusRequest(focus);
            focus = null;
        }
    }
}
