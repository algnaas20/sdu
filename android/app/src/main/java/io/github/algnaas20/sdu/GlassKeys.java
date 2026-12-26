package io.github.algnaas20.sdu;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.view.KeyEvent;
import android.view.View;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.function.Consumer;

/**
 * The keyboard in SDU's glass, laid out like the one on a phone, with the figures always above the letters. Made for the
 * remote: the arrows walk, a row goes on at its other end, OK writes, a long OK offers the other forms of a letter, and
 * the channel key rubs out and leaves a space from wherever one stands. The same keys as in the launcher
 * (launcher/src/shared/keyboard); {@link SduKeyboard} is what Android knows of it.
 */
final class GlassKeys {
    /** What is being written in. */
    interface Field {
        void type(String text);

        void erase();

        /** The word before the cursor, and the space behind it. */
        void eraseWord();

        /** In place of the word that was begun. */
        void complete(String word);

        /** The word that was begun, straight before the cursor; told on another thread once the app has answered. */
        void begun(Consumer<String> told);

        void done();
    }

    static final int HEIGHT = 380;
    private static final int LEFT = 450;
    private static final int TOP = 30;
    private static final int WIDE = 1020;
    private static final int HIGH = 326;
    private static final int EDGE = 20;
    private static final int GAP = 6;
    private static final int COLUMNS = 11;
    /** Another form of a letter, as wide as this. */
    private static final int FORM = 66;
    private static final double COLUMN = (WIDE - EDGE * 2 + GAP) / (double) COLUMNS;
    private static final int[] ROW_Y = {38, 76, 124, 178, 232, 286};
    private static final int[] ROW_HIGH = {34, 42, 48, 48, 48, 52};
    private static final int HOLD_MS = 420;
    private static final int WALK_MS = 85;
    private static final int RUB_MS = 380;
    private static final int RUB_AGAIN_MS = 85;
    /** So many letters one after the other, then whole words. */
    private static final int RUB_WORDS = 12;
    private static final int KEY = 0x14FFF1DC;
    private static final int KEY_STRONG = 0x26FFF1DC;

    private static final class Key {
        String says = "";
        double x;
        double y;
        double wide;
        double high;
        int row;
        GlassStage.Mark plate;
        GlassStage.Mark face;

        double middle() {
            return x + wide / 2;
        }
    }

    private final Context context;
    private final Field field;
    private final KeyboardWords words;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final GlassStage glass;
    private final GlassStage.Sheet behind;
    private final GlassStage.Sheet panel;
    private final GlassStage.Sheet letters;
    private final GlassStage.Sheet over;
    private final GlassStage.Mark body;
    private final GlassStage.Mark ground;
    private final GlassStage.Mark ring;
    private final List<Key> keys = new ArrayList<>();
    private JSONObject layouts = new JSONObject();
    private String language = "ar";
    private boolean signs;
    private boolean capital;
    private volatile boolean quiet;
    private String done = "";
    private Key at;
    private final double[] lies = new double[4];
    private boolean pressed;
    private int turn;
    private int walking;
    private int walks;
    private int asked;
    private int came;

    private GlassStage.Sheet choices;
    private String offered = "";
    private int choice;
    private GlassStage.Mark choiceLight;
    private double choicesAt;

