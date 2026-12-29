package io.github.algnaas20.sdu;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Asks a Hikvision recorder what it is, which cameras it has and what they see (ISAPI). Nothing is changed in it but the
 * picture of a camera and its detection of movement (CamAbout), and those only when the owner turns them himself. Over a socket of its own, because Android lets an app's web calls go to encrypted addresses alone and a
 * recorder at home has no certificate; the password itself is never sent (CamDigest).
 */
final class CamRecorder {
    private static final int CONNECT_MS = 4000;
    private static final int ANSWER_MS = 8000;

    /** It has locked the user after wrong passwords; the minutes it will take, or 0. */
    static final class Locked extends IOException {
        Locked() {
            super("The recorder has locked the user");
        }
    }

    static final class Answer {
        int status;
        final Map<String, String> headers = new HashMap<>();
        InputStream body;
        byte[] bytes = new byte[0];

        String text() {
            return new String(bytes, StandardCharsets.UTF_8);
        }
    }

    private final CamStore.Recorder at;
    private CamDigest digest;

    private volatile Socket line;
    private volatile boolean left;

    CamRecorder(CamStore.Recorder at) {
        this.at = at;
    }

    /** Nobody waits for its answer any more; from any thread. */
    void leave() {
        left = true;
        Socket open = line;
        if (open != null) {
            try {
                open.close();
            } catch (IOException gone) {
                // It is.
            }
        }
    }

    // ---- Talking to it ----------------------------------------------------------------------------------------------------

    /** The whole answer; Refused or Locked when it does not want this user. */
    private Answer get(String method, String path, String send, int most) throws IOException {
        try (Socket socket = new Socket()) {
            Answer answer = open(socket, method, path, send, ANSWER_MS);
            ByteArrayOutputStream all = new ByteArrayOutputStream();
            byte[] part = new byte[16 * 1024];
            int more;
            String length = answer.headers.get("content-length");
            int left = length == null ? Integer.MAX_VALUE : Integer.parseInt(length);
            while (left > 0 && all.size() < most && (more = answer.body.read(part, 0, Math.min(part.length, left))) > 0) {
                all.write(part, 0, more);
                left -= more;
            }
            answer.bytes = all.toByteArray();
            if (answer.status == 401) {
                if (answer.text().toLowerCase(Locale.ROOT).contains("<lockstatus>lock<")) {
                    throw new Locked();
                }
                throw new CamStream.Refused();
            }
            return answer;
        }
    }

    /** Sends the request, answers the question for the password once, and leaves the body to be read. */
    Answer open(Socket socket, String path, int silentMs) throws IOException {
        return open(socket, "GET", path, "", silentMs);
    }

