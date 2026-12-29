package io.github.algnaas20.sdu;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Watches the scores while a team of his plays, from the plan Home leaves (shared/goals/goals.ts, GoalPlan), and says when
 * it scores. At any other time nothing is asked of the network. The same sums as shared/goals/goals.ts, which has their
 * tests. Main thread, but for the asking.
 */
final class GoalWatch {
    interface Teller {
        void goal(PrayerWatch.Moment moment);
    }

    static final String PLAN = "goal-plan.json";
    private static final String SCORES = "https://site.api.espn.com/apis/site/v2/sports/soccer/";
    private static final String BOARD = "[a-z0-9._-]+/scoreboard\\?dates=\\d{8}";
    private static final long EARLY_MS = 2 * 60_000;
    private static final long GAME_MS = 200 * 60_000;
    /** After a longer silence what changed meanwhile is old. */
    private static final long SILENT_MS = 5 * 60_000;
    private static final long LOOK_MS = 30_000;
    /** The clock of a waiting task stands still while the TV sleeps. */
    private static final long IDLE_MS = 20 * 60_000;
    private static final int MOST = 2 * 1024 * 1024;

    private final Context context;
    private final Teller teller;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable look = this::look;
    /** By game: home, away, and when it was seen. */
    private final Map<String, long[]> known = new HashMap<>();
    private final Set<String> over = new HashSet<>();
    private JSONObject plan = new JSONObject();
    private boolean asking;
    private boolean stopped;
    /** The clock of a waiting task stood still while the TV slept, and a game may be on. */
    private final BroadcastReceiver awake = new BroadcastReceiver() {
        @Override
        public void onReceive(Context from, Intent intent) {
            look();
        }
    };

    GoalWatch(Context context, Teller teller) {
        this.context = context;
        this.teller = teller;
        context.registerReceiver(awake, new IntentFilter(Intent.ACTION_SCREEN_ON));
    }

    /** Whether he wants to hear of goals at all: then the service has to be there. */
    static boolean wanted(Context context) {
        String alerts = CamStore.object(CamStore.read(context, PLAN)).optString("alerts", "off");
        return !alerts.equals("off") && !alerts.isEmpty();
    }

    /** Home left another plan. */
    void choose() {
        plan = CamStore.object(CamStore.read(context, PLAN));
        look();
    }

    void stop() {
        stopped = true;
        context.unregisterReceiver(awake);
        main.removeCallbacksAndMessages(null);
    }

    String alerts() {
        return plan.optString("alerts", "off");
    }

    boolean quietOver(String app) {
        JSONArray apps = plan.optJSONArray("except");
        for (int index = 0; apps != null && index < apps.length(); index++) {
            if (app.equals(apps.optString(index))) {
                return true;
            }
        }
        return false;
    }

    private void look() {
        main.removeCallbacks(look);
        JSONArray games = plan.optJSONArray("games");
        if (stopped || alerts().equals("off") || games == null || games.length() == 0) {
            return;
        }
        long now = System.currentTimeMillis();
        long next = IDLE_MS;
        List<JSONObject> on = new ArrayList<>();
        for (int index = 0; index < games.length(); index++) {
            JSONObject game = games.optJSONObject(index);
            long at = game == null ? 0 : game.optLong("at");
            if (at - EARLY_MS > now) {
                next = Math.min(next, at - EARLY_MS - now + 1000);
            } else if (now < at + GAME_MS && !over.contains(game.optString("id"))) {
                on.add(game);
                next = LOOK_MS;
            }
        }
        if (!on.isEmpty() && !asking && context.getSystemService(PowerManager.class).isInteractive()) {
            ask(on);
        }
        main.postDelayed(look, next);
    }

    private void ask(List<JSONObject> games) {
        asking = true;
        new Thread(() -> {
            Set<String> paths = new LinkedHashSet<>();
            for (JSONObject game : games) {
                String path = game.optString("path");
                if (path.matches(BOARD)) {
                    paths.add(path);
                }
            }
            Map<String, JSONObject> events = new HashMap<>();
            for (String path : paths) {
                try {
                    JSONArray board = new JSONObject(read(path)).optJSONArray("events");
                    for (int index = 0; board != null && index < board.length(); index++) {
                        JSONObject event = board.optJSONObject(index);
                        if (event != null) {
                            events.put(event.optString("id"), event);
                        }
                    }
                } catch (IOException | JSONException later) {
                    Log.w("SDU", "Scores: " + later.getMessage());
                }
            }
            main.post(() -> {
                asking = false;
                if (!stopped) {
                    for (JSONObject game : games) {
                        weigh(game, events.get(game.optString("id")));
                    }
                }
            });
        }, "sdu-goals").start();
    }

    private static String read(String path) throws IOException {
        HttpURLConnection line = (HttpURLConnection) new URL(SCORES + path).openConnection();
        line.setConnectTimeout(15_000);
        line.setReadTimeout(15_000);
        try (InputStream from = line.getInputStream()) {
            ByteArrayOutputStream all = new ByteArrayOutputStream();
            byte[] part = new byte[16_384];
            for (int count = from.read(part); count > 0; count = from.read(part)) {
                all.write(part, 0, count);
                if (all.size() > MOST) {
                    throw new IOException("too long");
                }
            }
            return all.toString("UTF-8");
        } finally {
            line.disconnect();
        }
    }

    private static int score(JSONObject event, String team) {
        JSONArray games = event.optJSONArray("competitions");
        JSONObject first = games == null ? null : games.optJSONObject(0);
        JSONArray sides = first == null ? null : first.optJSONArray("competitors");
        for (int index = 0; sides != null && index < sides.length(); index++) {
            JSONObject side = sides.optJSONObject(index);
            JSONObject who = side == null ? null : side.optJSONObject("team");
            if (who != null && team.equals(who.optString("id"))) {
                String score = side.optString("score");
                return score.matches("\\d{1,3}") ? Integer.parseInt(score) : -1;
            }
        }
        return -1;
    }

    /** The first look at a game only tells how it stands; a goal that was taken back is told to nobody. */
    private void weigh(JSONObject game, JSONObject event) {
        JSONObject home = game.optJSONObject("home");
        JSONObject away = game.optJSONObject("away");
        if (event == null || home == null || away == null) {
            return;
        }
        int one = score(event, home.optString("id"));
        int other = score(event, away.optString("id"));
        if (one < 0 || other < 0) {
            return;
        }
        String id = game.optString("id");
        long now = System.currentTimeMillis();
        long[] before = known.put(id, new long[] {one, other, now});
        JSONObject status = event.optJSONObject("status");
        JSONObject type = status == null ? null : status.optJSONObject("type");
        if (type != null && type.optString("state").equals("post")) {
            over.add(id);
        }
        if (before == null || now - before[2] > SILENT_MS) {
            return;
        }
        JSONObject scorer = one > before[0] && home.optBoolean("mine") ? home
                : other > before[1] && away.optBoolean("mine") ? away : null;
        if (scorer != null) {
            teller.goal(moment(plan.optString("word") + " " + scorer.optString("name"),
                    home.optString("name") + " " + one + " - " + other + " " + away.optString("name"),
                    status == null ? "" : status.optString("displayClock")));
        }
    }

    static PrayerWatch.Moment moment(String what, String score, String minute) {
        PrayerWatch.Moment moment = new PrayerWatch.Moment();
        moment.goal = true;
        moment.title = what;
        moment.name = "";
        moment.stop = score;
        moment.time = minute;
        return moment;
    }
}
