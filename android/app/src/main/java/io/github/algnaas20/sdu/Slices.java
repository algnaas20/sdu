package io.github.algnaas20.sdu;

import android.annotation.TargetApi;
import android.app.PendingIntent;
import android.app.slice.Slice;
import android.app.slice.SliceItem;
import android.app.slice.SliceManager;
import android.app.slice.SliceSpec;
import android.content.Context;
import android.net.Uri;
import android.os.Build;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * The settings pages other parts of the TV offer to its own settings app (picture, sound and inputs of TCL): Android
 * lets the TV's Home app read them too. One page is a "slice", rows of plain items; what each item means stands in its
 * hints and subtypes (Android's TvSettings, TwoPanelSettingsLib, SlicePreferencesUtil).
 */
@TargetApi(Build.VERSION_CODES.P)
final class Slices {
    /** Of its own, because Android 8 does not know these classes and must never load them. */
    private static final class Kinds {
        static final Set<SliceSpec> ALL = new HashSet<>(Arrays.asList(
                new SliceSpec("androidx.slice.LIST", 1), new SliceSpec("androidx.slice.BASIC", 1)));
    }

    static final class Row {
        String key = "";
        String title = "";
        String subtitle = "";
        String help = "";
        String group = "";
        String target = "";
        boolean enabled = true;
        boolean selectable = true;
        boolean category;
        /** 0 switch, 1 check mark, 2 radio button; -1 when the row is none of them. */
        int button = -1;
        boolean on;
        PendingIntent toggle;
        PendingIntent press;
        PendingIntent after;
    }

    static final class Page {
        String title = "";
        String focused = "";
        final List<Row> rows = new ArrayList<>();
    }

    private Slices() {}

    /** Null when the TV has no such page or does not let SDU read it. */
    static Page read(Context context, String uri) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
            return null;
        }
        SliceManager manager = context.getSystemService(SliceManager.class);
        if (manager == null) {
            return null;
        }
        Slice slice;
        try {
            slice = manager.bindSlice(Uri.parse(uri), Kinds.ALL);
        } catch (RuntimeException refused) {
            return null;
        }
        if (slice == null) {
            return null;
        }
        Page page = new Page();
        for (SliceItem item : slice.getItems()) {
            String type = item.getSubType();
            if (!SliceItem.FORMAT_SLICE.equals(item.getFormat()) || type == null) {
                continue;
            }
            if (type.equals("TYPE_PREFERENCE_SCREEN_TITLE")) {
                page.title = row(item.getSlice()).title;
            } else if (type.equals("TYPE_FOCUSED_PREFERENCE")) {
                page.focused = row(item.getSlice()).key;
            } else if (type.startsWith("TYPE_PREFERENCE")) {
                Row row = row(item.getSlice());
                row.category = type.equals("TYPE_PREFERENCE_CATEGORY");
                page.rows.add(row);
            }
        }
        return page;
    }

    private static Row row(Slice slice) {
        Row row = new Row();
        for (SliceItem item : slice.getItems()) {
            String type = item.getSubType() == null ? "" : item.getSubType();
            String format = item.getFormat();
            if (SliceItem.FORMAT_TEXT.equals(format)) {
                String text = String.valueOf(item.getText()).trim();
                switch (type) {
                    case "TAG_KEY": row.key = text; break;
                    case "TAG_TARGET_URI": row.target = text; break;
                    case "TAG_RADIO_GROUP": row.group = text; break;
                    case "extra_preference_info_text": row.help = text; break;
                    case "":
                        if (item.hasHint(Slice.HINT_TITLE) && row.title.isEmpty()) {
                            row.title = text;
                        } else if (row.subtitle.isEmpty()) {
                            row.subtitle = text;
                        }
                        break;
                    default: break;
                }
            } else if (SliceItem.FORMAT_INT.equals(format)) {
                switch (type) {
                    case "SUBTYPE_IS_ENABLED": row.enabled = item.getInt() == 1; break;
                    case "SUBTYPE_IS_SELECTABLE": row.selectable = item.getInt() == 1; break;
                    case "SUBTYPE_BUTTON_STYLE": row.button = item.getInt(); break;
                    default: break;
                }
            } else if (SliceItem.FORMAT_SLICE.equals(format)) {
                action(row, type, item.getSlice());
            } else if (SliceItem.FORMAT_ACTION.equals(format)) {
                action(row, type, item);
            }
        }
        return row;
    }

    private static void action(Row row, String type, Slice slice) {
        for (SliceItem item : slice.getItems()) {
            if (SliceItem.FORMAT_ACTION.equals(item.getFormat())) {
                action(row, type, item);
            } else if (SliceItem.FORMAT_SLICE.equals(item.getFormat())) {
                action(row, type, item.getSlice());
            }
        }
    }

    private static void action(Row row, String type, SliceItem item) {
        if (type.equals("SUBTYPE_INTENT")) {
            row.press = item.getAction();
        } else if (type.equals("SUBTYPE_FOLLOWUP_INTENT")) {
            row.after = item.getAction();
        } else {
            Slice inner = item.getSlice();
            boolean toggles = Slice.SUBTYPE_TOGGLE.equals(item.getSubType());
            if (inner != null) {
                for (SliceItem part : inner.getItems()) {
                    toggles |= Slice.SUBTYPE_TOGGLE.equals(part.getSubType());
                }
                row.on = inner.getHints().contains(Slice.HINT_SELECTED);
            }
            row.on |= item.hasHint(Slice.HINT_SELECTED);
            row.toggle = item.getAction();
            if (row.button < 0 && toggles) {
                row.button = 0;
            }
        }
    }

    /** Everything as it came, for a look from the PC (dumpsys activity service). */
    static void dump(Slice slice, java.io.PrintWriter out, String indent) {
        for (SliceItem item : slice.getItems()) {
            String value;
            switch (item.getFormat()) {
                case SliceItem.FORMAT_TEXT: value = String.valueOf(item.getText()); break;
                case SliceItem.FORMAT_INT: value = String.valueOf(item.getInt()); break;
                case SliceItem.FORMAT_LONG: value = String.valueOf(item.getLong()); break;
                default: value = ""; break;
            }
            out.println(indent + item.getFormat() + " sub=" + item.getSubType() + " " + item.getHints() + " " + value);
            if (SliceItem.FORMAT_SLICE.equals(item.getFormat()) || SliceItem.FORMAT_ACTION.equals(item.getFormat())) {
                Slice inner = item.getSlice();
                if (inner != null) {
                    out.println(indent + "  hints " + inner.getHints());
                    dump(inner, out, indent + "    ");
                }
            }
        }
    }

    static void dump(Context context, String uri, java.io.PrintWriter out) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
            out.println("Android 8 has no such pages");
            return;
        }
        try {
            Slice slice = context.getSystemService(SliceManager.class).bindSlice(Uri.parse(uri), Kinds.ALL);
            if (slice == null) {
                out.println("null " + uri);
            } else {
                dump(slice, out, "");
            }
        } catch (RuntimeException error) {
            out.println(uri + " " + error);
        }
    }
}