    private Answer open(Socket socket, String method, String path, String send, int silentMs) throws IOException {
        line = socket;
        if (left) {
            throw new IOException("Nobody waits any more");
        }
        socket.connect(new InetSocketAddress(at.host, at.web), CONNECT_MS);
        socket.setSoTimeout(silentMs);
        InputStream in = new BufferedInputStream(socket.getInputStream(), 16 * 1024);
        for (int times = 0; ; times++) {
            boolean known = digest != null;
            byte[] body = send.getBytes(StandardCharsets.UTF_8);
            String text = method + " " + path + " HTTP/1.1\r\nHost: " + at.host + "\r\nUser-Agent: SDU\r\nAccept: */*\r\n"
                    + (known ? "Authorization: " + digest.answer(method, path, at.user, at.password) + "\r\n" : "")
                    + (body.length > 0 ? "Content-Type: application/xml\r\nContent-Length: " + body.length + "\r\n" : "")
                    + "Connection: keep-alive\r\n\r\n";
            socket.getOutputStream().write(text.getBytes(StandardCharsets.UTF_8));
            socket.getOutputStream().write(body);
            Answer answer = new Answer();
            String line = line(in);
            String[] words = line.split(" ", 3);
            if (!line.startsWith("HTTP/") || words.length < 2) {
                throw new IOException("Not a web answer");
            }
            answer.status = Integer.parseInt(words[1]);
            while (!(line = line(in)).isEmpty()) {
                int colon = line.indexOf(':');
                if (colon > 0) {
                    String name = line.substring(0, colon).toLowerCase(Locale.ROOT);
                    String value = line.substring(colon + 1).trim();
                    if (!name.equals("www-authenticate") || value.toLowerCase(Locale.ROOT).startsWith("digest")) {
                        answer.headers.put(name, value);
                    }
                }
            }
            answer.body = "chunked".equalsIgnoreCase(answer.headers.get("transfer-encoding")) ? new Chunks(in) : in;
            CamDigest wanted = answer.status == 401 ? CamDigest.read(answer.headers.get("www-authenticate")) : null;
            boolean old = answer.headers.getOrDefault("www-authenticate", "").toLowerCase(Locale.ROOT)
                    .replace("\"", "").contains("stale=true");
            if (wanted == null || known && !old || times > 1) {
                return answer;
            }
            digest = wanted;
            int rest = Integer.parseInt(answer.headers.getOrDefault("content-length", "0"));
            boolean goesOn = !"close".equalsIgnoreCase(answer.headers.get("connection"));
            if (!goesOn) {
                // It hangs up after its question: the answer goes over a new line.
                socket.close();
                throw new Again();
            }
            while (rest-- > 0 && in.read() >= 0) {
                // What it says about being unauthorized.
            }
        }
    }

    /** The recorder asked for the password and hung up; the next call knows how to answer. */
    static final class Again extends IOException {}

    private Answer ask(String path) throws IOException {
        return ask("GET", path, "");
    }

    Answer ask(String method, String path, String send) throws IOException {
        Answer answer;
        try {
            answer = get(method, path, send, 512 * 1024);
        } catch (Again once) {
            answer = get(method, path, send, 512 * 1024);
        }
        if (answer.status != 200) {
            // Which page it was and why, never what is in it: without this nobody can tell what a recorder does not know.
            android.util.Log.i("SDU", "Recorder: " + method + " " + path + " " + answer.status + " " + tag(answer.text(), "subStatusCode"));
        }
        return answer;
    }

    private static String line(InputStream in) throws IOException {
        StringBuilder line = new StringBuilder();
        int one;
        while ((one = in.read()) != '\n') {
            if (one < 0 || line.length() > 8192) {
                throw new EOFException("The recorder ended the talk");
            }
            if (one != '\r') {
                line.append((char) one);
            }
        }
        return line.toString();
    }

    private static final class Chunks extends InputStream {
        private final InputStream in;
        private int left;
        private boolean first = true;
        private boolean over;

        Chunks(InputStream in) {
            this.in = in;
        }

        @Override
        public int read() throws IOException {
            byte[] one = new byte[1];
            return read(one, 0, 1) < 0 ? -1 : one[0] & 0xFF;
        }

        @Override
        public int read(byte[] into, int offset, int length) throws IOException {
            if (left == 0 && !over) {
                if (!first) {
                    line(in);
                }
                first = false;
                left = Integer.parseInt(line(in).split(";", 2)[0].trim(), 16);
                over = left == 0;
            }
            if (over) {
                return -1;
            }
            int more = in.read(into, offset, Math.min(length, left));
            left -= Math.max(0, more);
            return more;
        }
    }

    // ---- What it has ------------------------------------------------------------------------------------------------------

    static String tag(String xml, String name) {
        Matcher found = Pattern.compile("<" + name + "(?:\\s[^>]*)?>\\s*([^<]*?)\\s*</" + name + ">", Pattern.CASE_INSENSITIVE)
                .matcher(xml);
        return found.find() ? found.group(1) : "";
    }

    /** Whether this user may look; throws Refused or Locked when not. */
    void check() throws IOException {
        Answer answer = ask("/ISAPI/Security/userCheck");
        if ("lock".equalsIgnoreCase(tag(answer.text(), "lockStatus"))) {
            throw new Locked();
        }
        if (answer.status == 401 || answer.status == 200 && "401".equals(tag(answer.text(), "statusValue"))) {
            throw new CamStream.Refused();
        }
    }

