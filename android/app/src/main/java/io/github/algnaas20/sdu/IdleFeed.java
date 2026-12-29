package io.github.algnaas20.sdu;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.SimpleTimeZone;
import java.util.TimeZone;

/**
 * What the idle card says, as the page last told it (SaduIdle/idleFeed.ts): words ready to draw, with the
 * times they are true for, some days ahead. So the card is right all night and over any app, without a page running.
 */
final class IdleFeed {
    static final class Prayer {
        String name = "—";
        String time = "";
        long at;
        long before;
        /** Imsak or iftar, in Ramadan. */
        String fasting = "";
    }

    final boolean rtl;
    final boolean showTime;
    final boolean showDate;
    private final JSONObject data;
    private final TimeZone zone;

    IdleFeed(String text) {
        JSONObject parsed;
        try {
            parsed = new JSONObject(text);
        } catch (JSONException missing) {
            parsed = new JSONObject();
        }
        data = parsed;
        rtl = data.optBoolean("rtl", true);
        showTime = data.optBoolean("showTime", true);
        showDate = data.optBoolean("showDate", true);
        zone = TimeZone.getTimeZone(data.optString("zone", "Asia/Riyadh"));
    }

    /** The page's own table knows this day's clock; an older TV's may still hold a summer time that is gone. */
    private TimeZone zoneAt(long now) {
        JSONObject day = day(now);
        return day != null && day.has("offset") ? new SimpleTimeZone(day.optInt("offset"), "SDU") : zone;
    }

    String clock(long now) {
        SimpleDateFormat format = new SimpleDateFormat(data.optBoolean("hour24") ? "HH:mm" : "h:mm", Locale.US);
        format.setTimeZone(zoneAt(now));
        return format.format(new Date(now));
    }

    String period(long now) {
        if (data.optBoolean("hour24")) {
            return "";
        }
        java.util.Calendar at = java.util.Calendar.getInstance(zoneAt(now));
        at.setTimeInMillis(now);
        return data.optString(at.get(java.util.Calendar.HOUR_OF_DAY) < 12 ? "am" : "pm");
    }

    private JSONArray list(String name) {
        JSONArray list = data.optJSONArray(name);
        return list == null ? new JSONArray() : list;
    }

    /** The day under way: its two dates and the age of its moon; null once the feed is older than its last day. */
    JSONObject day(long now) {
        JSONArray days = list("days");
        for (int i = days.length() - 1; i >= 0; i--) {
            JSONObject day = days.optJSONObject(i);
            if (day != null && day.optLong("from") <= now) {
                return now < day.optLong("to") ? day : null;
            }
        }
        return null;
    }

    Prayer prayer(long now) {
        JSONArray all = list("prayers");
        Prayer next = new Prayer();
        for (int i = 0; i < all.length(); i++) {
            JSONObject entry = all.optJSONObject(i);
            if (entry == null) {
                continue;
            }
            long at = entry.optLong("at");
            if (at <= now) {
                next.before = at;
            } else {
                next.at = at;
                next.name = entry.optString("name");
                next.time = entry.optString("time");
                next.fasting = entry.optString("fasting");
                return next;
            }
        }
        return next;
    }

    /** The first line that is true now: the weather, or a game. */
    private JSONObject standing(String name, long now) {
        JSONArray all = list(name);
        for (int i = 0; i < all.length(); i++) {
            JSONObject entry = all.optJSONObject(i);
            if (entry != null && now < entry.optLong("until")) {
                return entry;
            }
        }
        return null;
    }

    JSONObject weather(long now) {
        return standing("weather", now);
    }

    JSONObject match(long now) {
        return standing("matches", now);
    }

    /** The quiet hours of the night. */
    boolean calm(long now) {
        JSONObject hours = standing("calm", now);
        return hours != null && hours.optBoolean("calm");
    }

    /** A game is on: the page is asked every minute instead of every ten. */
    boolean live(long now) {
        JSONObject match = match(now);
        return match != null && match.optBoolean("live");
    }
}
