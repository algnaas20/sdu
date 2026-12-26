package io.github.algnaas20.sdu;

import android.content.Context;
import android.util.Log;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.security.GeneralSecurityException;
import java.util.Map;

/** Links SDU with the owner's recorder and keeps what the page shows of it up to date. Off the main thread. */
final class CamLink {
    private CamLink() {}

    private static void say(Context context, String status, JSONObject more) {
        JSONObject facts = CamStore.object(CamStore.read(context, CamStore.FACTS));
        try {
            facts.put("status", status);
            if (more != null) {
                for (java.util.Iterator<String> keys = more.keys(); keys.hasNext(); ) {
                    String key = keys.next();
                    facts.put(key, more.get(key));
                }
            }
        } catch (JSONException never) {
            return;
        }
        String text = facts.toString();
        if (!text.equals(CamStore.read(context, CamStore.FACTS))) {
            CamStore.write(context, CamStore.FACTS, text);
        }
    }

    /**
     * Tries the user once and keeps it only when the recorder takes it. An empty address: the recorder at home is looked
     * for, and where there are two (a camera with an address of its own is one as well) the next is tried. Gives back the
     * status.
     */
    static String link(Context context, String address, String user, String password) {
        if (!user.matches("[^\"\\\\\\p{Cntrl}]{1,64}") || password.isEmpty() || password.length() > 128) {
            return "refused";
        }
        say(context, "connecting", null);
        if (!address.trim().isEmpty()) {
            return linkAt(context, address.trim(), user, password);
        }
        String status = "unreachable";
        java.util.List<String> homes = CamRecorder.recorders();
        for (int index = 0; index < Math.min(3, homes.size()); index++) {
            status = linkAt(context, homes.get(index), user, password);
            if (status.equals("ready") || status.equals("locked")) {
                return status;
            }
        }
        if (homes.isEmpty()) {
            say(context, status, null);
        }
        return status;
    }

    private static String linkAt(Context context, String address, String user, String password) {
        String host = address;
        // A recorder with other ports is written address:web:pictures.
        String[] parts = host.split(":");
        host = parts[0];
        int web = parts.length > 1 ? CamRecorder.number(parts[1]) : 80;
        int port = parts.length > 2 ? CamRecorder.number(parts[2]) : 554;
        if (!host.matches("[A-Za-z0-9.-]{1,253}") || web < 1 || web > 65535 || port < 1 || port > 65535) {
            say(context, "unreachable", null);
            return "unreachable";
        }
        CamStore.Recorder wanted = new CamStore.Recorder(host, port, web, user, password, "");
        CamRecorder asks = new CamRecorder(wanted);
        try {
            asks.check();
            CamStore.link(context, new CamStore.Recorder(host, port, web, user, password, asks.realm()));
            say(context, "ready", asks.facts().put("address", host));
            return "ready";
        } catch (CamRecorder.Locked locked) {
            say(context, "locked", null);
            return "locked";
        } catch (CamStream.Refused no) {
            say(context, "refused", null);
            return "refused";
        } catch (IOException | JSONException gone) {
            Log.w("SDU", "Cameras: " + gone);
            say(context, "unreachable", null);
            return "unreachable";
        } catch (GeneralSecurityException broken) {
            Log.w("SDU", "Cameras: " + broken);
            say(context, "none", null);
            return "none";
        }
    }

    /** Which cameras there are now; a recorder that went to another address is found again. */
    static void refresh(Context context) {
        CamStore.Recorder recorder = CamStore.recorder(context);
        if (recorder == null) {
            return;
        }
        for (int times = 0; times < 2; times++) {
            try {
                CamRecorder asks = new CamRecorder(recorder);
                say(context, "ready", asks.facts().put("address", recorder.host));
                return;
            } catch (CamRecorder.Locked locked) {
                say(context, "locked", null);
                return;
            } catch (CamStream.Refused no) {
                say(context, "refused", null);
                return;
            } catch (IOException | JSONException gone) {
                Log.i("SDU", "Cameras: " + gone);
                CamStore.Recorder there = times == 0 ? moved(context, recorder) : recorder;
                if (there == recorder) {
                    say(context, "unreachable", null);
                    return;
                }
                recorder = there;
            }
        }
    }

    /** The same recorder at the address it has now, kept from here on; the one given when it is nowhere else. */
    static CamStore.Recorder moved(Context context, CamStore.Recorder recorder) {
        if (recorder.realm.isEmpty()) {
            return recorder;
        }
        for (Map.Entry<String, String> one : CamRecorder.find().entrySet()) {
            if (one.getValue().equals(recorder.realm) && !one.getKey().equals(recorder.host)) {
                CamStore.Recorder there = recorder.at(one.getKey());
                try {
                    CamStore.link(context, there);
                } catch (GeneralSecurityException | IOException full) {
                    return recorder;
                }
                return there;
            }
        }
        return recorder;
    }
}