    String realm() {
        return digest == null ? at.realm : digest.realm;
    }

    /** JSON { model, cameras: [{ channel, name, online }] }. */
    JSONObject facts() throws IOException, JSONException {
        JSONObject facts = new JSONObject().put("model", tag(ask("/ISAPI/System/deviceInfo").text(), "model"));
        JSONArray cameras = new JSONArray();
        Map<Integer, String> names = new HashMap<>();
        Pattern one = Pattern.compile("<InputProxyChannel(?:\\s[^>]*)?>(.*?)</InputProxyChannel>", Pattern.DOTALL);
        Matcher entry = one.matcher(ask("/ISAPI/ContentMgmt/InputProxy/channels").text());
        while (entry.find()) {
            names.put(number(tag(entry.group(1), "id")), tag(entry.group(1), "name"));
        }
        Matcher state = Pattern.compile("<InputProxyChannelStatus(?:\\s[^>]*)?>(.*?)</InputProxyChannelStatus>", Pattern.DOTALL)
                .matcher(ask("/ISAPI/ContentMgmt/InputProxy/channels/status").text());
        while (state.find()) {
            int channel = number(tag(state.group(1), "id"));
            if (channel > 0) {
                cameras.put(new JSONObject().put("channel", channel).put("name", names.getOrDefault(channel, ""))
                        .put("online", "true".equalsIgnoreCase(tag(state.group(1), "online"))));
            }
        }
        if (cameras.length() == 0) {
            // A user who may only look is not told the list; what can be streamed tells the same.
            Matcher stream = Pattern.compile("<StreamingChannel(?:\\s[^>]*)?>\\s*<id>(\\d+)01</id>\\s*<channelName>([^<]*)<")
                    .matcher(ask("/ISAPI/Streaming/channels").text());
            while (stream.find()) {
                cameras.put(new JSONObject().put("channel", number(stream.group(1))).put("name", stream.group(2)).put("online", true));
            }
        }
        return facts.put("cameras", cameras);
    }

    // ---- What a camera can be told (only when the owner turns something himself) ------------------------------------------

    private static final String[][] SHARES = {{"brightness", "color", "brightnessLevel"}, {"contrast", "color", "contrastLevel"},
            {"saturation", "color", "saturationLevel"}, {"sharpness", "sharpness", "SharpnessLevel"}};

    /** JSON of what this camera has: { brightness, contrast, saturation, sharpness, light, turned }; empty when it does not say. */
    JSONObject tunes(int channel) throws IOException, JSONException {
        JSONObject tune = new JSONObject();
        Answer all = ask("/ISAPI/Image/channels/" + channel);
        if (all.status != 200) {
            return tune;
        }
        String xml = all.text();
        for (String[] share : SHARES) {
            String value = tag(xml, share[2]);
            if (value.matches("\\d{1,3}")) {
                tune.put(share[0], number(value));
            }
        }
        String light = tag(xml, "IrcutFilterType").toLowerCase(Locale.ROOT);
        if (light.equals("auto") || light.equals("day") || light.equals("night")) {
            tune.put("light", light);
        }
        Matcher flip = Pattern.compile("<ImageFlip(?:\\s[^>]*)?>(.*?)</ImageFlip>", Pattern.DOTALL).matcher(xml);
        if (flip.find()) {
            tune.put("turned", "true".equalsIgnoreCase(tag(flip.group(1), "enabled")));
        }
        return tune;
    }

