package io.github.algnaas20.sdu;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.GregorianCalendar;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * What the recorder keeps and what it watches for (ISAPI); service/cameras/about.ts is the same on the Samsung. Changes
 * nothing but the detection of movement, and that only when the owner presses for it.
 */
final class CamAbout {
    private static final int PAGE = 40;
    private static final int MOST_PAGES = 4;
    private static final int MOST = 200;
    private static final int MOST_ASKS = 16;
    private static final long SHORTEST_MS = 1_800_000;
    /** A recording that only ran because it was time to, and not because something moved. */
    private static final Pattern USUAL = Pattern.compile("timing|cmr|manual|schedule|");
    private static final Pattern TELLS = Pattern.compile("<notificationMethod>\\s*center\\s*</notificationMethod>",
            Pattern.CASE_INSENSITIVE);
    private static final String CENTRE = "<EventTriggerNotification><id>center</id><notificationMethod>center"
            + "</notificationMethod></EventTriggerNotification>";

    private final CamRecorder asks;

    CamAbout(CamRecorder asks) {
        this.asks = asks;
    }

    private String text(String path) throws IOException {
        CamRecorder.Answer answer = asks.ask("GET", path, "");
        return answer.status == 200 ? answer.text() : "";
    }

    private static List<String> blocks(String xml, String name) {
        List<String> found = new ArrayList<>();
        Matcher block = Pattern.compile("<" + name + "(?:\\s[^>]*)?>(.*?)</" + name + ">", Pattern.DOTALL).matcher(xml);
        while (block.find()) {
            found.add(block.group(1));
        }
        return found;
    }

    /** The recorder writes the time on its own clock, which is the TV's, and calls it Z all the same. */
    private static long moment(String text) {
        Matcher part = Pattern.compile("(\\d+)-(\\d+)-(\\d+)T(\\d+):(\\d+):(\\d+)").matcher(text);
        return part.find() ? new GregorianCalendar(number(part, 1), number(part, 2) - 1, number(part, 3), number(part, 4),
                number(part, 5), number(part, 6)).getTimeInMillis() : 0;
    }

    private static int number(Matcher part, int group) {
        return Integer.parseInt(part.group(group));
    }

    private static String written(long moment) {
        Calendar at = new GregorianCalendar();
        at.setTimeInMillis(moment);
        return String.format(Locale.ROOT, "%04d-%02d-%02dT%02d:%02d:%02dZ", at.get(Calendar.YEAR), at.get(Calendar.MONTH) + 1,
                at.get(Calendar.DAY_OF_MONTH), at.get(Calendar.HOUR_OF_DAY), at.get(Calendar.MINUTE), at.get(Calendar.SECOND));
    }

    private String search(int channel, long from, long to, int position, int most) throws IOException {
        CamRecorder.Answer answer = asks.ask("POST", "/ISAPI/ContentMgmt/search",
                "<?xml version=\"1.0\" encoding=\"utf-8\"?><CMSearchDescription><searchID>C5D2A7E0-"
                + String.format(Locale.ROOT, "%04d-0000-0000-%012d", channel, from % 1_000_000_000_000L) + "</searchID><trackIDList><trackID>" + channel
                + "01</trackID></trackIDList><timeSpanList><timeSpan><startTime>" + written(from) + "</startTime><endTime>"
                + written(to) + "</endTime></timeSpan></timeSpanList><maxResults>" + most + "</maxResults><searchResultPostion>"
                + position + "</searchResultPostion><metadataList><metadataDescriptor>//recordType.meta.std-cgi.com"
                + "</metadataDescriptor></metadataList></CMSearchDescription>");
        return answer.status == 200 ? answer.text() : "";
    }

