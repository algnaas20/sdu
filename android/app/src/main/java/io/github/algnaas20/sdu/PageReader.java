package io.github.algnaas20.sdu;

import android.graphics.Rect;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityNodeInfo.RangeInfo;

import java.util.ArrayList;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Map;

/**
 * Reads the page the TV's own settings app has on the screen, so that {@link SettingsSkin} can draw the same page in
 * SDU's look: its title, its rows with what they say and stand on, and where the remote stands. Only ever asked about
 * settings apps, and nothing of it is kept.
 */
final class PageReader {
    static final class Page {
        String title = "";
        final List<TvSettings.Setting> rows = new ArrayList<>();
        /** What stands behind a row on the TV's own page, to send the remote there and to press it. */
        final Map<TvSettings.Setting, AccessibilityNodeInfo> nodes = new IdentityHashMap<>();

        private void put(int index, TvSettings.Setting row) {
            nodes.put(row, nodes.remove(rows.get(index)));
            rows.set(index, row);
        }

        /** The row the remote stands on; -1 when it stands on none. */
        int focus = -1;
        /** The row says so itself, and not only something in it. */
        private boolean sure;
        /** What the page takes of the screen. */
        final Rect bounds = new Rect();
        /** A field is being typed in: the TV's keyboard is up. */
        boolean typing;
        /** A list to pick one from; the TV opens it on the one that is chosen, and says it nowhere else. */
        boolean choice;
        /** Only a slider at the bottom, so that the film can be seen while it is moved. */
        boolean strip;
    }

    private static final int DEEPEST = 40;

    private PageReader() {}