    /** Changes the named things and looks whether they are so now; false when one of them is not. */
    boolean tune(int channel, JSONObject change) throws IOException, JSONException {
        JSONObject whole = new JSONObject();
        for (String[] share : SHARES) {
            if (change.has(share[0])) {
                int value = Math.max(0, Math.min(100, change.optInt(share[0], 50)));
                change.put(share[0], value);
                if (!turn(channel, share[1], share[2], String.valueOf(value))) {
                    whole.put(share[2], String.valueOf(value));
                }
            }
        }
        String light = change.optString("light");
        if ((light.equals("auto") || light.equals("day") || light.equals("night"))
                && !turn(channel, "ircutFilter", "IrcutFilterType", light)) {
            whole.put("IrcutFilterType", light);
        }
        if (change.has("turned")) {
            turn(channel, "imageFlip", "enabled", String.valueOf(change.optBoolean("turned")));
        }
        if (whole.length() > 0) {
            turnWhole(channel, whole);
        }
        JSONObject now = tunes(channel);
        for (java.util.Iterator<String> names = change.keys(); names.hasNext(); ) {
            String name = names.next();
            if (!String.valueOf(change.get(name)).equals(String.valueOf(now.opt(name)))) {
                return false;
            }
        }
        return true;
    }

    private static String with(String xml, String name, String value) {
        Matcher place = Pattern.compile("(<" + name + "(?:\\s[^>]*)?>)[^<]*(</" + name + ">)").matcher(xml);
        return place.find() ? place.replaceFirst("$1" + value + "$2") : null;
    }

    private boolean turn(int channel, String block, String name, String value) throws IOException {
        String path = "/ISAPI/Image/channels/" + channel + "/" + block;
        Answer now = ask(path);
        String next = now.status == 200 ? with(now.text(), name, value) : null;
        return next != null && ask("PUT", path, next).status == 200;
    }

    /** A recorder may know the picture of its cameras only as one piece, and refuse the blocks of it ("notSupport"). */
    private void turnWhole(int channel, JSONObject values) throws IOException {
        for (String path : new String[] {"/ISAPI/Image/channels/" + channel, "/ISAPI/ContentMgmt/ImageProxy/channels/" + channel}) {
            Answer now = ask(path);
            String xml = now.status == 200 ? now.text() : "";
            String next = xml;
            for (java.util.Iterator<String> names = values.keys(); names.hasNext(); ) {
                String name = names.next();
                String put = with(next, name, values.optString(name));
                next = put == null ? next : put;
            }
            if (!next.equals(xml) && ask("PUT", path, next).status == 200) {
                return;
            }
        }
    }

    // ---- How well the recorder keeps what a camera sees ---------------------------------------------------------------------

    /** JSON { quality, rate, mostQuality, mostRate }: how little is left out, and how much a second may take (kbit); empty when it does not say. */
    JSONObject film(int channel) throws IOException, JSONException {
        JSONObject film = new JSONObject();
        String path = "/ISAPI/Streaming/channels/" + channel + "01";
        String now = ask(path).text();
        String can = ask(path + "/capabilities").text();
        String rate = tag(now, "vbrUpperCap");
        Matcher most = Pattern.compile("<vbrUpperCap[^>]*\\smax=\"(\\d+)\"").matcher(can);
        Matcher steps = Pattern.compile("<fixedQuality[^>]*\\sopt=\"([\\d,\\s]+)\"").matcher(can);
        if (!rate.matches("\\d{2,6}") || !most.find() || !steps.find()) {
            return film;
        }
        JSONArray qualities = new JSONArray();
        for (String step : steps.group(1).split(",")) {
            qualities.put(number(step));
        }
        return film.put("quality", number(tag(now, "fixedQuality"))).put("rate", number(rate)).put("mostRate", number(most.group(1)))
                .put("qualities", qualities);
    }

    /** Only when the owner chooses it himself: the disk is full sooner. */
    boolean film(int channel, int quality, int rate) throws IOException, JSONException {
        String path = "/ISAPI/Streaming/channels/" + channel + "01";
        Answer now = ask(path);
        String next = now.status == 200 ? with(now.text(), "fixedQuality", String.valueOf(quality)) : null;
        next = next == null ? null : with(next, "vbrUpperCap", String.valueOf(rate));
        if (next == null || ask("PUT", path, next).status != 200) {
            return false;
        }
        JSONObject after = film(channel);
        return after.optInt("quality") == quality && after.optInt("rate") == rate;
    }

