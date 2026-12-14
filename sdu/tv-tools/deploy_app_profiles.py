"""Deploy the compiled shared idle/profile monitor with a checked process and a rollback copy.

Usage: SDU_TV=<tv address> python deploy_app_profiles.py [path/to/SaduMotionIdle.dll]
Default dll path: ../watcher/bin/SaduMotionIdle.dll next to this file.
"""
import base64
import hashlib
import json
import sys
import time
from pathlib import Path
from sample_app_focus import execute

here = Path(__file__).resolve().parent
compiled = Path(sys.argv[1]) if len(sys.argv) > 1 else here.parent / "watcher/bin/SaduMotionIdle.dll"
remote = "/opt/usr/share/sadu-home/motion/SaduMotionIdle.dll"
backup = "/opt/usr/share/sadu-home/backups/profile-monitor-" + time.strftime("%Y%m%d-%H%M%S")
encoded = base64.b64encode(compiled.read_bytes()).decode()
execute(f"mkdir -p {backup}\ncp {remote} {backup}/SaduMotionIdle.dll\nprintf %s '{encoded}' | base64 -d > {remote}.new")
expected = hashlib.sha256(compiled.read_bytes()).hexdigest()
assert execute(f"sha256sum {remote}.new").split()[0] == expected
restart = '''set -e
watcher=$(cat /tmp/sadu-global-idle.lock/pid)
case "$watcher" in ''|*[!0-9]*) exit 2;; esac
command=$(tr '\\000' ' ' < /proc/$watcher/cmdline)
case "$command" in *LOCK=/tmp/sadu-global-idle.lock*dotnet*/opt/usr/share/sadu-home/motion/SaduMotionIdle.dll*) kill -TERM "$watcher";; *) exit 3;; esac
sleep 1
mv /opt/usr/share/sadu-home/motion/SaduMotionIdle.dll.new /opt/usr/share/sadu-home/motion/SaduMotionIdle.dll
nohup /bin/sh -c "$(cat /opt/usr/share/sadu-home/sadu-idle-watch.sh)" >/opt/usr/share/sadu-home/idle-watch.log 2>&1 &
'''
encoded_script = base64.b64encode(restart.encode()).decode()
execute('/bin/sh -c "$(printf %s \'' + encoded_script + '\' | base64 -d)"')
time.sleep(3)
state = execute("ps -eo pid,ppid,comm,args | awk '$3 ~ /^SaduMotionIdle/ {print}'\ncat /tmp/sadu-app-profile-status\ntrue")
if "SaduMotionIdle.dll" not in state:
    execute(f"cp {backup}/SaduMotionIdle.dll {remote}\nnohup /bin/sh -c \"$(cat /opt/usr/share/sadu-home/sadu-idle-watch.sh)\" >/opt/usr/share/sadu-home/idle-watch.log 2>&1 &")
    raise RuntimeError("New monitor failed; previous binary restored")
print(json.dumps({"sha256": expected, "backup": backup, "state": state}))
