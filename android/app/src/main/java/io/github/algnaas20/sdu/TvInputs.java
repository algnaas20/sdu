package io.github.algnaas20.sdu;

import android.content.Context;
import android.content.Intent;
import android.media.tv.TvContract;
import android.media.tv.TvInputInfo;
import android.media.tv.TvInputManager;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The plugs of the TV, for Home's page and for the panel on the remote's source key. */
final class TvInputs {
    static final class Input {
        String id = "";
        int type;
        /** HDMI 1, 2, 3; 0 for everything else. */
        int number;
        /** The owner's own name for it, or the device's. */
        String name = "";
        boolean connected;
    }

    private TvInputs() {}

    /** Sorts hardware inputs by the number at the end of their id (TCL: .../HW15 is HDMI 1). */
    private static int portNumber(String id) {
        Matcher digits = Pattern.compile("(\\d+)$").matcher(id);
        return digits.find() ? Integer.parseInt(digits.group(1)) : Integer.MAX_VALUE;
    }

    /** HDMI in port order, then the older plugs and the aerial. */
    static List<Input> read(Context context) {
        List<Input> inputs = new ArrayList<>();
        TvInputManager tv = context.getSystemService(TvInputManager.class);
        if (tv == null) {
            return inputs;
        }
        List<TvInputInfo> ports = new ArrayList<>();
        Map<String, String> devices = new LinkedHashMap<>();
        for (TvInputInfo info : tv.getTvInputList()) {
            if (info.getParentId() == null) {
                ports.add(info);
            } else if (info.getType() == TvInputInfo.TYPE_HDMI) {
                // A device found over HDMI-CEC (e.g. a console) is a child input whose label names its port.
                devices.put(info.getParentId(), String.valueOf(info.loadLabel(context)));
            }
        }
        ports.sort((a, b) -> {
            boolean first = a.getType() == TvInputInfo.TYPE_HDMI;
            boolean second = b.getType() == TvInputInfo.TYPE_HDMI;
            return first != second ? (first ? -1 : 1) : Integer.compare(portNumber(a.getId()), portNumber(b.getId()));
        });
        int hdmi = 0;
        for (TvInputInfo info : ports) {
            Input input = new Input();
            input.id = info.getId();
            input.type = info.getType();
            input.number = input.type == TvInputInfo.TYPE_HDMI ? ++hdmi : 0;
            // A device on standby (TCL reports most HDMI devices so) is still plugged in.
            input.connected = tv.getInputState(info.getId()) != TvInputManager.INPUT_STATE_DISCONNECTED;
            CharSequence custom = info.loadCustomLabel(context);
            String name = custom != null && custom.length() > 0 ? custom.toString() : devices.get(info.getId());
            if (name != null) {
                input.name = name;
            } else if (input.number == 0) {
                input.name = String.valueOf(info.loadLabel(context));
            }
            inputs.add(input);
        }
        return inputs;
    }

    /** Full screen in the TV's own player. */
    static Intent show(String id) {
        return new Intent(Intent.ACTION_VIEW, TvContract.buildChannelUriForPassthroughInput(id))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }
}