    /** JSON { disks?, motions, films, oldest?, app?, serial? }, as RecorderAbout in shared/cameras/cameras.ts. */
    JSONObject about(List<Integer> channels) throws IOException, JSONException {
        JSONArray disks = new JSONArray();
        String storage = text("/ISAPI/ContentMgmt/Storage");
        for (String disk : blocks(storage, "hdd")) {
            disks.put(new JSONObject().put("capacity", size(CamRecorder.tag(disk, "capacity")))
                    .put("free", size(CamRecorder.tag(disk, "freeSpace")))
                    .put("good", CamRecorder.tag(disk, "status").toLowerCase(Locale.ROOT).matches("ok|idle|sleeping|")));
        }
        JSONArray motions = new JSONArray();
        JSONArray films = new JSONArray();
        long oldest = 0;
        for (int channel : channels) {
            motions.put(new JSONObject().put("channel", channel)
                    .put("detects", "true".equalsIgnoreCase(CamRecorder.tag(text(motion(channel)), "enabled")))
                    .put("tells", TELLS.matcher(text(trigger(channel))).find()));
            JSONObject film = asks.film(channel);
            if (film.length() > 0) {
                films.put(film.put("channel", channel));
            }
            for (String first : blocks(search(channel, new GregorianCalendar(2015, 0, 1).getTimeInMillis(),
                    System.currentTimeMillis(), 0, 1), "searchMatchItem")) {
                long began = moment(CamRecorder.tag(first, "startTime"));
                oldest = began > 0 && (oldest == 0 || began < oldest) ? began : oldest;
                break;
            }
        }
        JSONObject about = new JSONObject().put("motions", motions).put("films", films);
        if (!storage.isEmpty()) {
            about.put("disks", disks);
        }
        if (oldest > 0) {
            about.put("oldest", oldest);
        }
        String cloud = text("/ISAPI/System/Network/EZVIZ");
        if (!cloud.isEmpty()) {
            about.put("app", new JSONObject().put("on", "true".equalsIgnoreCase(CamRecorder.tag(cloud, "enabled")))
                    .put("online", "true".equalsIgnoreCase(CamRecorder.tag(cloud, "registerStatus"))));
        }
        Matcher serial = Pattern.compile("[A-Z]\\d{8}(?=[A-Z]*$)")
                .matcher(CamRecorder.tag(text("/ISAPI/System/deviceInfo"), "serialNumber"));
        if (serial.find()) {
            about.put("serial", serial.group());
        }
        return about;
    }

    private static long size(String megabytes) {
        try {
            return Math.round(Double.parseDouble(megabytes));
        } catch (NumberFormatException none) {
            return 0;
        }
    }

    /** All there is in this time, as far as so many pages carry it; false when there is more. */
    private boolean between(int channel, long from, long to, List<String> items) throws IOException {
        for (int page = 0; page < MOST_PAGES; page++) {
            String found = search(channel, from, to, items.size(), PAGE);
            List<String> more = blocks(found, "searchMatchItem");
            items.addAll(more);
            if (more.isEmpty() || !"MORE".equalsIgnoreCase(CamRecorder.tag(found, "responseStatusStrg"))) {
                return true;
            }
        }
        return false;
    }

    // ---- The recorder's own log -------------------------------------------------------------------------------------------

    /** One line of it: something began or stopped to move at a camera. */
    static final class Line {
        final int channel;
        final String kind;
        final boolean begins;
        final long at;

        Line(int channel, String kind, boolean begins, long at) {
            this.channel = channel;
            this.kind = kind;
            this.begins = begins;
            this.at = at;
        }
    }

    private static final Pattern MOVES = Pattern.compile("(?i)motion|vmd|line|field|region|loiter|pir|human|people|person|face|vehicle");
    /** So close after each other it is still the same visit. */
    static final long SAME_MS = 45_000;
    private static final long USUAL_MS = 10_000;

    static List<Line> lines(String xml) {
        List<Line> lines = new ArrayList<>();
        for (String item : blocks(xml, "searchMatchItem")) {
            Matcher name = Pattern.compile("/Alarm/(\\w+?)(Start|Stop)(?:ed)?/[A-Za-z]*(\\d+)").matcher(CamRecorder.tag(item, "metaId"));
            long at = moment(CamRecorder.tag(item, "StartDateTime"));
            if (at > 0 && name.find() && MOVES.matcher(name.group(1)).find()) {
                String what = name.group(1).toLowerCase(Locale.ROOT);
                String kind = what.matches(".*(human|people|person|face).*") ? CamEvents.PERSON
                        : what.contains("vehicle") ? CamEvents.CAR : CamEvents.MOTION;
                int channel = number(name, 3);
                lines.add(new Line(channel > 32 ? channel - 32 : channel, kind, name.group(2).equals("Start"), at));
            }
        }
        return lines;
    }

