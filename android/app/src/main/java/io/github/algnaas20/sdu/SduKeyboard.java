package io.github.algnaas20.sdu;

import android.graphics.Region;
import android.graphics.drawable.ColorDrawable;
import android.inputmethodservice.InputMethodService;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.os.SystemClock;
import android.text.InputType;
import android.view.KeyEvent;
import android.view.View;
import android.view.Window;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;

import java.util.HashSet;
import java.util.Set;
import java.util.function.Consumer;

/**
 * SDU's keyboard for every app that uses the TV's own ({@link GlassKeys} draws it). What is written goes straight to the
 * app; only whole words from ordinary fields are kept, on this TV, to offer them again.
 */
public final class SduKeyboard extends InputMethodService implements GlassKeys.Field {
    /** Whoever still has the field after so long keeps it. */
    private static final int STAYS_MS = 260;

    private final Handler main = new Handler(Looper.getMainLooper());
    private HandlerThread aside;
    private Handler app;
    private GlassKeys keys;
    /** The keys of the remote that went down here. */
    private final Set<Integer> taken = new HashSet<>();
    private boolean secret;
    /** A field of a web page: it may show a password openly and not say so, so nothing of it is kept. */
    private boolean web;

    private static String system(android.content.Context context) {
        return context.getResources().getConfiguration().getLocales().get(0).getLanguage();
    }

    @Override
    public void onCreate() {
        super.onCreate();
        aside = new HandlerThread("sdu-keyboard");
        aside.start();
        app = new Handler(aside.getLooper());
        Window window = getWindow().getWindow();
        if (window != null) {
            window.setBackgroundDrawable(new ColorDrawable(0));
        }
    }

    @Override
    public void onDestroy() {
        aside.quitSafely();
        super.onDestroy();
    }

    @Override
    public View onCreateInputView() {
        keys = new GlassKeys(this, this);
        return keys.view();
    }

    /** The remote counts as a keyboard on some TVs, and Android would then keep this one hidden. */
    @Override
    public boolean onEvaluateInputViewShown() {
        super.onEvaluateInputViewShown();
        return true;
    }

    @Override
    public boolean onEvaluateFullscreenMode() {
        return false;
    }

    @Override
    public void onStartInputView(EditorInfo info, boolean restarting) {
        super.onStartInputView(info, restarting);
        int kind = info.inputType & InputType.TYPE_MASK_CLASS;
        int form = info.inputType & InputType.TYPE_MASK_VARIATION;
        boolean text = kind == InputType.TYPE_CLASS_TEXT;
        boolean password = text && (form == InputType.TYPE_TEXT_VARIATION_PASSWORD
                || form == InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
                || form == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD)
                || kind == InputType.TYPE_CLASS_NUMBER && form == InputType.TYPE_NUMBER_VARIATION_PASSWORD;
        boolean latin = password || text && (form == InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
                || form == InputType.TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS || form == InputType.TYPE_TEXT_VARIATION_URI);
        secret = latin || !text || (info.inputType & InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS) != 0
                || (info.imeOptions & EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING) != 0;
        web = text && form == InputType.TYPE_TEXT_VARIATION_WEB_EDIT_TEXT;
        String before = getSharedPreferences("sdu-keyboard", MODE_PRIVATE).getString("language", system(this));
        String language = latin || !text ? "en" : "ar".equals(before) ? "ar" : "en";
        keys.bodyTint(GlassChoice.read(this).bodyTint());
        keys.scene(SettingsSkin.behind());
        keys.start(language, !text && kind != 0, says(info, "ar".equals(system(this)) ? "ar" : "en"), secret);
    }

    /** What the last key does in this field. */
    private String says(EditorInfo info, String tongue) {
        if (info.actionLabel != null && info.actionLabel.length() > 0) {
            return info.actionLabel.toString();
        }
        switch (info.imeOptions & EditorInfo.IME_MASK_ACTION) {
            case EditorInfo.IME_ACTION_SEARCH: return keys.done("search", tongue);
            case EditorInfo.IME_ACTION_GO: return keys.done("go", tongue);
            case EditorInfo.IME_ACTION_NEXT: return keys.done("next", tongue);
            case EditorInfo.IME_ACTION_SEND: return keys.done("send", tongue);
            default: return keys.done("done", tongue);
        }
    }

    @Override
    public void onFinishInputView(boolean finishing) {
        if (keys != null) {
            keys.rest();
            getSharedPreferences("sdu-keyboard", MODE_PRIVATE).edit()
                    .putString("language", secret ? getSharedPreferences("sdu-keyboard", MODE_PRIVATE)
                            .getString("language", system(this)) : keys.language()).apply();
        }
        super.onFinishInputView(finishing);
    }

