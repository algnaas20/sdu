package io.github.algnaas20.sdu;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Base64;

import com.tananaev.adblib.AdbBase64;
import com.tananaev.adblib.AdbConnection;
import com.tananaev.adblib.AdbCrypto;
import com.tananaev.adblib.AdbStream;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;

/**
 * Runs shell commands through the TV's own ADB service on 127.0.0.1:5555 (network debugging must be on).
 * The first connection makes the TV ask once to allow SDU's key; after that SDU can turn system apps on and off,
 * such as phone casting, which an ordinary app cannot. Library: com.tananaev:adblib 1.3 (BSD 3-Clause).
 */
final class LocalAdb {
    private static final AdbBase64 BASE64 = data -> Base64.encodeToString(data, Base64.NO_WRAP);
    private static final String PREFS = "sdu-adb";
    private static final String ALLOWED = "allowed";

    private final Context context;

    LocalAdb(Context context) {
        this.context = context.getApplicationContext();
    }

    /** True once the TV has accepted SDU's key; then a connection shows no question. */
    boolean allowed() {
        return prefs().getBoolean(ALLOWED, false);
    }

    /**
     * Runs one shell command and returns its output. Blocks: the first time until the owner answers the TV's
     * question (up to the timeout). Call it off the page's thread.
     */
    synchronized String run(String command, int timeoutMs) throws Exception {
        AdbCrypto crypto = keys();
        try (Socket socket = new Socket()) {
            socket.connect(new InetSocketAddress("127.0.0.1", 5555), 3000);
            AdbConnection connection = AdbConnection.create(socket, crypto);
            try {
                connection.connect(timeoutMs, java.util.concurrent.TimeUnit.MILLISECONDS, false);
                prefs().edit().putBoolean(ALLOWED, true).apply();
                AdbStream stream = connection.open("shell:" + command);
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                long deadline = System.currentTimeMillis() + timeoutMs;
                while (!stream.isClosed() && System.currentTimeMillis() < deadline) {
                    try {
                        out.write(stream.read());
                    } catch (java.io.IOException closed) {
                        break;
                    }
                }
                return new String(out.toByteArray(), StandardCharsets.UTF_8);
            } finally {
                connection.close();
            }
        }
    }

    private AdbCrypto keys() throws Exception {
        File privateKey = new File(context.getFilesDir(), "adbkey");
        File publicKey = new File(context.getFilesDir(), "adbkey.pub");
        if (privateKey.isFile() && publicKey.isFile()) {
            return AdbCrypto.loadAdbKeyPair(BASE64, privateKey, publicKey);
        }
        AdbCrypto crypto = AdbCrypto.generateAdbKeyPair(BASE64);
        crypto.saveAdbKeyPair(privateKey, publicKey);
        return crypto;
    }

    private SharedPreferences prefs() {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }
}
