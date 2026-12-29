package io.github.algnaas20.sdu;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.util.ArrayList;
import java.util.List;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * What the TV keeps of the owner's recorder. The password lies there locked with a key that never leaves the TV's own
 * key store; the page never gets it back, and it goes nowhere but to the recorder.
 */
final class CamStore {
    /** Everything needed to ask for a picture. */
    static final class Recorder {
        final String host;
        /** Of its pictures (RTSP) and of its pages (HTTP). */
        final int port;
        final int web;
        final String user;
        final String password;
        /** Names this one recorder wherever its address goes. */
        final String realm;

        Recorder(String host, int port, int web, String user, String password, String realm) {
            this.host = host;
            this.port = port;
            this.web = web;
            this.user = user;
            this.password = password;
            this.realm = realm;
        }

        Recorder at(String newHost) {
            return new Recorder(newHost, port, web, user, password, realm);
        }
    }

    /** Watched by both processes: whichever writes it, the other hears of it. */
    static final String LINK = "cameras-link.json";
    /** What the recorder says of itself: status, model, cameras. */
    static final String FACTS = "cameras.json";
    static final String CHOICE = "cameras-choice.json";
    static final String EVENTS = "cameras-events.json";
    /** Written anew: show a notice now. */
    static final String SAMPLE = "camera-sample";
    private static final String KEY = "sdu-cameras";
    private static final String CIPHER = "AES/GCM/NoPadding";

    private CamStore() {}

    private static SecretKey key() throws GeneralSecurityException, IOException {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.getKey(KEY, null) instanceof SecretKey) {
            return (SecretKey) store.getKey(KEY, null);
        }
        KeyGenerator maker = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        maker.init(new KeyGenParameterSpec.Builder(KEY, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .build());
        return maker.generateKey();
    }

    static synchronized void link(Context context, Recorder recorder) throws GeneralSecurityException, IOException {
        Cipher cipher = Cipher.getInstance(CIPHER);
        cipher.init(Cipher.ENCRYPT_MODE, key());
        byte[] locked = cipher.doFinal(recorder.password.getBytes(StandardCharsets.UTF_8));
        try {
            write(context, LINK, new JSONObject().put("host", recorder.host).put("port", recorder.port).put("web", recorder.web)
                    .put("user", recorder.user).put("realm", recorder.realm)
                    .put("iv", Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP))
                    .put("secret", Base64.encodeToString(locked, Base64.NO_WRAP)).toString());
        } catch (JSONException never) {
            throw new IOException(never);
        }
    }

    /** Null when no recorder is linked, or when what is kept can no longer be opened. */
    static synchronized Recorder recorder(Context context) {
        String kept = read(context, LINK);
        if (kept.isEmpty()) {
            return null;
        }
        try {
            JSONObject link = new JSONObject(kept);
            Cipher cipher = Cipher.getInstance(CIPHER);
            cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(link.getString("iv"), Base64.DEFAULT)));
            String password = new String(cipher.doFinal(Base64.decode(link.getString("secret"), Base64.DEFAULT)),
                    StandardCharsets.UTF_8);
            return new Recorder(link.getString("host"), link.optInt("port", 554), link.optInt("web", 80), link.getString("user"), password,
                    link.optString("realm"));
        } catch (JSONException | GeneralSecurityException | IOException | IllegalArgumentException unreadable) {
            android.util.Log.w("SDU", "Cameras: " + unreadable.getClass().getSimpleName());
            return null;
        }
    }

    static synchronized void unlink(Context context) {
        for (String name : new String[] {LINK, FACTS, EVENTS}) {
            write(context, name, "");
        }
        CamKeep.forget(context);
        try {
            KeyStore store = KeyStore.getInstance("AndroidKeyStore");
            store.load(null);
            store.deleteEntry(KEY);
        } catch (GeneralSecurityException | IOException left) {
            // Without the file the key opens nothing.
        }
    }

    static String read(Context context, String name) {
        try {
            return new String(Files.readAllBytes(new File(context.getFilesDir(), name).toPath()), StandardCharsets.UTF_8);
        } catch (IOException nothing) {
            return "";
        }
    }

    static void write(Context context, String name, String text) {
        File next = new File(context.getFilesDir(), name + "." + android.os.Process.myPid());
        try {
            Files.write(next.toPath(), text.getBytes(StandardCharsets.UTF_8));
            Files.move(next.toPath(), new File(context.getFilesDir(), name).toPath(), StandardCopyOption.ATOMIC_MOVE,
                    StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException full) {
            android.util.Log.w("SDU", "Cameras: " + full);
        }
    }

    /** The cameras that are there, by the recorder's numbers. */
    static List<Integer> online(Context context) {
        List<Integer> channels = new ArrayList<>();
        JSONArray cameras = object(read(context, FACTS)).optJSONArray("cameras");
        for (int index = 0; cameras != null && index < cameras.length(); index++) {
            JSONObject camera = cameras.optJSONObject(index);
            if (camera != null && camera.optBoolean("online")) {
                channels.add(camera.optInt("channel"));
            }
        }
        return channels;
    }

    static JSONObject object(String text) {
        try {
            return text.isEmpty() ? new JSONObject() : new JSONObject(text);
        } catch (JSONException broken) {
            return new JSONObject();
        }
    }

    static JSONArray list(String text) {
        try {
            return text.isEmpty() ? new JSONArray() : new JSONArray(text);
        } catch (JSONException broken) {
            return new JSONArray();
        }
    }
}