    /** Null when this recorder keeps no such log, or does not show it to this user. */
    private String log(String what, long from, long to, int position) throws IOException {
        CamRecorder.Answer answer = asks.ask("POST", "/ISAPI/ContentMgmt/logSearch",
                "<?xml version=\"1.0\" encoding=\"utf-8\"?><CMSearchDescription><searchID>C5D2A7E0-0000-0001-0000-"
                + String.format(Locale.ROOT, "%012d", from % 1_000_000_000_000L) + "</searchID><metaId>log.std-cgi.com/" + what
                + "</metaId><timeSpanList><timeSpan><startTime>" + written(from) + "</startTime><endTime>" + written(to)
                + "</endTime></timeSpan></timeSpanList><maxResults>" + LOG_PAGE + "</maxResults><searchResultPostion>" + position
                + "</searchResultPostion></CMSearchDescription>");
        return answer.status == 200 ? answer.text() : null;
    }

    private static final int LOG_PAGE = 100;
    private static final int LOG_PAGES = 8;

    /** What began to move after this moment of the recorder's clock; null as above. */
    List<Line> movedSince(long since) throws IOException {
        String found = log("Alarm/motionStart", since, since + 86_400_000, 0);
        return found == null ? null : lines(found);
    }

    /** How far the recorder's clock is ahead of the TV's. */
    long ahead() throws IOException {
        long there = moment(CamRecorder.tag(text("/ISAPI/System/time"), "localTime"));
        return there == 0 ? 0 : there - System.currentTimeMillis();
    }

    /** Whether the recorder tells whoever listens of every movement at these cameras. */
    boolean tells(List<Integer> channels) throws IOException {
        for (int channel : channels) {
            if (!TELLS.matcher(text(trigger(channel))).find()) {
                return false;
            }
        }
        return true;
    }

    /** The visits in it, the newest first; null as above. */
    private List<JSONObject> visits(List<Integer> channels, long from, long to) throws IOException, JSONException {
        List<JSONObject> all = new ArrayList<>();
        long end = to;
        long span = Math.min(to - from, 12 * 3_600_000L);
        for (int asked = 0; end > from && all.size() < MOST && asked < MOST_ASKS; asked++) {
            // It begins with the oldest, and the newest are wanted: from the end back, a shorter time where much happened.
            long start = Math.max(from, end - span);
            List<Line> lines = new ArrayList<>();
            boolean whole = false;
            for (int page = 0, seen = 0; page < LOG_PAGES && !whole; page++) {
                String found = log("Alarm", start, end, seen);
                if (found == null) {
                    return null;
                }
                int more = blocks(found, "searchMatchItem").size();
                seen += more;
                lines.addAll(lines(found));
                whole = more == 0 || !"MORE".equalsIgnoreCase(CamRecorder.tag(found, "responseStatusStrg"));
            }
            if (!whole && span > SHORTEST_MS) {
                span /= 4;
                continue;
            }
            all.addAll(paired(channels, lines));
            end = start;
            span *= lines.size() <= LOG_PAGE ? 2 : 1;
        }
        return all;
    }

    /** Beginnings and ends put together to visits: [{ channel, kind, from, to }], the newest first. */
    static List<JSONObject> paired(List<Integer> channels, List<Line> lines) throws JSONException {
        List<JSONObject> visits = new ArrayList<>();
        java.util.Map<String, JSONObject> last = new java.util.HashMap<>();
        for (Line line : lines) {
            if (!channels.contains(line.channel)) {
                continue;
            }
            String key = line.channel + line.kind;
            JSONObject visit = last.get(key);
            boolean same = visit != null && line.at - visit.getLong("to") < SAME_MS;
            if (line.begins && !same) {
                visit = new JSONObject().put("channel", line.channel).put("kind", line.kind).put("from", line.at)
                        .put("to", line.at + USUAL_MS);
                last.put(key, visit);
                visits.add(0, visit);
            } else if (visit != null && (same || !line.begins)) {
                visit.put("to", Math.max(line.at + (line.begins ? USUAL_MS : 0), visit.getLong("from") + 1000));
            }
        }
        return visits;
    }