    /** A still of a camera now, as JPEG; null when it gives none. */
    byte[] still(int channel) {
        for (String path : new String[] {"/ISAPI/Streaming/channels/" + channel + "02/picture",
                "/ISAPI/ContentMgmt/StreamingProxy/channels/" + channel + "01/picture"}) {
            try {
                Answer answer = ask(path);
                if (answer.status == 200 && answer.bytes.length > 1000 && (answer.bytes[0] & 0xFF) == 0xFF) {
                    return answer.bytes;
                }
            } catch (IOException none) {
                return null;
            }
        }
        return null;
    }

    static int number(String text) {
        try {
            return Integer.parseInt(text.trim());
        } catch (NumberFormatException none) {
            return 0;
        }
    }

    // ---- Finding it at home -----------------------------------------------------------------------------------------------

    /** Address by address: the recorders at home and the realm each one asks for a password with. */
    static Map<String, String> find() {
        Map<String, String> found = Collections.synchronizedMap(new HashMap<>());
        ExecutorService workers = Executors.newFixedThreadPool(32);
        CopyOnWriteArrayList<String> homes = new CopyOnWriteArrayList<>();
        try {
            for (NetworkInterface net : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                for (InterfaceAddress own : net.getInterfaceAddresses()) {
                    InetAddress address = own.getAddress();
                    if (address instanceof Inet4Address && address.isSiteLocalAddress()) {
                        homes.addIfAbsent(address.getHostAddress().replaceAll("\\.\\d+$", "."));
                    }
                }
            }
        } catch (IOException none) {
            return found;
        }
        for (String home : homes) {
            for (int last = 1; last < 255; last++) {
                String host = home + last;
                workers.execute(() -> {
                    String realm = realmOf(host);
                    if (realm != null) {
                        found.put(host, realm);
                    }
                });
            }
        }
        workers.shutdown();
        try {
            workers.awaitTermination(12, TimeUnit.SECONDS);
        } catch (InterruptedException hurry) {
            Thread.currentThread().interrupt();
        }
        workers.shutdownNow();
        return found;
    }

    /** Those of find() that speak a Hikvision recorder's own language: other makers' devices ask for a password too. */
    static java.util.List<String> recorders() {
        java.util.List<String> ours = new java.util.ArrayList<>();
        for (String host : new java.util.TreeSet<>(find().keySet())) {
            try (Socket socket = new Socket()) {
                socket.connect(new InetSocketAddress(host, 80), 1000);
                socket.setSoTimeout(2000);
                socket.getOutputStream().write(("GET /ISAPI/System/deviceInfo HTTP/1.1\r\nHost: " + host
                        + "\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.UTF_8));
                InputStream in = new BufferedInputStream(socket.getInputStream());
                String line = line(in);
                boolean asks = line.matches("HTTP/1\\.\\d 401.*");
                while (asks && !(line = line(in)).isEmpty()) {
                    if (line.toLowerCase(Locale.ROOT).matches("www-authenticate:\\s*digest.*")) {
                        ours.add(host);
                        break;
                    }
                }
            } catch (IOException another) {
                // It is something else.
            }
        }
        return ours;
    }

    private static String realmOf(String host) {
        try (Socket socket = new Socket()) {
            socket.connect(new InetSocketAddress(host, 554), 400);
            socket.setSoTimeout(1500);
            socket.getOutputStream().write(("DESCRIBE rtsp://" + host + ":554/Streaming/Channels/101 RTSP/1.0\r\nCSeq: 1\r\n\r\n")
                    .getBytes(StandardCharsets.UTF_8));
            byte[] head = new byte[2048];
            int length = socket.getInputStream().read(head);
            for (String line : new String(head, 0, Math.max(0, length), StandardCharsets.UTF_8).split("\r?\n")) {
                if (line.toLowerCase(Locale.ROOT).startsWith("www-authenticate:")) {
                    CamDigest digest = CamDigest.read(line.substring(17));
                    if (digest != null) {
                        return digest.realm;
                    }
                }
            }
        } catch (IOException nobody) {
            // Not a recorder.
        }
        return null;
    }
}