    static byte[] all(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] part = new byte[8192];
        for (int count = in.read(part); count > 0; count = in.read(part)) {
            out.write(part, 0, count);
        }
        return out.toByteArray();
    }

    GlassKeys(Context context, Field field) {
        this.context = context;
        this.field = field;
        words = new KeyboardWords(context);
        try (InputStream in = context.getAssets().open("glass/keyboard/layouts.json")) {
            layouts = new JSONObject(new String(all(in), StandardCharsets.UTF_8));
        } catch (IOException | JSONException never) {
            throw new IllegalStateException("The keyboard has no keys", never);
        }
        // The keys lie as on a phone in every language, so nothing here is mirrored.
        glass = new GlassStage(context, 1920, HEIGHT);
        behind = sheet(glass.stage);
        panel = sheet(glass.stage);
        letters = sheet(panel);
        over = sheet(panel);
        body = glass.placed(panel, "list-body", LEFT - 36, TOP - 36, WIDE + 72, HIGH + 72, 90);
        glass.placed(panel, "list-light", LEFT, TOP, WIDE, HIGH, 60);
        ground = glass.plate(panel, 0, 0, 100, 60, 20, 0x40FFFFFF);
        ring = glass.placed(over, "ring-row", 0, 0, 104, 104, 38);
    }

    private GlassStage.Sheet sheet(GlassStage.Sheet in) {
        GlassStage.Sheet sheet = glass.sheet(in);
        sheet.cut(0, 0, 1920, HEIGHT);
        return sheet;
    }

    View view() {
        return glass.view();
    }

    String language() {
        return language;
    }

    void bodyTint(int argb) {
        body.tint(argb);
    }

    /** Over a page of the TV's own that SDU draws anew: Turaif goes on behind the keys. */
    void scene(String phase) {
        behind.clear();
        if (!phase.isEmpty()) {
            glass.scene(behind, phase);
            behind.shift(0, HEIGHT - 1080);
        }
    }

    /** A field was chosen: its language, whether it starts with figures, what its last key says, and whether it is secret. */
    void start(String wanted, boolean figures, String doneSays, boolean secret) {
        language = wanted;
        signs = false;
        capital = false;
        quiet = secret;
        done = doneSays;
        closeChoices();
        lay();
        stand(figures ? find("5") : find(language.equals("ar") ? "ا" : "g"), true);
        came++;
        Motion.time("keys", .2, part -> {
            panel.light(part * 2);
            panel.shift(0, 50 * (1 - Motion.spring(part)));
            letters.shift(0, panel.offsetY);
            over.shift(0, panel.offsetY);
        });
    }

    /** Any thread. */
    void finished(String text) {
        if (!quiet) {
            words.learn(text);
        }
    }

    /** He is done: the glass goes at once, whatever the app still has to do. */
    void leave() {
        Motion.run("keys", .09, part -> panel.light(1 - part));
    }

    /** The field stays and wants more. */
    void stay() {
        Motion.run("keys", .12, panel::light);
    }

    /** How often a field was begun. */
    int came() {
        return came;
    }

    // ---- The keys ---------------------------------------------------------------------------------------------------------

    private void lay() {
        letters.clear();
        keys.clear();
        try {
            JSONArray rows = layouts.getJSONObject("languages").getJSONArray(signs ? "signs" : language);
            for (int row = 0; row < rows.length(); row++) {
                JSONArray line = rows.getJSONArray(row);
                for (int column = 0; column < line.length(); column++) {
                    add(line.getString(column), row + 1, column, 1);
                }
            }
            JSONArray foot = layouts.getJSONArray("foot");
            double column = 0;
            for (int index = 0; index < foot.length(); index++) {
                String says = foot.getString(index);
                double wide = layouts.getJSONObject("wide").optDouble(says, 1);
                add(says, 5, column, wide);
                column += wide;
            }
        } catch (JSONException never) {
            throw new IllegalStateException(never);
        }
        suggest();
    }

    private Key add(String says, int row, double column, double wide) {
        Key key = new Key();
        key.says = says;
        key.row = row;
        key.x = LEFT + EDGE + column * COLUMN;
        key.y = ROW_Y[row];
        key.wide = wide * COLUMN - GAP;
        key.high = ROW_HIGH[row];
        boolean word = says.length() > 1;
        if (row > 0) {
            boolean gold = says.equals("done") || says.equals("shift") && capital || says.equals("signs") && signs;
            key.plate = glass.plate(letters, key.x, key.y, key.wide, key.high, 18,
                    gold ? 0xFFEDBE80 : word || row == 1 ? KEY_STRONG : KEY);
        }
        key.face = face(key);
        keys.add(key);
        return key;
    }

    private GlassStage.Mark face(Key key) {
        double middle = key.y + key.high / 2;
        switch (key.says) {
            case "del":
            case "shift":
                GlassStage.Mark icon = glass.placed(letters, key.says.equals("shift") ? "icon-key-shift"
                        : language.equals("ar") && !signs ? "icon-key-delete-rtl" : "icon-key-delete",
                        key.middle() - 14, middle - 14, 28, 28, 0);
                if (key.says.equals("shift") && capital) {
                    icon.tint(0xFF2A1510);
                }
                return icon;
            case "signs": return write(key, name(signs ? "letters" : "signs"), 20, signs);
            case "language": return write(key, name("language"), 20, false);
            case "space": return write(key, name("space"), 20, false);
            case "done": return write(key, done, 21, true);
            default: return write(key, capital ? key.says.toUpperCase(Locale.ROOT) : key.says, key.row == 1 ? 24 : 27, false);
        }
    }

    private String name(String key) {
        return layouts.optJSONObject("names").optJSONObject(key).optString(language);
    }

    /** What the last key says for what it does: done, search, go, next, send. */
    String done(String does, String tongue) {
        return layouts.optJSONObject("done").optJSONObject(does).optString(tongue);
    }

    private GlassStage.Mark write(Key key, String text, float size, boolean dark) {
        return glass.line(letters, text, key.middle(), key.y + key.high / 2, size, dark ? 0xFF2A1510 : GlassStage.CREAM,
                key.wide - 8, false, GlassStage.Side.MIDDLE);
    }

    private Key find(String says) {
        for (Key key : keys) {
            if (key.says.equals(says)) {
                return key;
            }
        }
        return keys.get(0);
    }

    /** Three words above the keys, for the one that was begun. The app is asked aside: a slow one never holds the keys. */
    private void suggest() {
        int mine = ++asked;
        if (quiet) {
            offerWords(new ArrayList<>());
            return;
        }
        field.begun(begun -> {
            List<String> found = words.suggest(begun);
            main.post(() -> {
                if (mine == asked) {
                    offerWords(found);
                }
            });
        });
    }

    private void offerWords(List<String> found) {
        List<Key> before = new ArrayList<>();
        for (Key key : keys) {
            if (key.row == 0) {
                before.add(key);
            }
        }
        boolean same = before.size() == found.size();
        for (int index = 0; same && index < found.size(); index++) {
            same = before.get(index).says.equals(found.get(index));
        }
        if (same) {
            return;
        }
        for (Key key : before) {
            key.face.delete();
            keys.remove(key);
        }
        double wide = COLUMNS / 3.0;
        boolean leftward = language.equals("ar");
        for (int index = 0; index < found.size(); index++) {
            Key key = new Key();
            key.says = found.get(index);
            key.row = 0;
            key.x = LEFT + EDGE + (leftward ? 2 - index : index) * wide * COLUMN;
            key.y = ROW_Y[0];
            key.wide = wide * COLUMN - GAP;
            key.high = ROW_HIGH[0];
            key.face = glass.line(letters, key.says, key.middle(), key.y + 17, 21, GlassStage.GOLD, key.wide - 20, false,
                    GlassStage.Side.MIDDLE);
            keys.add(key);
        }
        if (at != null && at.row == 0) {
            stand(find(language.equals("ar") ? "ا" : "g"), false);
        }
    }

    // ---- The remote -------------------------------------------------------------------------------------------------------

    private void stand(Key key, boolean jump) {
        at = key;
        double[] from = lies.clone();
        double[] goal = {key.x, key.y, key.wide, key.high};
        java.util.function.DoubleConsumer put = part -> {
            for (int index = 0; index < 4; index++) {
                lies[index] = from[index] + (goal[index] - from[index]) * part;
            }
            ground.resize(lies[2], lies[3]);
            ground.moveTo(lies[0], lies[1]);
            ring.resize(lies[2] + 32, lies[3] + 32);
            ring.moveTo(lies[0] - 16, lies[1] - 16);
        };
        if (jump || from[2] == 0) {
            Motion.stop("keys-ring");
            put.accept(1);
        } else {
            Motion.run("keys-ring", .08, put);
        }
    }

    private void move(int across, int down) {
        if (choices != null) {
            if (across != 0) {
                choice = (choice + (language.equals("ar") && !signs ? -across : across) + offered.length()) % offered.length();
                light(false);
            } else {
                closeChoices();
            }
            return;
        }
        Key best = null;
        if (across != 0) {
            // The next in the row, and from its end on at the other one.
            Key first = null;
            for (Key key : keys) {
                if (key.row != at.row || key == at) {
                    continue;
                }
                if ((key.x - at.x) * across > 0 && (best == null || Math.abs(key.x - at.x) < Math.abs(best.x - at.x))) {
                    best = key;
                }
                if (first == null || (key.x - first.x) * across < 0) {
                    first = key;
                }
            }
            best = best == null ? first : best;
        } else {
            int row = at.row + down;
            for (Key key : keys) {
                if (key.row == row
                        && (best == null || Math.abs(key.middle() - at.middle()) < Math.abs(best.middle() - at.middle()))) {
                    best = key;
                }
            }
        }
        if (best != null) {
            stand(best, false);
        }
    }

    /** True for a key of the remote that is the keyboard's. */
    boolean down(int code, int repeat) {
        // Not every TV repeats a held key for a keyboard, so it is done here, and the TV's own repeats are left out.
        switch (code) {
            case KeyEvent.KEYCODE_DPAD_LEFT: walk(code, -1, 0, repeat); return true;
            case KeyEvent.KEYCODE_DPAD_RIGHT: walk(code, 1, 0, repeat); return true;
            case KeyEvent.KEYCODE_DPAD_UP: walk(code, 0, -1, repeat); return true;
            case KeyEvent.KEYCODE_DPAD_DOWN: walk(code, 0, 1, repeat); return true;
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_ENTER:
            case KeyEvent.KEYCODE_NUMPAD_ENTER:
                if (repeat == 0) {
                    press();
                }
                return true;
            case KeyEvent.KEYCODE_CHANNEL_DOWN:
                if (repeat == 0) {
                    pressed = true;
                    rubOn(++turn, 0);
                }
                return true;
            case KeyEvent.KEYCODE_CHANNEL_UP:
                if (repeat == 0) {
                    type(" ");
                }
                return true;
            default:
                return false;
        }
    }

    boolean up(int code) {
        switch (code) {
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_ENTER:
            case KeyEvent.KEYCODE_NUMPAD_ENTER:
                release();
                return true;
            case KeyEvent.KEYCODE_CHANNEL_DOWN:
                pressed = false;
                turn++;
                return true;
            case KeyEvent.KEYCODE_DPAD_LEFT:
            case KeyEvent.KEYCODE_DPAD_RIGHT:
            case KeyEvent.KEYCODE_DPAD_UP:
            case KeyEvent.KEYCODE_DPAD_DOWN:
                if (walking == code) {
                    walking = 0;
                }
                return true;
            case KeyEvent.KEYCODE_CHANNEL_UP:
                return true;
            default:
                return false;
        }
    }

    private void walk(int code, int across, int down, int repeat) {
        if (repeat == 0) {
            walking = code;
            int mine = ++walks;
            move(across, down);
            main.postDelayed(() -> walkOn(code, across, down, mine, 1), HOLD_MS);
        }
    }

    private void walkOn(int code, int across, int down, int mine, int times) {
        if (walking == code && mine == walks && times < 200) {
            move(across, down);
            main.postDelayed(() -> walkOn(code, across, down, mine, times + 1), WALK_MS);
        }
    }

    /** Back closes the forms of a letter first. */
    boolean back() {
        if (choices == null) {
            return false;
        }
        closeChoices();
        return true;
    }

    void rest() {
        turn++;
        walking = 0;
        pressed = false;
        closeChoices();
    }

    private String forms(Key key) {
        if (key.row == 0 || key.says.length() > 1) {
            return "";
        }
        JSONObject more = layouts.optJSONObject("more");
        String forms = more == null ? "" : more.optString(key.says);
        // A long press on a Latin letter writes it large, with its accents beside it.
        char letter = key.says.charAt(0);
        String large = letter >= 'a' && letter <= 'z' && !capital ? key.says.toUpperCase(Locale.ROOT) : "";
        return large + (capital ? forms.toUpperCase(Locale.ROOT) : forms);
    }

    private void press() {
        if (choices != null) {
            String form = offered.substring(choice, choice + 1);
            closeChoices();
            type(form);
            return;
        }
        Key key = at;
        dip(key);
        int mine = ++turn;
        pressed = true;
        if (key.says.equals("del") && key.row > 0) {
            rubOn(mine, 0);
            return;
        }
        String forms = forms(key);
        if (forms.isEmpty()) {
            pressed = false;
            does(key);
            return;
        }
        main.postDelayed(() -> {
            if (mine == turn && pressed) {
                pressed = false;
                offer(key, forms);
            }
        }, HOLD_MS);
    }

    /** A letter with other forms is written when the key comes up: until then it may still become a long press. */
    private void release() {
        if (pressed && !(at.says.equals("del") && at.row > 0)) {
            pressed = false;
            turn++;
            does(at);
            return;
        }
        pressed = false;
        turn++;
    }

    private void rubOn(int mine, int times) {
        if (mine != turn || !pressed) {
            return;
        }
        rub(times);
        main.postDelayed(() -> rubOn(mine, times + 1), times == 0 ? RUB_MS : RUB_AGAIN_MS * (times > RUB_WORDS ? 3 : 1));
    }

    private void rub(int times) {
        if (times > RUB_WORDS) {
            field.eraseWord();
        } else {
            field.erase();
        }
        suggest();
    }

    private void type(String text) {
        field.type(text);
        suggest();
    }

    private void does(Key key) {
        if (key.row == 0) {
            field.complete(key.says);
            suggest();
            return;
        }
        switch (key.says) {
            case "shift":
                capital = !capital;
                change("shift");
                return;
            case "signs":
                signs = !signs;
                capital = false;
                change("signs");
                return;
            case "language":
                language = language.equals("ar") ? "en" : "ar";
                signs = false;
                capital = false;
                change("language");
                return;
            case "space": type(" "); return;
            case "done": field.done(); return;
            default:
                type(capital ? key.says.toUpperCase(Locale.ROOT) : key.says);
                if (capital) {
                    // One large letter, as on a phone.
                    capital = false;
                    change(key.says);
                }
        }
    }

    /** Other letters on the same keys: they come up in place while the glass stands still. */
    private void change(String stay) {
        lay();
        stand(find(stay), true);
        Motion.run("keys-change", .18, letters::light);
    }

    private void dip(Key key) {
        GlassStage.Mark plate = key.plate;
        GlassStage.Mark face = key.face;
        Motion.time("keys-dip", .2, part -> {
            double given = 1 - .16 * Motion.swing(part);
            if (plate != null) {
                plate.grow(given);
            }
            face.grow(given);
        });
    }

    // ---- The other forms of a letter, above it ------------------------------------------------------------------------------

    private void offer(Key key, String forms) {
        offered = forms;
        choice = 0;
        double wide = FORM;
        double all = forms.length() * wide + 20;
        choicesAt = Math.max(LEFT + 8, Math.min(LEFT + WIDE - all - 8, key.middle() - all / 2));
        double y = key.y - 74;
        choices = sheet(over);
        glass.plate(choices, choicesAt, y, all, 68, 22, 0xFF6A3A24);
        glass.placed(choices, "bubble", choicesAt, y, all, 68, 28);
        choiceLight = glass.plate(choices, 0, y + 8, wide - 6, 52, 16, 0xFFEDBE80);
        for (int index = 0; index < forms.length(); index++) {
            glass.line(choices, forms.substring(index, index + 1), form(index) + wide / 2 - 3, y + 34, 28, GlassStage.CREAM, wide,
                    false, GlassStage.Side.MIDDLE);
        }
        light(true);
        GlassStage.Sheet shown = choices;
        Motion.run("keys-forms", .14, part -> {
            shown.light(part);
            shown.shift(0, 14 * (1 - part) + panel.offsetY);
        });
    }

    private double form(int index) {
        int place = language.equals("ar") && !signs ? offered.length() - 1 - index : index;
        return choicesAt + 13 + place * FORM;
    }

    private void light(boolean jump) {
        double from = choiceLight.x;
        double to = form(choice);
        if (jump) {
            choiceLight.moveTo(to, choiceLight.y);
        } else {
            Motion.run("keys-form", .12, part -> choiceLight.moveTo(from + (to - from) * part, choiceLight.y));
        }
        // The words lie on the light: dark on gold.
        for (int index = 0; index < offered.length(); index++) {
            choices.marks.get(3 + index).tint(index == choice ? 0xFF2A1510 : GlassStage.CREAM);
        }
    }

    private void closeChoices() {
        if (choices != null) {
            choices.delete();
            choices = null;
        }
    }
}
