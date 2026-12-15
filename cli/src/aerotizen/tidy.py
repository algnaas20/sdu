"""`aerotizen tidy`: one preview of SDU's cleanup and tuning, applied only after a yes.

Without --yes nothing on the TV changes: the plan lists the apps that sdb may remove, the
preinstalled apps that can only be turned off with the remote, the start-up settings to change
by remote, and the native Home state. With --yes it removes only the packages named with
--remove and, with --native-home, assigns native Home through the existing `home apply` path
(which refuses without a saved original Home backup). No root is used anywhere.
"""

# Preinstalled apps that firmware does not let anyone delete; the owner turns them off instead.
DISABLE_ONLY = {
    "tv plus": "Samsung TV Plus",
    "gaming hub": "Samsung Gaming Hub",
}

REMOTE_DELETE = "Home > Apps > Settings (gear, top right) > select the app > Delete"
REMOTE_DISABLE = (
    "On Samsung Home, highlight the app, press Down (or hold OK) and choose Disable. "
    "Menu names differ by model year: ask what the screen shows."
)
REMOTE_AUTORUN = (
    "Settings > All Settings > General & Privacy > Start Screen Option "
    "(on 2025 models: under Advanced Features): turn off Autorun Last App and Autorun Samsung TV Plus. "
    "Leave Start with Smart Hub Home as it is."
)


def disable_only(name):
    lowered = name.lower()
    for hint, label in DISABLE_ONLY.items():
        if hint in lowered:
            return label
    return None


def build_plan(pkgs, home_state=None):
    """Build the plan from cli.packages() output and an optional native Home summary."""
    removable, turn_off = [], []
    for pkgid, pkg in pkgs.items():
        label = disable_only(pkg["name"])
        if pkg["class"] == "protected":
            if label:
                turn_off.append({"pkgid": pkgid, "name": pkg["name"], "label": label})
            continue
        app = pkg["apps"][0]
        removable.append(
            {
                "pkgid": pkgid,
                "name": pkg["name"],
                "class": pkg["class"],
                "size_mb": app.get("size_mb"),
                "uses": app.get("uses"),
                "disable_only": label,
            }
        )
    return {
        "removable": removable,
        "turn_off": turn_off,
        "remote_delete": REMOTE_DELETE,
        "remote_disable": REMOTE_DISABLE,
        "remote_autorun": REMOTE_AUTORUN,
        "home": home_state or {"available": False, "reason": "not read"},
    }


def check_choice(plan, chosen):
    """Refuse a package that is not in the removable list. Returns (ok, refused_with_reason)."""
    allowed = {item["pkgid"]: item for item in plan["removable"]}
    locked = {item["pkgid"]: item for item in plan["turn_off"]}
    refused = []
    for pkgid in chosen:
        if pkgid in locked:
            refused.append((pkgid, "cannot be deleted; turn it off by remote: " + REMOTE_DISABLE))
        elif pkgid not in allowed:
            refused.append((pkgid, "not a removable app on this TV"))
    return not refused, refused


def render(plan):
    lines = ["Cleanup (apps sdb may remove; only the ones the owner approves):"]
    if not plan["removable"]:
        lines.append("  none")
    for item in plan["removable"]:
        extra = []
        if item.get("size_mb"):
            extra.append(f"{item['size_mb']} MB")
        if item.get("uses") is not None:
            extra.append(f"used {item['uses']}x")
        if item.get("disable_only"):
            extra.append("if deleting is refused, turn it off by remote instead")
        tail = f"  ({', '.join(extra)})" if extra else ""
        lines.append(f"  [{item['class']:<8}] {item['name']:<36} {item['pkgid']}{tail}")
    lines.append(
        "  If the TV refuses one (store or preloaded apps), delete it by remote: " + plan["remote_delete"]
    )
    lines.append("")
    lines.append("Turn off by remote (Samsung does not allow deleting these):")
    if not plan["turn_off"]:
        lines.append("  none found")
    for item in plan["turn_off"]:
        lines.append(f"  {item['label']:<36} {item['pkgid']}")
    lines.append("  " + plan["remote_disable"])
    lines.append("")
    lines.append("Start-up settings (by remote):")
    lines.append("  " + plan["remote_autorun"])
    lines.append("")
    home = plan["home"]
    lines.append("Home key:")
    if home.get("available"):
        lines.append(
            f"  native Home mode now: {home.get('mode')}; original Home backup saved: {home.get('backup')}"
        )
        lines.append("  To make Home open SDU: run again with --native-home --yes (needs the saved backup).")
    else:
        lines.append(f"  native Home state not read ({home.get('reason')}).")
        lines.append("  SDU's watcher still brings Home back to SDU without native Home.")
    return "\n".join(lines)