    /** Null when nothing of a page can be made out yet, or when it shows a code for the phone, which has to be seen. */
    static Page read(AccessibilityNodeInfo root, int screenWidth, boolean wholeScreen) {
        if (code(root, 0)) {
            return null;
        }
        Page page = new Page();
        AccessibilityNodeInfo focused = root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT);
        if (focused == null) {
            focused = standing(root, 0);
        }
        AccessibilityNodeInfo part = focused == null ? root : panel(focused, root);
        AccessibilityNodeInfo slider = named(root, "seek_bar_array_view", 0);
        if (slider != null) {
            page.strip = true;
            page.bounds.set(place(slider.getParent() == null ? slider : slider.getParent()));
            gather(slider, page, 0);
            return page.rows.isEmpty() ? null : page;
        }
        page.choice = named(root, "lv_popview_list", 0) != null;
        bounds(part, root, screenWidth, page.bounds);
        if (wholeScreen && page.bounds.width() > screenWidth * 3 / 5) {
            page.bounds.set(place(root));
        }
        gather(part, page, 0);
        if (page.title.isEmpty() && part != root) {
            Page whole = new Page();
            gather(root, whole, 0);
            page.title = whole.title;
        }
        if (page.title.isEmpty()) {
            // A question: its answers lead nowhere further in, so they carry no arrow.
            for (int index = 0; index < page.rows.size(); index++) {
                TvSettings.Setting row = page.rows.get(index);
                if (row.kind == TvSettings.Kind.PAGE) {
                    TvSettings.Setting answer = new TvSettings.Setting(row.id, row.name, TvSettings.Kind.FACTS);
                    answer.shown = row.shown;
                    answer.enabled = row.enabled;
                    page.put(index, answer);
                }
            }
        }
        if (page.choice) {
            for (int index = 0; index < page.rows.size(); index++) {
                TvSettings.Setting row = page.rows.get(index);
                TvSettings.Setting one = new TvSettings.Setting(row.id, row.name, TvSettings.Kind.CHOICE);
                one.help = row.help.isEmpty() ? row.shown : row.help;
                one.enabled = row.enabled;
                page.put(index, one);
            }
        }
        return page.rows.isEmpty() ? null : page;
    }

    /** What is on in the list to pick from that is open; empty while there is none. */
    static String chosen(AccessibilityNodeInfo root) {
        // By what it is: names of parts are only told to this service while it reads a page.
        if (type(root).endsWith("ListView")) {
            for (int index = 0; index < root.getChildCount(); index++) {
                AccessibilityNodeInfo row = root.getChild(index);
                if (row != null && row.isSelected()) {
                    Parts parts = new Parts();
                    parts(row, parts, 0);
                    return parts.name;
                }
            }
            return "";
        }
        for (int index = 0; index < root.getChildCount(); index++) {
            AccessibilityNodeInfo child = root.getChild(index);
            String found = child == null ? "" : chosen(child);
            if (!found.isEmpty()) {
                return found;
            }
        }
        return "";
    }

    /** The first words on a page, to tell it from the next one. */
    static String first(AccessibilityNodeInfo node) {
        return first(node, 12);
    }

    private static String first(AccessibilityNodeInfo node, int depth) {
        String own = node == null ? "" : text(node);
        for (int at = 0; node != null && own.isEmpty() && depth > 0 && at < node.getChildCount(); at++) {
            own = first(node.getChild(at), depth - 1);
        }
        return own;
    }

    private static AccessibilityNodeInfo named(AccessibilityNodeInfo node, String id, int depth) {
        if (id(node).equals(id)) {
            return node;
        }
        for (int index = 0; depth < DEEPEST && index < node.getChildCount(); index++) {
            AccessibilityNodeInfo child = node.getChild(index);
            AccessibilityNodeInfo found = child == null ? null : named(child, id, depth + 1);
            if (found != null) {
                return found;
            }
        }
        return null;
    }

    private static boolean code(AccessibilityNodeInfo node, int depth) {
        if (type(node).endsWith("ImageView") && node.isVisibleToUser()) {
            String says = (id(node) + " " + node.getContentDescription()).toLowerCase(java.util.Locale.ROOT);
            Rect place = place(node);
            return says.contains("qr") && place.width() > 120 && place.height() > 120;
        }
        for (int index = 0; depth < DEEPEST && index < node.getChildCount(); index++) {
            AccessibilityNodeInfo child = node.getChild(index);
            if (child != null && code(child, depth + 1)) {
                return true;
            }
        }
        return false;
    }

    private static Rect place(AccessibilityNodeInfo node) {
        Rect place = new Rect();
        node.getBoundsInScreen(place);
        return place;
    }

    private static String id(AccessibilityNodeInfo node) {
        String id = node.getViewIdResourceName();
        return id == null ? "" : id.substring(id.indexOf('/') + 1);
    }

    private static String text(AccessibilityNodeInfo node) {
        CharSequence text = node.getText();
        return text == null || node.isPassword() ? "" : text.toString().trim();
    }

    private static String type(AccessibilityNodeInfo node) {
        CharSequence type = node.getClassName();
        return type == null ? "" : type.toString();
    }

    private static boolean titleId(String id) {
        return id.equals("decor_title") || id.equals("second_title") || id.equals("guidance_title") || id.equals("alertTitle")
                || id.equals("title_template") || id.equals("lb_guidance_title") || id.equals("popview_title")
                // TCL's windows keep the pages he came through beside the one that is there: layout_submenu_third_title.
                || id.startsWith("layout_submenu_") && id.endsWith("_title");
    }

    /** Some pages do not say where the remote stands: then what is lit says it. */
    private static AccessibilityNodeInfo standing(AccessibilityNodeInfo node, int depth) {
        if (!node.isVisibleToUser() || depth > DEEPEST) {
            return null;
        }
        if ((node.isFocused() || node.isSelected()) && isRow(node)) {
            return node;
        }
        for (int index = 0; index < node.getChildCount(); index++) {
            AccessibilityNodeInfo child = node.getChild(index);
            AccessibilityNodeInfo found = child == null ? null : standing(child, depth + 1);
            if (found != null) {
                return found;
            }
        }
        return null;
    }

    /** The part of the window with the remote in it: a page keeps its neighbours, and the one before it, beside it. */
    private static AccessibilityNodeInfo panel(AccessibilityNodeInfo focused, AccessibilityNodeInfo root) {
        AccessibilityNodeInfo at = focused;
        for (int up = 0; up < DEEPEST; up++) {
            AccessibilityNodeInfo above = at.getParent();
            if (above == null) {
                return root;
            }
            at = above;
            if (hasTitle(at, 0) && (isRow(focused) || holdsStops(at, 0))) {
                return at;
            }
        }
        return root;
    }

    private static boolean hasTitle(AccessibilityNodeInfo node, int depth) {
        if (titleId(id(node)) && !text(node).isEmpty()) {
            return true;
        }
        for (int index = 0; depth < DEEPEST && index < node.getChildCount(); index++) {
            AccessibilityNodeInfo child = node.getChild(index);
            if (child != null && !isRow(child) && hasTitle(child, depth + 1)) {
                return true;
            }
        }
        return false;
    }

    /** The widest thing around the part that is not the whole screen: a side panel over a film; else all of it. */
    private static void bounds(AccessibilityNodeInfo part, AccessibilityNodeInfo root, int screenWidth, Rect into) {
        into.set(place(root));
        AccessibilityNodeInfo at = part;
        for (int up = 0; at != null && up < DEEPEST; up++, at = at.getParent()) {
            Rect place = place(at);
            if (place.width() >= screenWidth) {
                return;
            }
            if (place.width() > 0) {
                into.set(place);
            }
        }
    }

    /** Something the remote can stand on that holds no list and no other such thing of its own. */
    private static boolean isRow(AccessibilityNodeInfo node) {
        return (node.isFocusable() || node.isClickable()) && !node.isScrollable() && !holdsStops(node, 0);
    }

    private static boolean holdsStops(AccessibilityNodeInfo node, int depth) {
        for (int index = 0; depth < DEEPEST && index < node.getChildCount(); index++) {
            AccessibilityNodeInfo child = node.getChild(index);
            if (child == null) {
                continue;
            }
            String type = type(child);
            boolean part = type.endsWith("SeekBar") || type.endsWith("EditText") || type.endsWith("Switch") || child.isCheckable();
            if (child.isScrollable() || child.isFocusable() && !part || holdsStops(child, depth + 1)) {
                return true;
            }
        }
        return false;
    }

    private static void gather(AccessibilityNodeInfo node, Page page, int depth) {
        if (!node.isVisibleToUser() || depth > DEEPEST) {
            return;
        }
        String text = text(node);
        if (titleId(id(node))) {
            if (page.title.isEmpty()) {
                page.title = text;
            }
            return;
        }
        if (isRow(node) || page.strip && holdsSlider(node)) {
            row(node, page);
            return;
        }
        if (node.getChildCount() == 0 && !text.isEmpty()) {
            boolean heading = text.length() < 40 && !text.contains("\n");
            TvSettings.Setting words = new TvSettings.Setting(text, text,
                    heading ? TvSettings.Kind.HEAD : TvSettings.Kind.NOTE);
            page.rows.add(words);
            return;
        }
        for (int index = 0; index < node.getChildCount(); index++) {
            AccessibilityNodeInfo child = node.getChild(index);
            if (child != null) {
                gather(child, page, depth + 1);
            }
        }
    }

    private static boolean holdsSlider(AccessibilityNodeInfo node) {
        for (int index = 0; index < node.getChildCount(); index++) {
            AccessibilityNodeInfo child = node.getChild(index);
            if (child != null && type(child).endsWith("SeekBar")) {
                return true;
            }
        }
        return false;
    }

    /** What one row is made of. */
    private static final class Parts {
        String name = "";
        String value = "";
        String note = "";
        AccessibilityNodeInfo check;
        RangeInfo range;
        boolean field;
        /** The remote is in the field itself and not on the row around it. */
        boolean typed;
        CharSequence hint;
        boolean stands;
    }

    private static void parts(AccessibilityNodeInfo node, Parts parts, int depth) {
        parts.stands |= node.isFocused() || node.isSelected() && depth == 0;
        if (node.isCheckable()) {
            parts.check = node;
        }
        String type = type(node);
        if (type.endsWith("SeekBar") && node.getRangeInfo() != null) {
            parts.range = node.getRangeInfo();
        }
        if (node.isEditable()) {
            parts.field = true;
            parts.typed |= node.isFocused();
            parts.hint = node.getHintText();
        }
        String text = node.isPassword() && node.getText() != null
                ? "•".repeat(Math.min(24, node.getText().length())) : text(node);
        if (!text.isEmpty()) {
            String id = id(node);
            if (id.contains("value")) {
                parts.value = text;
            } else if (id.contains("summary") || id.contains("explain") || id.contains("desc")) {
                parts.note = text;
            } else if (parts.name.isEmpty()) {
                parts.name = text;
            } else if (parts.note.isEmpty()) {
                parts.note = text;
            }
        }
        for (int index = 0; depth < DEEPEST && index < node.getChildCount(); index++) {
            AccessibilityNodeInfo child = node.getChild(index);
            if (child != null && child.isVisibleToUser()) {
                parts(child, parts, depth + 1);
            }
        }
    }

    private static void row(AccessibilityNodeInfo node, Page page) {
        Parts parts = new Parts();
        parts(node, parts, 0);
        if (parts.name.isEmpty() && node.getContentDescription() != null) {
            parts.name = node.getContentDescription().toString();
        }
        if (parts.name.isEmpty()) {
            parts.name = parts.note.isEmpty() ? parts.value : parts.note;
        }
        if (parts.name.isEmpty() && parts.field) {
            CharSequence hint = parts.hint;
            parts.name = hint == null || hint.length() == 0 ? "…" : hint.toString();
        }
        if (parts.name.isEmpty()) {
            return;
        }
        String type = parts.check == null ? "" : type(parts.check);
        TvSettings.Kind kind = parts.field ? TvSettings.Kind.FACTS : parts.range != null ? TvSettings.Kind.SLIDER
                : parts.check == null ? TvSettings.Kind.PAGE
                : type.contains("Radio") || type.contains("Checked") ? TvSettings.Kind.CHOICE : TvSettings.Kind.SWITCH;
        TvSettings.Setting row = new TvSettings.Setting(parts.name, parts.name, kind);
        // Its value, or a short word about it; whole sentences go into the bubble beside it.
        boolean sentence = parts.note.length() > 34;
        row.shown = !parts.value.isEmpty() ? parts.value : sentence ? "" : parts.note;
        row.help = sentence ? parts.note : "";
        row.enabled = node.isEnabled();
        row.on = parts.check != null && parts.check.isChecked();
        if (parts.range != null) {
            row.min = parts.range.getMin();
            row.max = parts.range.getMax();
            row.number = parts.range.getCurrent();
            row.shown = parts.value.isEmpty() ? String.valueOf((int) row.number) : parts.value;
        }
        page.typing |= parts.typed;
        // TCL's sliders say that they have the remote even while it stands on another row: the row itself is believed first.
        boolean itself = node.isFocused() || node.isSelected();
        if (itself && !page.sure || parts.stands && page.focus < 0) {
            page.focus = page.rows.size();
            page.sure = itself;
        }
        page.rows.add(row);
        page.nodes.put(row, node);
    }
}
