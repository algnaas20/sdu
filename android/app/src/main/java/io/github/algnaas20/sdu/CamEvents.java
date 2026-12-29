package io.github.algnaas20.sdu;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.Locale;

/**
 * What the cameras saw: a person or a car, where, from when to when. The recorder repeats itself every second while
 * something is there; here that is one line. Kept on the TV, the newest first.
 */
final class CamEvents {
    static final String PERSON = "person";
    static final String CAR = "car";
    static final String MOTION = "motion";
    private static final int MOST = 200;
    /** Quiet for so long and the next is another one. */
    static final long ONE_MS = 12_000;
    private static final long SAVE_MS = 5_000;

    static final class Seen {
        final int channel;
        final String kind;

        /** When, on the recorder's clock, because what it kept is asked for by that one; 0 when it does not say. */
        final long at;

        Seen(int channel, String kind, long at) {
            this.channel = channel;
            this.kind = kind;
            this.at = at;
        }
    }

    private final Context context;
    private final JSONArray all;
    private long savedAt;

    CamEvents(Context context) {
        this.context = context;
        all = CamStore.list(CamStore.read(context, CamStore.EVENTS));
    }

    /** What one message of the recorder means; null for its heartbeat and for what is no picture's business. */
    static Seen read(String xml) {
        if (!"active".equalsIgnoreCase(CamRecorder.tag(xml, "eventState"))) {
            return null;
        }
        String type = CamRecorder.tag(xml, "eventType").toLowerCase(Locale.ROOT);
        String target = (CamRecorder.tag(xml, "detectionTarget") + " " + CamRecorder.tag(xml, "targetType") + " "
                + CamRecorder.tag(xml, "object_type")).toLowerCase(Locale.ROOT);
        int channel = CamRecorder.number(CamRecorder.tag(xml, "channelID"));
        if (channel == 0) {
            channel = CamRecorder.number(CamRecorder.tag(xml, "dynChannelID"));
        }
        // A recorder counts its network cameras from 33 in some messages.
        channel = channel > 32 ? channel - 32 : channel;
        if (channel <= 0) {
            return null;
        }
        long at = CamAbout.moment(CamRecorder.tag(xml, "dateTime"));
        if (target.contains("human") || target.contains("person") || type.contains("face") || type.equals("humanattribute")) {
            return new Seen(channel, PERSON, at);
        }
        if (target.contains("vehicle") || type.contains("vehicle") || type.equals("anpr")) {
            return new Seen(channel, CAR, at);
        }
        return type.equals("vmd") || type.contains("linedetection") || type.contains("fielddetection")
                || type.contains("region") || type.equals("loitering") ? new Seen(channel, MOTION, at) : null;
    }

    /** True when this is a new one and not the same still going on. */
    synchronized boolean add(Seen seen, long now) {
        try {
            for (int index = 0; index < Math.min(all.length(), 12); index++) {
                JSONObject one = all.getJSONObject(index);
                if (one.getInt("channel") == seen.channel && one.getString("kind").equals(seen.kind)
                        && now - one.optLong("to", one.getLong("from")) < ONE_MS) {
                    one.put("to", now);
                    if (now - savedAt > SAVE_MS) {
                        save(now);
                    }
                    return false;
                }
            }
            JSONArray more = new JSONArray();
            more.put(new JSONObject().put("channel", seen.channel).put("kind", seen.kind).put("from", now).put("to", now));
            for (int index = 0; index < Math.min(all.length(), MOST - 1); index++) {
                more.put(all.get(index));
            }
            while (all.length() > 0) {
                all.remove(0);
            }
            for (int index = 0; index < more.length(); index++) {
                all.put(more.get(index));
            }
            save(now);
            return true;
        } catch (JSONException broken) {
            return false;
        }
    }

    private void save(long now) {
        savedAt = now;
        CamStore.write(context, CamStore.EVENTS, all.toString());
    }
}