    @Override
    public void onComputeInsets(Insets out) {
        super.onComputeInsets(out);
        View view = keys == null ? null : keys.view();
        if (view != null && view.isShown()) {
            int[] place = new int[2];
            view.getLocationInWindow(place);
            out.contentTopInsets = place[1];
            out.visibleTopInsets = place[1];
            out.touchableInsets = Insets.TOUCHABLE_INSETS_REGION;
            out.touchableRegion.set(new Region(place[0], place[1], place[0] + view.getWidth(), place[1] + view.getHeight()));
        }
    }

    @Override
    public boolean onKeyDown(int code, KeyEvent event) {
        if (keys != null && isInputViewShown()) {
            if (code == KeyEvent.KEYCODE_BACK && keys.back() || keys.down(code, event.getRepeatCount())) {
                taken.add(code);
                return true;
            }
        }
        return super.onKeyDown(code, event);
    }

    @Override
    public boolean onKeyUp(int code, KeyEvent event) {
        // The OK that opened the field went down in the app: it has to hear it come up, or it takes the key for held and
        // does not hear the next one, which is "done".
        return taken.remove(code) && (keys == null || !isInputViewShown() || keys.up(code)) || super.onKeyUp(code, event);
    }

    // ---- What is being written in ---------------------------------------------------------------------------------------------

    /** Everything the app is told or asked goes here, one after the other: some answer only after a while (a page above all). */
    private void tell(Consumer<InputConnection> what) {
        InputConnection field = getCurrentInputConnection();
        if (field != null) {
            app.post(() -> what.accept(field));
        }
    }

    private static String word(InputConnection field, int most) {
        CharSequence before = field.getTextBeforeCursor(most, 0);
        int from = before == null ? 0 : before.length();
        while (from > 0 && !Character.isWhitespace(before.charAt(from - 1))) {
            from--;
        }
        return before == null ? "" : before.subSequence(from, before.length()).toString();
    }

    @Override
    public void type(String text) {
        tell(field -> field.commitText(text, 1));
    }

    @Override
    public void erase() {
        tell(field -> {
            CharSequence chosen = field.getSelectedText(0);
            if (chosen != null && chosen.length() > 0) {
                field.commitText("", 1);
                return;
            }
            CharSequence before = field.getTextBeforeCursor(2, 0);
            if (before == null || before.length() == 0) {
                // A field that tells nothing about itself still understands the key.
                long now = SystemClock.uptimeMillis();
                field.sendKeyEvent(new KeyEvent(now, now, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_DEL, 0));
                field.sendKeyEvent(new KeyEvent(now, now, KeyEvent.ACTION_UP, KeyEvent.KEYCODE_DEL, 0));
                return;
            }
            boolean pair = before.length() == 2 && Character.isSurrogatePair(before.charAt(0), before.charAt(1));
            field.deleteSurroundingText(pair ? 2 : 1, 0);
        });
    }

    @Override
    public void eraseWord() {
        tell(field -> {
            CharSequence before = field.getTextBeforeCursor(64, 0);
            if (before == null || before.length() == 0) {
                return;
            }
            int from = before.length();
            while (from > 0 && Character.isWhitespace(before.charAt(from - 1))) {
                from--;
            }
            while (from > 0 && !Character.isWhitespace(before.charAt(from - 1))) {
                from--;
            }
            field.deleteSurroundingText(before.length() - from, 0);
        });
    }

    @Override
    public void begun(Consumer<String> told) {
        tell(field -> told.accept(word(field, 32)));
    }

    @Override
    public void complete(String word) {
        tell(field -> {
            field.beginBatchEdit();
            field.deleteSurroundingText(word(field, 32).length(), 0);
            field.commitText(word + " ", 1);
            field.endBatchEdit();
        });
    }

    @Override
    public void done() {
        EditorInfo info = getCurrentInputEditorInfo();
        int action = info == null || (info.imeOptions & EditorInfo.IME_FLAG_NO_ENTER_ACTION) != 0 ? EditorInfo.IME_ACTION_NONE
                : info.imeOptions & EditorInfo.IME_MASK_ACTION;
        boolean kept = !web && !secret;
        int mine = keys.came();
        // Gone before the app has understood: its answer may take a moment.
        keys.leave();
        tell(field -> {
            CharSequence written = kept ? field.getTextBeforeCursor(200, 0) : null;
            if (written != null) {
                keys.finished(written.toString());
            }
            if (action != EditorInfo.IME_ACTION_NONE) {
                field.performEditorAction(action);
            }
        });
        main.postDelayed(() -> {
            if (keys == null || keys.came() != mine || !isInputViewShown()) {
                return;
            }
            if (action == EditorInfo.IME_ACTION_SEND || action == EditorInfo.IME_ACTION_NEXT) {
                keys.stay();
            } else {
                requestHideSelf(0);
            }
        }, action == EditorInfo.IME_ACTION_NONE ? 0 : STAYS_MS);
    }
}
