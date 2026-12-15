"""`aerotizen tidy`: a read-only preview by default, and only approved, removable packages with --yes."""

from pathlib import Path

import pytest

from aerotizen import cli, home, tidy

PLAYER = "app_id=Abcdefghij.Player app_title=Player"
DEMO = "app_id=Klmnopqrst.Demo app_title=Store Demo"
TV_PLUS = "app_id=com.samsung.tv.tvplus app_title=Samsung TV Plus"
LAUNCHER = "app_id=DclHome001.Home app_title=SDU"
IDLE = "app_id=SaduIdle01.Idle app_title=SaduIdle"


@pytest.fixture
def tv(monkeypatch, tmp_path):
    class TV:
        def __init__(self):
            self.installed = [PLAYER, DEMO, TV_PLUS, LAUNCHER, IDLE]
            self.removed = []

        def __enter__(self):
            return self

        def __exit__(self, *exc):
            pass

        def applist(self):
            return "\n".join(self.installed)

        def uninstall(self, app_id):
            self.removed.append(app_id)
            self.installed = [line for line in self.installed if f"app_id={app_id} " not in line]
            return f"app_id[{app_id}] uninstall completed"

    fake = TV()
    monkeypatch.setattr(cli, "require_sdb", lambda host: fake)
    monkeypatch.setattr(cli, "snapshot", lambda host, text: "snapshot.txt")
    monkeypatch.setattr(cli, "STATE_DIR", tmp_path)
    monkeypatch.setattr(
        cli, "_tidy_home_state", lambda session, host: {"available": True, "mode": "stock", "backup": False}
    )
    return fake


def run(monkeypatch, *arguments):
    monkeypatch.setattr("sys.argv", ["aerotizen", "--tv", "tv", *arguments])
    cli.main()


def test_preview_lists_everything_and_changes_nothing(monkeypatch, tv, capsys):
    run(monkeypatch, "tidy")
    out = capsys.readouterr().out
    assert tv.removed == []
    assert "Abcdefghij" in out and "Klmnopqrst" in out
    assert "Samsung TV Plus" in out and "Turn off by remote" in out
    assert "Autorun Last App" in out
    assert "native Home mode now: stock" in out
    assert "No changes made" in out
    cleanup = out.split("Turn off by remote")[0]
    assert "DclHome001" not in cleanup and "SaduIdle01" not in cleanup


def test_yes_without_a_choice_exits_before_touching_the_tv(monkeypatch, tv):
    with pytest.raises(SystemExit, match="Nothing to apply"):
        run(monkeypatch, "tidy", "--yes")
    assert tv.removed == []


def test_yes_removes_only_the_approved_packages(monkeypatch, tv):
    run(monkeypatch, "tidy", "--remove", "Klmnopqrst", "--yes")
    assert tv.removed == ["Klmnopqrst.Demo"]


def test_protected_and_disable_only_packages_are_refused(monkeypatch, tv, capsys):
    with pytest.raises(SystemExit, match="Nothing was changed"):
        run(monkeypatch, "tidy", "--remove", "Abcdefghij,DclHome001", "--yes")
    with pytest.raises(SystemExit, match="Nothing was changed"):
        run(monkeypatch, "tidy", "--remove", "com", "--yes")
    out = capsys.readouterr().out
    assert tv.removed == []
    assert "DclHome001: not a removable app" in out
    assert "com: cannot be deleted; turn it off by remote" in out


def test_native_home_goes_through_home_apply(monkeypatch, tv):
    calls = []
    monkeypatch.setattr(cli, "cmd_home", lambda args: calls.append((args.home_command, args.yes, args.tv)))
    run(monkeypatch, "tidy", "--native-home", "--yes")
    assert calls == [("apply", True, "tv")]
    assert tv.removed == []


def test_home_state_failure_only_hides_the_home_line(monkeypatch, tmp_path):
    monkeypatch.setattr(cli, "STATE_DIR", tmp_path)

    def missing(**kwargs):
        raise OSError("helper not built")

    monkeypatch.setattr(home, "load_helper", missing)
    state = cli._tidy_home_state(object(), "tv")
    assert state == {"available": False, "reason": "helper not built"}
    assert "native Home state not read (helper not built)" in tidy.render(tidy.build_plan({}, state))


def test_snapshot_keeps_arabic_app_titles(monkeypatch, tmp_path):
    monkeypatch.setattr(cli, "STATE_DIR", str(tmp_path))
    path = cli.snapshot("tv", "app_id=SL8B277PEZ.Thmanyah app_title=ثمانية")
    assert "ثمانية" in Path(path).read_text(encoding="utf-8")


def test_json_preview_is_valid_json(monkeypatch, tv, capsys):
    import json

    run(monkeypatch, "tidy", "--json")
    plan = json.loads(capsys.readouterr().out)
    assert {item["pkgid"] for item in plan["removable"]} == {"Abcdefghij", "Klmnopqrst"}
    assert tv.removed == []