    /** What moved, the newest first: [{ channel, kind, from, to }]. Out of the recorder's log, or of what it kept for it. */
    JSONArray clips(List<Integer> channels, long from, long to) throws IOException, JSONException {
        List<JSONObject> all = new ArrayList<>();
        // The password is settled by a question without a body: some recorders lose the line over one they did not expect.
        asks.check();
        List<JSONObject> logged = visits(channels, from, to);
        if (logged != null && !logged.isEmpty()) {
            return new JSONArray(logged.subList(0, Math.min(MOST, logged.size())));
        }
        for (int channel : channels) {
            // The recorder begins with the oldest. Where it has more than fits, a shorter time is asked for, from the end back.
            Set<Long> kept = new HashSet<>();
            long end = to;
            long span = to - from;
            for (int asked = 0; end > from && kept.size() < MOST && asked < MOST_ASKS; asked++) {
                long start = Math.max(from, end - span);
                List<String> items = new ArrayList<>();
                if (!between(channel, start, end, items) && span > SHORTEST_MS) {
                    span /= 4;
                    continue;
                }
                for (String item : items) {
                    String kind = CamRecorder.tag(item, "metadataDescriptor").toLowerCase(Locale.ROOT);
                    long began = moment(CamRecorder.tag(item, "startTime"));
                    // One that lies on the border comes twice.
                    if (began > 0 && !USUAL.matcher(kind.substring(kind.lastIndexOf('/') + 1).trim()).matches() && kept.add(began)) {
                        all.add(new JSONObject().put("channel", channel).put("kind", CamEvents.MOTION).put("from", began)
                                .put("to", moment(CamRecorder.tag(item, "endTime"))));
                    }
                }
                end = start;
                // Quiet again: longer at once, or the asking ends before the first day does.
                span *= items.size() <= PAGE ? 4 : 1;
            }
        }
        all.sort((one, other) -> Long.compare(other.optLong("from"), one.optLong("from")));
        return new JSONArray(all.subList(0, Math.min(MOST, all.size())));
    }

    // ---- Movement ---------------------------------------------------------------------------------------------------------

    private static String motion(int channel) {
        return "/ISAPI/ContentMgmt/InputProxy/channels/" + channel + "/video/motionDetection";
    }

    private static String trigger(int channel) {
        return "/ISAPI/Event/triggers/VMD-" + channel;
    }

    /** Switches detection on for one camera and has the recorder tell of it; false when it does not let this user. */
    boolean watch(int channel) throws IOException {
        String detects = text(motion(channel));
        String tells = text(trigger(channel));
        if (detects.isEmpty() || tells.isEmpty()) {
            return false;
        }
        String lit = withMotion(detects);
        String told = withCentre(tells);
        return (lit.equals(detects) || asks.ask("PUT", motion(channel), lit).status == 200)
                && (told.equals(tells) || asks.ask("PUT", trigger(channel), told).status == 200);
    }

    /** Detection switched on, over the whole picture where no part of it was chosen yet; everything else as it was. */
    static String withMotion(String xml) {
        String lit = xml.replaceFirst("(<enabled>\\s*)false(\\s*</enabled>)", "$1true$2")
                .replaceFirst("(<sensitivityLevel>\\s*)0(\\s*</sensitivityLevel>)", "$160$2");
        Matcher map = Pattern.compile("(<gridMap>\\s*)(0+)(\\s*</gridMap>)").matcher(lit);
        if (!map.find()) {
            return lit;
        }
        int rows = CamRecorder.number(CamRecorder.tag(xml, "rowGranularity"));
        int columns = CamRecorder.number(CamRecorder.tag(xml, "columnGranularity"));
        rows = rows == 0 ? 18 : rows;
        columns = columns == 0 ? 22 : columns;
        int wide = map.group(2).length() / rows == 0 ? (columns + 3) / 4 : map.group(2).length() / rows;
        StringBuilder row = new StringBuilder();
        for (int digit = 0; digit < wide; digit++) {
            row.append(Integer.toHexString(0xF << 4 - Math.max(0, Math.min(4, columns - digit * 4)) & 0xF));
        }
        StringBuilder whole = new StringBuilder();
        for (int index = 0; index < rows; index++) {
            whole.append(row);
        }
        return lit.substring(0, map.start(2)) + whole + lit.substring(map.end(2));
    }

    /** "Notify Surveillance Center": only then does a movement reach whoever listens. What it did before it goes on doing. */
    static String withCentre(String xml) {
        if (TELLS.matcher(xml).find()) {
            return xml;
        }
        Matcher empty = Pattern.compile("<EventTriggerNotificationList([^>]*)/>").matcher(xml);
        if (empty.find()) {
            return empty.replaceFirst("<EventTriggerNotificationList$1>" + CENTRE + "</EventTriggerNotificationList>");
        }
        return xml.contains("</EventTriggerNotificationList>")
                ? xml.replace("</EventTriggerNotificationList>", CENTRE + "</EventTriggerNotificationList>")
                : xml.replace("</EventTrigger>", "<EventTriggerNotificationList>" + CENTRE
                        + "</EventTriggerNotificationList></EventTrigger>");
    }
}
