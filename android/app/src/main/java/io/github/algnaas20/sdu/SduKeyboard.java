package io.github.algnaas20.sdu;

import android.graphics.Region;
import android.graphics.drawable.ColorDrawable;
import android.inputmethodservice.InputMethodService;
import android.text.InputType;
import android.view.KeyEvent;
import android.view.View;
import android.view.Window;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;

/**
 * SDU's keyboard for every app that uses the TV's own ({@link GlassKeys} draws it). What is written goes straight to the
 * app; only whole words from ordinary fields are kept, on this TV, to offer them again.
 */
public final class SduKeyboard extends InputMethodService implements GlassKeys.Field {
    private GlassKeys keys;
    private boolean secret;
    /** A field of a web page: it may show a password openly and not say so, so nothing of it is kept. */
    private boolean web;

    private static String system(android.content.Context context) {
        return context.getResources().getConfiguration().getLocales().get(0).getLanguage();
    }

    @Override
    public void onCreate() {
        super.onCreate();
        Window window = getWindow().getWindow();
        if (window != null) {
            window.setBackgroundDrawable(new ColorDrawable(0));
        }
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
                return true;
            }
        }
        return super.onKeyDown(code, event);
    }

    @Override
    public boolean onKeyUp(int code, KeyEvent event) {
        return keys != null && isInputViewShown() && keys.up(code) || super.onKeyUp(code, event);
    }

    // ---- What is being written in ---------------------------------------------------------------------------------------------

    @Override
    public void type(String text) {
        InputConnection field = getCurrentInputConnection();
        if (field != null) {
            field.commitText(text, 1);
        }
    }

    @Override
    public void erase() {
        InputConnection field = getCurrentInputConnection();
        if (field == null) {
            return;
        }
        CharSequence chosen = field.getSelectedText(0);
        if (chosen != null && chosen.length() > 0) {
            field.commitText("", 1);
            return;
        }
        CharSequence before = field.getTextBeforeCursor(2, 0);
        if (before == null || before.length() == 0) {
            // A field that tells nothing about itself still understands the key.
            sendDownUpKeyEvents(KeyEvent.KEYCODE_DEL);
            return;
        }
        boolean pair = before.length() == 2 && Character.isSurrogatePair(before.charAt(0), before.charAt(1));
        field.deleteSurroundingText(pair ? 2 : 1, 0);
    }

    @Override
    public void eraseWord() {
        InputConnection field = getCurrentInputConnection();
        CharSequence before = field == null ? null : field.getTextBeforeCursor(64, 0);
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
    }

    @Override
    public String begun() {
        InputConnection field = getCurrentInputConnection();
        CharSequence before = field == null ? null : field.getTextBeforeCursor(32, 0);
        if (before == null) {
            return "";
        }
        int from = before.length();
        while (from > 0 && !Character.isWhitespace(before.charAt(from - 1))) {
            from--;
        }
        return before.subSequence(from, before.length()).toString();
    }

    @Override
    public void complete(String begun, String word) {
        InputConnection field = getCurrentInputConnection();
        if (field != null) {
            field.beginBatchEdit();
            field.deleteSurroundingText(begun.length(), 0);
            field.commitText(word + " ", 1);
            field.endBatchEdit();
        }
    }

    @Override
    public void done() {
        InputConnection field = getCurrentInputConnection();
        CharSequence written = field == null ? null : field.getTextBeforeCursor(200, 0);
        if (written != null && !web) {
            keys.finished(written.toString());
        }
        if (!sendDefaultEditorAction(true)) {
            requestHideSelf(0);
        }
    }
}
