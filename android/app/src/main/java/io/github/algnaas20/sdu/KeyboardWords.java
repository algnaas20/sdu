package io.github.algnaas20.sdu;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Whole words to pick while he writes with the remote: what he wrote before, then the words people look for on a TV. They
 * stay on this TV, and nothing from a field for a password, an address or a number is ever kept.
 */
final class KeyboardWords {
    private static final int KEEP = 200;
    private static final String FILE = "keyboard-words";
    private final File file;
    private final List<String> own = new ArrayList<>();
    private final List<String> known = new ArrayList<>();
    /** Every word in the way it is looked for, worked out once. */
    private final Map<String, String> plains = new HashMap<>();

    KeyboardWords(Context context) {
        file = new File(context.getFilesDir(), FILE);
        try (InputStream in = context.getAssets().open("glass/keyboard/words.json")) {
            JSONObject words = new JSONObject(new String(GlassKeys.all(in), StandardCharsets.UTF_8));
            for (String language : new String[] {"ar", "en"}) {
                JSONArray list = words.getJSONArray(language);
                for (int index = 0; index < list.length(); index++) {
                    known.add(list.getString(index));
                }
            }
        } catch (IOException | JSONException missing) {
            // Then he writes them out.
        }
        try {
            if (file.isFile()) {
                own.addAll(Files.readAllLines(file.toPath()));
            }
        } catch (IOException unreadable) {
            // Starts anew.
        }
    }

    /** What he wrote goes with the keyboard when he turns it off. */
    static void forget(Context context) throws IOException {
        Files.deleteIfExists(new File(context.getFilesDir(), FILE).toPath());
    }

    /** Letters that are written one way and looked for another way count as the same. */
    static String plain(String text) {
        return text.toLowerCase(Locale.ROOT).replaceAll("[أإآ]", "ا").replace('ة', 'ه').replace('ى', 'ي');
    }

    synchronized List<String> suggest(String beginning) {
        String wanted = plain(beginning);
        LinkedHashSet<String> found = new LinkedHashSet<>();
        if (!wanted.isEmpty()) {
            for (List<String> words : List.of(own, known)) {
                for (String word : words) {
                    String plain = plains.computeIfAbsent(word, KeyboardWords::plain);
                    if (plain.startsWith(wanted) && !plain.equals(wanted)) {
                        found.add(word);
                    }
                    if (found.size() == 3) {
                        return new ArrayList<>(found);
                    }
                }
            }
        }
        return new ArrayList<>(found);
    }

    /** He finished with these words. */
    synchronized void learn(String text) {
        boolean more = false;
        for (String word : text.trim().split("\\s+")) {
            if (word.length() < 3 || word.length() > 24 || !word.chars().allMatch(Character::isLetter)) {
                continue;
            }
            own.remove(word);
            own.add(0, word);
            more = true;
        }
        if (!more) {
            return;
        }
        while (own.size() > KEEP) {
            own.remove(own.size() - 1);
        }
        try {
            Files.write(file.toPath(), own);
        } catch (IOException full) {
            // Known until the keyboard ends.
        }
    }
}
