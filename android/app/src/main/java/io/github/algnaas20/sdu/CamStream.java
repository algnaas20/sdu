package io.github.algnaas20.sdu;

import java.io.BufferedInputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * One live stream of the recorder: RTSP with the pictures on the same connection (RFC 2326, interleaved), because that
 * loses nothing on a home network and asks for no other port. Blocks in {@link #run} until it ends or is closed.
 */
final class CamStream implements AutoCloseable {
    /** The recorder refuses the name or the password; asking again would lock the user. */
    static final class Refused extends IOException {
        Refused() {
            super("The recorder refuses the user");
        }
    }

    interface Opened {
        /** What the stream is made of, before its first picture. */
        CamFrames opened(boolean hevc, byte[] setup);
    }

    private static final int CONNECT_MS = 4000;
    private static final int SILENT_MS = 8000;
    private static final long KEEP_MS = 20_000;

    private final String host;
    private final int port;
    private final String url;
    private final String user;
    private final String password;
    private final Socket socket = new Socket();
    private InputStream in;
    private OutputStream out;
    private CamDigest digest;
    private String session = "";
    private int sequence;
    private volatile boolean closed;

    /**
     * What the recorder kept from this moment on (epoch ms), in its own time, which is the TV's. Without an end: a Hikvision
     * that is told one inside the file it would play says yes and sends nothing. Whoever asks stops it.
     */
    static CamStream kept(CamStore.Recorder at, int channel, long from) {
        java.text.SimpleDateFormat time = new java.text.SimpleDateFormat("yyyyMMdd't'HHmmss'z'", Locale.US);
        return new CamStream(at.host, at.port, "/Streaming/tracks/" + channel + "01?starttime=" + time.format(new java.util.Date(from)),
                at.user, at.password);
    }

    /** sharp: the recorder's main stream, otherwise the small one it makes for many viewers. */
    static CamStream live(CamStore.Recorder at, int channel, boolean sharp) {
        return new CamStream(at.host, at.port, "/Streaming/Channels/" + channel + (sharp ? "01" : "02"), at.user, at.password);
    }

    private CamStream(String host, int port, String path, String user, String password) {
        this.host = host;
        this.port = port;
        this.user = user;
        this.password = password;
        url = "rtsp://" + host + ":" + port + path;
    }

    private static final class Reply {
        int status;
        final Map<String, String> headers = new HashMap<>();
        String body = "";
    }

    void run(Opened opened) throws IOException {
        socket.setTcpNoDelay(true);
        socket.connect(new InetSocketAddress(host, port), CONNECT_MS);
        socket.setSoTimeout(SILENT_MS);
        in = new BufferedInputStream(socket.getInputStream(), 128 * 1024);
        out = socket.getOutputStream();
        Reply description = ask("DESCRIBE", url, "Accept: application/sdp\r\n");
        boolean hevc = false;
        boolean video = false;
        String fmtp = "";
        String control = "";
        for (String line : description.body.split("\r?\n")) {
            if (line.startsWith("m=")) {
                if (video) {
                    break;
                }
                video = line.startsWith("m=video");
            } else if (video && line.startsWith("a=rtpmap:")) {
                hevc = line.toUpperCase(Locale.ROOT).contains("H265") || line.toUpperCase(Locale.ROOT).contains("HEVC");
            } else if (video && line.startsWith("a=fmtp:")) {
                fmtp = line.substring(line.indexOf(' ') + 1);
            } else if (video && line.startsWith("a=control:")) {
                control = line.substring(10).trim();
            }
        }
        if (!video) {
            throw new IOException("No pictures in this stream");
        }
        String base = description.headers.getOrDefault("content-base", url);
        String track = control.startsWith("rtsp://") ? control
                : (base.endsWith("/") ? base : base + "/") + (control.isEmpty() ? "trackID=1" : control);
        Reply setup = ask("SETUP", track, "Transport: RTP/AVP/TCP;unicast;interleaved=0-1\r\n");
        session = setup.headers.getOrDefault("session", "").split(";", 2)[0].trim();
        CamFrames frames = opened.opened(hevc, CamFrames.setup(hevc, fmtp));
        ask("PLAY", url, "Range: npt=0.000-\r\n");
        pictures(frames);
    }

    private void pictures(CamFrames frames) throws IOException {
        byte[] packet = new byte[65536];
        long asked = System.nanoTime();
        long seen = asked;
        while (!closed) {
            int first = in.read();
            if (first < 0) {
                throw new EOFException("The recorder ended the stream");
            }
            if (first != '$') {
                // An answer to what keeps the session alive.
                reply(first);
                continue;
            }
            int channel = in.read();
            int length = in.read() << 8 | in.read();
            fill(packet, length);
            if (channel == 0) {
                frames.packet(packet, 0, length);
                seen = System.nanoTime();
            } else if (System.nanoTime() - seen > SILENT_MS * 1_000_000L) {
                // Its clock still ticks beside a picture that has stopped.
                throw new EOFException("The recorder sends no pictures any more");
            }
            if (System.nanoTime() - asked > KEEP_MS * 1_000_000) {
                asked = System.nanoTime();
                send("GET_PARAMETER", url, "");
            }
        }
    }

    private void fill(byte[] into, int length) throws IOException {
        int have = 0;
        while (have < length) {
            int more = in.read(into, have, length - have);
            if (more < 0) {
                throw new EOFException("The recorder ended the stream");
            }
            have += more;
        }
    }

    private Reply ask(String method, String uri, String headers) throws IOException {
        for (int times = 0; ; times++) {
            boolean known = digest != null;
            send(method, uri, headers);
            Reply reply = reply(in.read());
            if (reply.status == 401) {
                CamDigest wanted = CamDigest.read(reply.headers.get("www-authenticate"));
                boolean old = reply.headers.getOrDefault("www-authenticate", "").toLowerCase(Locale.ROOT).contains("stale=true")
                        || reply.headers.getOrDefault("www-authenticate", "").toLowerCase(Locale.ROOT).contains("stale=\"true\"");
                if (wanted == null || known && !old || times > 1) {
                    throw new Refused();
                }
                digest = wanted;
                continue;
            }
            if (reply.status == 403) {
                throw new Refused();
            }
            if (reply.status != 200) {
                throw new IOException(method + " " + reply.status);
            }
            return reply;
        }
    }

    private void send(String method, String uri, String headers) throws IOException {
        String text = method + " " + uri + " RTSP/1.0\r\nCSeq: " + ++sequence + "\r\nUser-Agent: SDU\r\n"
                + (digest == null ? "" : "Authorization: " + digest.answer(method, uri, user, password) + "\r\n")
                + (session.isEmpty() ? "" : "Session: " + session + "\r\n") + headers + "\r\n";
        out.write(text.getBytes(StandardCharsets.UTF_8));
        out.flush();
    }

    private Reply reply(int first) throws IOException {
        while (first == '$') {
            // Pictures may come before the answer to PLAY.
            in.read();
            fill(new byte[65536], in.read() << 8 | in.read());
            first = in.read();
        }
        Reply reply = new Reply();
        String line = line(first);
        String[] words = line.split(" ", 3);
        if (!line.startsWith("RTSP/") || words.length < 2) {
            throw new IOException("Not an answer: " + line.substring(0, Math.min(40, line.length())));
        }
        reply.status = Integer.parseInt(words[1]);
        while (!(line = line(in.read())).isEmpty()) {
            int colon = line.indexOf(':');
            if (colon > 0) {
                String name = line.substring(0, colon).toLowerCase(Locale.ROOT);
                String value = line.substring(colon + 1).trim();
                // Some offer the open way first and the safe one second.
                if (!name.equals("www-authenticate") || value.toLowerCase(Locale.ROOT).startsWith("digest")) {
                    reply.headers.put(name, value);
                }
            }
        }
        int length = Integer.parseInt(reply.headers.getOrDefault("content-length", "0"));
        if (length > 0 && length < 65536) {
            byte[] body = new byte[length];
            fill(body, length);
            reply.body = new String(body, StandardCharsets.UTF_8);
        }
        return reply;
    }

    private String line(int first) throws IOException {
        StringBuilder line = new StringBuilder();
        for (int one = first; one != '\n'; one = in.read()) {
            if (one < 0 || line.length() > 4096) {
                throw new EOFException("The recorder ended the talk");
            }
            if (one != '\r') {
                line.append((char) one);
            }
        }
        return line.toString();
    }

    @Override
    public void close() {
        closed = true;
        try {
            socket.close();
        } catch (IOException gone) {
            // It is.
        }
    }
}
