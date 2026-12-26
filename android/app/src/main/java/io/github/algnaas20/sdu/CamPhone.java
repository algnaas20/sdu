package io.github.algnaas20.sdu;

import android.content.Context;
import android.util.Log;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Collections;
import java.util.Locale;

/**
 * Lets the owner type the recorder's user on his phone: a page served by the TV itself for a few minutes, only at home,
 * and only to who has read the code on the screen. The code carries a key that is never sent; what the phone sends is
 * locked with it (launcher/assets/cameras/phone.html does the same sums).
 */
final class CamPhone {
    private static final int PORT = 8790;
    private static final long OPEN_MS = 10 * 60_000;
    private static final int MOST_TRIES = 8;
    private static final int LONGEST = 2048;

    private final Context context;
    private final byte[] key = new byte[16];
    private final ServerSocket door;
    private final long until = System.currentTimeMillis() + OPEN_MS;
    private volatile boolean closed;
    private int time = 1;

    /** Null when the TV has no address at home or lets no door be opened. */
    static CamPhone open(Context context) {
        for (int port = PORT; port < PORT + 5; port++) {
            try {
                return new CamPhone(context, new ServerSocket(port));
            } catch (IOException taken) {
                // The next one.
            }
        }
        return null;
    }

    private CamPhone(Context context, ServerSocket door) {
        this.context = context.getApplicationContext();
        this.door = door;
        new SecureRandom().nextBytes(key);
        new Thread(this::serve, "sdu-camera-phone").start();
    }

    /** What the code on the screen says; empty without a network. */
    String url() {
        String home = address();
        return closed || home.isEmpty() ? "" : "http://" + home + ":" + door.getLocalPort() + "/#" + hex(key, key.length);
    }

    void close() {
        closed = true;
        try {
            door.close();
        } catch (IOException gone) {
            // It is.
        }
    }

    boolean over() {
        return closed || System.currentTimeMillis() > until;
    }

    private static String address() {
        String found = "";
        try {
            for (NetworkInterface net : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                for (InetAddress one : Collections.list(net.getInetAddresses())) {
                    if (one instanceof Inet4Address && one.isSiteLocalAddress() && net.isUp()
                            && (found.isEmpty() || net.getName().startsWith("eth") || net.getName().startsWith("wlan"))) {
                        found = one.getHostAddress();
                    }
                }
            }
        } catch (IOException none) {
            return "";
        }
        return found;
    }

    private void serve() {
        try {
            door.setSoTimeout(5000);
            while (!over()) {
                try (Socket caller = door.accept()) {
                    caller.setSoTimeout(5000);
                    answer(caller);
                } catch (SocketTimeoutException nobody) {
                    // Looks at the time again.
                } catch (IOException | RuntimeException broken) {
                    if (!closed) {
                        Log.i("SDU", "Cameras, phone: " + broken.getClass().getSimpleName());
                    }
                }
            }
        } catch (IOException gone) {
            // Closed.
        } finally {
            close();
            Arrays.fill(key, (byte) 0);
        }
    }

    private void answer(Socket caller) throws IOException {
        InputStream in = new BufferedInputStream(caller.getInputStream());
        String request = line(in);
        int length = 0;
        String line;
        while (!(line = line(in)).isEmpty()) {
            if (line.toLowerCase(Locale.ROOT).startsWith("content-length:")) {
                length = CamRecorder.number(line.substring(15));
            }
        }
        if (request.startsWith("GET /time ")) {
            say(caller, "application/json", ("{\"time\":" + time + "}").getBytes(StandardCharsets.UTF_8), 200);
        } else if (request.startsWith("POST /link ") && length > 0 && length <= LONGEST) {
            byte[] body = new byte[length];
            for (int have = 0, more; have < length; have += more) {
                more = in.read(body, have, length - have);
                if (more < 0) {
                    return;
                }
            }
            String status = link(new String(body, StandardCharsets.US_ASCII));
            say(caller, "application/json", ("{\"status\":\"" + status + "\"}").getBytes(StandardCharsets.UTF_8), 200);
            if (status.equals("ready") || time > MOST_TRIES) {
                close();
            }
        } else if (request.startsWith("GET / ")) {
            try (InputStream page = context.getAssets().open("launcher/assets/cameras/phone.html")) {
                say(caller, "text/html; charset=utf-8", all(page), 200);
            }
        } else {
            say(caller, "text/plain", new byte[0], 404);
        }
    }

    /** Opens what the phone locked; "closed" for anything that was not locked with this screen's key. */
    private String link(String body) {
        int now = time++;
        String[] parts = body.trim().split("\\.", 2);
        byte[] locked = parts.length == 2 ? bytes(parts[0]) : null;
        if (locked == null || !MessageDigest.isEqual(hex(sum("m" + now + ".", locked), 32).getBytes(StandardCharsets.US_ASCII),
                parts[1].getBytes(StandardCharsets.US_ASCII))) {
            return "closed";
        }
        for (int block = 0; block * 32 < locked.length; block++) {
            byte[] stream = sum("s" + now + "." + block, new byte[0]);
            for (int index = 0; index < 32 && block * 32 + index < locked.length; index++) {
                locked[block * 32 + index] ^= stream[index];
            }
        }
        try {
            JSONObject typed = new JSONObject(new String(locked, StandardCharsets.UTF_8).trim());
            return CamLink.link(context, typed.optString("address"), typed.optString("user"), typed.optString("password"));
        } catch (JSONException broken) {
            return "closed";
        }
    }

    private byte[] sum(String word, byte[] rest) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            digest.update(key);
            digest.update(word.getBytes(StandardCharsets.US_ASCII));
            return digest.digest(rest);
        } catch (NoSuchAlgorithmException never) {
            throw new IllegalStateException(never);
        }
    }

    private static String hex(byte[] bytes, int length) {
        StringBuilder hex = new StringBuilder();
        for (int index = 0; index < length; index++) {
            hex.append(String.format(Locale.ROOT, "%02x", bytes[index]));
        }
        return hex.toString();
    }

    private static byte[] bytes(String hex) {
        if (hex.length() % 2 != 0 || !hex.matches("[0-9a-f]+")) {
            return null;
        }
        byte[] bytes = new byte[hex.length() / 2];
        for (int index = 0; index < bytes.length; index++) {
            bytes[index] = (byte) Integer.parseInt(hex.substring(index * 2, index * 2 + 2), 16);
        }
        return bytes;
    }

    private static String line(InputStream in) throws IOException {
        StringBuilder line = new StringBuilder();
        for (int one = in.read(); one != '\n'; one = in.read()) {
            if (one < 0 || line.length() > 4096) {
                throw new IOException("Broken request");
            }
            if (one != '\r') {
                line.append((char) one);
            }
        }
        return line.toString();
    }

    private static byte[] all(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] part = new byte[8192];
        for (int more; (more = in.read(part)) > 0; ) {
            out.write(part, 0, more);
        }
        return out.toByteArray();
    }

    private static void say(Socket caller, String kind, byte[] body, int status) throws IOException {
        caller.getOutputStream().write(("HTTP/1.1 " + status + (status == 200 ? " OK" : " Not Found") + "\r\nContent-Type: "
                + kind + "\r\nContent-Length: " + body.length + "\r\nCache-Control: no-store\r\nX-Frame-Options: DENY\r\n"
                + "Referrer-Policy: no-referrer\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.UTF_8));
        caller.getOutputStream().write(body);
        caller.getOutputStream().flush();
    }
}
