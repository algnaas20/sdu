package io.github.algnaas20.sdu;

import android.util.Log;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Locale;
import java.util.Timer;
import java.util.TimerTask;

/**
 * His settings from one of his TVs to another: this one gives them for some minutes to who has read the code on its
 * screen, or asks the one whose code he wrote here. The same on a Samsung (launcher/src/service/cameras/share.ts); the
 * code is «150 4821», the last part of the address at home and four figures made up for this once.
 */
final class Share {
    private static final int PORT = 8796;
    private static final long OPEN_MS = 10 * 60_000;
    private static final int MOST_TRIES = 8;
    private static final int LONGEST = 64 * 1024;
    private static final int ANSWER_MS = 6000;
    /** All in all, for one that sends a letter at a time. */
    private static final long CALL_MS = 10_000;
    private static final int MOST_LINES = 40;

    private final ServerSocket door;
    private final byte[] settings;
    private final String secret = String.format(Locale.ROOT, "%04d", new SecureRandom().nextInt(10_000));
    private final long until = System.currentTimeMillis() + OPEN_MS;
    private volatile boolean closed;
    private volatile Socket caller;

    private Share(ServerSocket door, String settings) {
        this.door = door;
        this.settings = settings.getBytes(StandardCharsets.UTF_8);
        new Thread(this::serve, "sdu-share").start();
    }

    /** Null when no door can be opened. */
    static Share open(String settings) {
        try {
            ServerSocket door = new ServerSocket();
            door.setReuseAddress(true);
            door.bind(new InetSocketAddress(PORT));
            return new Share(door, settings);
        } catch (IOException taken) {
            Log.w("SDU", "Share: " + taken.getMessage());
            return null;
        }
    }

    /** What the other TV has to be told; empty without a network. */
    String code() {
        String home = CamPhone.address();
        return home.isEmpty() ? "" : home.substring(home.lastIndexOf('.') + 1) + " " + secret;
    }

    void close() {
        closed = true;
        try {
            door.close();
        } catch (IOException gone) {
            // It is.
        }
        end(caller);
    }

    private static void end(Socket line) {
        try {
            if (line != null) {
                line.close();
            }
        } catch (IOException gone) {
            // It is.
        }
    }

    /** Ends this line after a while, whatever the other side does. The way to call that off. */
    private static Runnable late(Socket line) {
        Timer timer = new Timer("sdu-share-late", true);
        timer.schedule(new TimerTask() {
            @Override
            public void run() {
                end(line);
            }
        }, CALL_MS);
        return timer::cancel;
    }

    /** The head of a question or of an answer says nothing that matters here. */
    private static void skipHead(InputStream in) throws IOException {
        for (int lines = 0; !CamPhone.line(in).isEmpty(); lines++) {
            if (lines > MOST_LINES) {
                throw new IOException("Too long a head");
            }
        }
    }

    private void serve() {
        int wrong = 0;
        try {
            door.setSoTimeout(5000);
            while (!closed && System.currentTimeMillis() < until && wrong < MOST_TRIES) {
                Runnable intime = null;
                try (Socket line = door.accept()) {
                    caller = line;
                    intime = late(line);
                    line.setSoTimeout(5000);
                    InputStream in = new BufferedInputStream(line.getInputStream());
                    boolean right = CamPhone.line(in).startsWith("GET /settings?code=" + secret + " ");
                    skipHead(in);
                    wrong += right ? 0 : 1;
                    CamPhone.say(line, "application/json; charset=utf-8",
                            right ? settings : "{}".getBytes(StandardCharsets.UTF_8), right ? 200 : 403);
                } catch (SocketTimeoutException nobody) {
                    // Looks at the time again.
                } catch (IOException | RuntimeException broken) {
                    wrong++;
                } finally {
                    caller = null;
                    if (intime != null) {
                        intime.run();
                    }
                }
            }
        } catch (IOException gone) {
            // Closed.
        } finally {
            close();
        }
    }

    /** What the TV with this code gives, or an empty text. Not on the main thread. */
    static String take(String typed) {
        String figures = typed.replaceAll("[^0-9\u0660-\u0669]", "");
        StringBuilder code = new StringBuilder();
        for (char figure : figures.toCharArray()) {
            code.append(Character.digit(figure, 10));
        }
        String home = CamPhone.address();
        if (code.length() < 5 || code.length() > 7 || home.isEmpty()) {
            return "";
        }
        String host = home.substring(0, home.lastIndexOf('.') + 1) + code.substring(0, code.length() - 4);
        Runnable intime = null;
        try (Socket line = new Socket()) {
            intime = late(line);
            line.connect(new InetSocketAddress(host, PORT), ANSWER_MS);
            line.setSoTimeout(ANSWER_MS);
            line.getOutputStream().write(("GET /settings?code=" + code.substring(code.length() - 4)
                    + " HTTP/1.0\r\nHost: " + host + "\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
            InputStream in = new BufferedInputStream(line.getInputStream());
            boolean right = CamPhone.line(in).contains(" 200 ");
            skipHead(in);
            // The body ends with the connection.
            ByteArrayOutputStream all = new ByteArrayOutputStream();
            byte[] part = new byte[4096];
            for (int count = in.read(part); count > 0 && all.size() < LONGEST; count = in.read(part)) {
                all.write(part, 0, count);
            }
            return right ? all.toString("UTF-8") : "";
        } catch (IOException | IllegalArgumentException nobody) {
            Log.i("SDU", "Share: " + nobody.getClass().getSimpleName());
            return "";
        } finally {
            if (intime != null) {
                intime.run();
            }
        }
    }
}
