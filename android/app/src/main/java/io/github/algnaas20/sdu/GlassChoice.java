package io.github.algnaas20.sdu;

import android.content.Context;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;

/**
 * What the owner chose in SDU's settings for the remote's keys. Home writes it, {@link KeyService} reads it in a process
 * of its own: a small file, put in place in one move.
 */
final class GlassChoice {
    static final String FILE = "glass.json";

    /** The Settings and source keys open SDU's menu. */
    final boolean menu;
    final boolean volume;
    /** SDU's keyboard in the apps that use the TV's own (SduKeyboard). */
    final boolean keyboard;
    /** After how many hours without the remote the TV is turned off; 0 is never. */
    final int awayHours;
    /** How much of the picture the glass lets through, percent. */
    private final int clarity;

    private GlassChoice(JSONObject said) {
        menu = said.optBoolean("menu");
        volume = said.optBoolean("volume");
        keyboard = said.optBoolean("keyboard");
        awayHours = Math.max(0, Math.min(8, said.optInt("away")));
        clarity = said.optInt("clarity", 60);
    }

    boolean anything() {
        return menu || volume || awayHours > 0;
    }

    /** The brown body of the glass, as strong as on the Samsung (Screens.cs, BodyShare). */
    int bodyTint() {
        double share = Math.max(.6, Math.min(1, 1.17 - clarity * .0045));
        return (int) Math.round(share * 255) << 24 | 0xFFFFFF;
    }

    static GlassChoice read(Context context) {
        try {
            byte[] text = Files.readAllBytes(new File(context.getFilesDir(), FILE).toPath());
            return new GlassChoice(new JSONObject(new String(text, StandardCharsets.UTF_8)));
        } catch (IOException | JSONException nothingYet) {
            return new GlassChoice(new JSONObject());
        }
    }

    /** False when it stood there already. */
    static boolean write(Context context, String said) {
        File file = new File(context.getFilesDir(), FILE);
        byte[] text = said.getBytes(StandardCharsets.UTF_8);
        try {
            if (file.isFile() && java.util.Arrays.equals(Files.readAllBytes(file.toPath()), text)) {
                return false;
            }
            File next = new File(context.getFilesDir(), FILE + ".new");
            Files.write(next.toPath(), text);
            Files.move(next.toPath(), file.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            return true;
        } catch (IOException full) {
            return false;
        }
    }
}
