"""Measure whole-TV CPU and named UI process CPU without attaching a debugger.

Needs a rooted TV that serves a root shell at http://$SDU_TV:9000/exec (see the README security notes).
Usage: SDU_TV=<tv address> python sample_app_focus.py out.json [samples]
"""
import json
import os
import re
import sys
import time
import urllib.request
from pathlib import Path

TV = os.environ.get("SDU_TV")


def execute(command):
    if not TV:
        raise SystemExit("Set SDU_TV to the TV's address first")
    request = urllib.request.Request(
        f"http://{TV}:9000/exec",
        json.dumps({"cmd": command}).encode(),
        {"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=20) as response:
        result = json.load(response)
    if not result.get("ok") or result.get("exit_code"):
        raise RuntimeError(result.get("stderr", "TV command failed"))
    return result["output"]


def sample():
    text = execute("""printf 'HZ '; getconf CLK_TCK
head -n 1 /proc/stat
awk '/MemAvailable/ {print "AVAILABLE", $2}' /proc/meminfo
ps -eo pid,comm | while read pid id; do
  case "$id" in DclHome001.Home|SaduIdle01.Idle)
    printf 'APP %s ' "$id"; cat "/proc/$pid/stat" 2>/dev/null;;
  esac
done""")
    result = {"wall": time.monotonic(), "apps": {}}
    for line in text.splitlines():
        fields = line.split()
        if line.startswith("HZ "):
            result["hz"] = int(fields[1])
        elif line.startswith("cpu "):
            result["cpu"] = list(map(int, fields[1:9]))
        elif line.startswith("AVAILABLE "):
            result["availableMiB"] = int(fields[1]) / 1024
        elif line.startswith("APP "):
            match = re.match(r"APP (\S+) (\d+) \(.*\) (.*)", line)
            if match:
                rest = match[3].split()
                result["apps"][match[1]] = {
                    "pid": int(match[2]),
                    "ticks": int(rest[11]) + int(rest[12]),
                    "rssMiB": int(rest[21]) * 4 / 1024,
                }
    return result


if __name__ == "__main__":
    raw = [sample()]
    intervals = []
    for _ in range(int(sys.argv[2]) if len(sys.argv) > 2 else 3):
        time.sleep(3)
        current = sample()
        previous = raw[-1]
        total = sum(current["cpu"]) - sum(previous["cpu"])
        idle = sum(current["cpu"][3:5]) - sum(previous["cpu"][3:5])
        elapsed = current["wall"] - previous["wall"]
        interval = {"overallCPU": round((total - idle) / total * 100, 2), "availableMiB": current["availableMiB"], "apps": {}}
        for app_id, app in current["apps"].items():
            old = previous["apps"].get(app_id)
            if old and old["pid"] == app["pid"]:
                interval["apps"][app_id] = {"oneCoreCPU": round((app["ticks"] - old["ticks"]) / current["hz"] / elapsed * 100, 2), "rssMiB": app["rssMiB"]}
        intervals.append(interval)
        raw.append(current)
    output = {"raw": raw, "intervals": intervals}
    Path(sys.argv[1]).write_text(json.dumps(output, indent=2), encoding="utf-8")
    print(json.dumps(intervals))
