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
import java.util.Timer;
import java.util.TimerTask;
import java.util.concurrent.TimeUnit;

/**
 * Runs shell commands through the TV's own ADB service on 127.0.0.1:5555 (network debugging must be on).
 * The first connection makes the TV ask once to allow SDU's key; after that SDU can turn system apps on and off,
 * such as phone casting, which an ordinary app cannot. Library: com.tananaev:adblib 1.3 (BSD 3-Clause).
 */
final class LocalAdb {
    private static final AdbBase64 BASE64 = data -> Base64.encodeToString(data, Base64.NO_WRAP);
    private static final String PREFS = "sdu-adb";
    private static final String ALLOWED = "allowed";
    private static final String LAST_RUN = "last-run";
    /**
     * Printed by the TV when a command is through. Its shell then waits, so that this side ends the talk: when the TV's
     * own close comes right behind its last words, the library loses them or waits for more without an end.
     */
    private static final String END = "--sdu-end--";
    private static final long OPEN_MS = 8000;
    /** Android forgets an allowed key after seven days without a connection. */
    private static final long RENEW_MS = TimeUnit.HOURS.toMillis(20);

    /** The TV said no to SDU, nobody answered its question, or network debugging is off. */
    static final class NotAllowed extends java.io.IOException {
        NotAllowed(String reason) {
            super(reason);
        }
    }

    private final Context context;

    LocalAdb(Context context) {
        this.context = context.getApplicationContext();
    }

    /** True once the TV has accepted SDU's key; then a connection shows no question. */
    boolean allowed() {
        return prefs().getBoolean(ALLOWED, false);
    }

    /** Keeps the owner's answer alive: one empty command a day, only where SDU is already allowed. */
    void renew() {
        long since = System.currentTimeMillis() - prefs().getLong(LAST_RUN, 0);
        if (!allowed() || (since >= 0 && since < RENEW_MS)) {
            return;
        }
        try {
            // As long as the first question gets: a key Android did forget brings it back, and he may be in the kitchen.
            run("true", 60000);
        } catch (Exception ignored) {
            // Debugging is off for now; tomorrow is soon enough.
        }
    }

    /**
     * Runs one shell command and returns its output. Blocks: the first time until the owner answers the TV's
     * question (up to the timeout). Call it off the page's thread. Throws when the TV did not see it to its end.
     */
    synchronized String run(String command, int timeoutMs) throws Exception {
        AdbCrypto crypto = keys();
        Timer timer = new Timer("sdu-adb", true);
        try (Socket socket = new Socket(); HangUp hangUp = new HangUp(socket)) {
            try {
                socket.connect(new InetSocketAddress("127.0.0.1", 5555), 3000);
            } catch (java.io.IOException off) {
                throw new NotAllowed("Network debugging is off: " + off.getMessage());
            }
            timer.schedule(hangUp.task(), timeoutMs + 5000L);
            AdbConnection connection = AdbConnection.create(socket, crypto);
            try {
                if (!connection.connect(timeoutMs, TimeUnit.MILLISECONDS, false)) {
                    // Refused, or nobody answered the question on the screen.
                    prefs().edit().putBoolean(ALLOWED, false).apply();
                    throw new NotAllowed("SDU is not allowed on the TV's ADB service");
                }
                prefs().edit().putBoolean(ALLOWED, true).putLong(LAST_RUN, System.currentTimeMillis()).apply();
                // The library can miss the TV's "opened" and then waits for it without an end.
                TimerTask opening = hangUp.task();
                timer.schedule(opening, OPEN_MS);
                // On lines of their own: a command may end in a semicolon.
                AdbStream stream = connection.open("shell:" + command + "\necho " + END + "\nsleep 5");
                opening.cancel();
                timer.schedule(hangUp.task(), timeoutMs);
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                while (true) {
                    // Throws once the stream is closed, by the timer at the latest.
                    out.write(stream.read());
                    String said = new String(out.toByteArray(), StandardCharsets.UTF_8);
                    int over = said.lastIndexOf(END);
                    if (over >= 0) {
                        return said.substring(0, over);
                    }
                }
            } finally {
                connection.close();
            }
        } finally {
            timer.cancel();
        }
    }

    /** Ends a talk that takes too long. The library itself waits without an end when the TV falls silent. */
    private static final class HangUp implements AutoCloseable {
        private final Socket socket;
        private final Thread caller = Thread.currentThread();
        private boolean over;

        HangUp(Socket socket) {
            this.socket = socket;
        }

        TimerTask task() {
            return new TimerTask() {
                @Override
                public void run() {
                    end();
                }
            };
        }

        private synchronized void end() {
            if (over) {
                return;
            }
            try {
                socket.close();
            } catch (java.io.IOException ignored) {
                // Already closed.
            }
            // A stream the library has dropped already is not told that the socket is gone.
            caller.interrupt();
        }

        /** The talk is over: from here on nothing may interrupt this thread, and the next command starts afresh. */
        @Override
        public synchronized void close() {
            over = true;
            Thread.interrupted();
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
