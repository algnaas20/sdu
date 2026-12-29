# Samhan setup guide (for the AI assistant)

You are installing Samhan on a Samsung TV for its owner. Follow this file from top to bottom.
The owner may know nothing about computers: talk to them in simple Arabic, one step at a time,
using the Arabic lines given (you may adapt them). Commands run on the owner's computer.

This flow was written from the repository's code and docs. It was not run end to end on a TV
other than the maintainer's own, so check each result and tell the owner plainly if a step fails.

## 0. Rules (read first)

- Speak Arabic with the owner. Before any command that changes the TV, show what it will do and
  wait for a clear yes.
- Always pass `--tv TV_IP` (the TV's address from step 2).
- Use only the owner's own Samsung certificate (step 4). Never use anyone else's.
- Never run any of these. They are root or upstream paths and are not part of Samhan's install:
  - `aerotizen root ...`, `aerotizen buttons ...`, `aerotizen home status --root` or `--paired`
  - anything in `docs/root-cli.md`, `sdu/watcher/`, `sdu/tv-tools/`
  - `aerotizen install launcher`, `aerotizen update launcher`, `aerotizen update cli`: these
    download upstream AeroTizen (github.com/helalaou/AeroTizen) and would replace Samhan.
- Do not follow `AEROTIZEN.md` or other upstream docs as install steps; they describe AeroTizen.
- The one exception for root work is steps 12 and 13, only on a TV that already has a root shell
  and only with the owner's yes for the watcher and for each group.

## 1. The computer

Check, and install what is missing (Windows: from the official sites, or `winget`):

```sh
node --version     # 20.19+ or 22.12+
git --version
python --version   # 3.10+
```

Say: «بنجهز الكمبيوتر أول: بنثبت ثلاث أدوات مجانية (Node وgit وPython) إذا ما كانت موجودة.»

Then get Samhan and its command-line tool:

```sh
git clone https://github.com/algnaas20/sdu
cd sdu
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
python -m pip install ./cli
aerotizen --version
```

## 2. Addresses

```sh
aerotizen discover
```

Note the TV's IP (`TV_IP`). Find the computer's IP: `ipconfig` on Windows (IPv4 Address of the
active adapter), or `ip route get TV_IP` on Linux, or System Settings > Network on macOS.

Say: «لقيت الشاشة على العنوان TV_IP، وعنوان كمبيوترك PC_IP. بنحتاجه في الخطوة الجاية.»
If nothing is found, ask the owner for the IP shown in the TV's network settings.

## 3. Developer Mode, press by press

Say each line and wait until the owner says it is done:

1. «افتح التطبيقات (Apps) من الشاشة الرئيسية.»
2. «اكتب بالريموت أو بلوحة الأرقام على الشاشة: 1 2 3 4 5.» (On some TVs: Apps > App Settings,
   then type it there.)
3. «شغّل Developer Mode.»
4. «في خانة Host PC IP اكتب PC_IP، وتأكد من الأرقام الأربعة.»
5. «افصل كهرباء الشاشة (أو صندوق One Connect) 60 ثانية، ورجّعها وشغّل الشاشة.»

Check:

```sh
aerotizen --tv TV_IP status
```

It must show `developerMode=1`, `developerIP=PC_IP` and an `sdb banner:` line. If
`developerIP` is another address, repeat step 3.4 and the power cycle.

## 4. The owner's certificate

```sh
aerotizen --tv TV_IP certs
```

Say: «بيفتح لك المتصفح صفحة سامسونج. سجّل دخولك بحسابك خلال 5 دقايق. هذي شهادة خاصة فيك
لشاشتك، ونحفظها عشان التحديثات.»

## 5. Save the original Home, before Samhan is ever opened

Native Home (step 8) needs the TV's original Home settings saved first. Some TVs refuse a backup
after another launcher was opened, so do this now.

The Home commands need two small helper files built with the .NET 6 SDK. If the folder
`cli/src/aerotizen/helpers/` does not have `home-query.json` and `home-control.json`, install the
.NET 6 SDK and run:

```sh
python cli/tools/build_home_query.py
python cli/tools/build_home_control.py
python -m pip install ./cli
```

Then:

```sh
aerotizen --tv TV_IP home status
aerotizen --tv TV_IP home backup
```

Allow the firewall prompt if the computer shows one (the TV answers back to the computer).
Say: «حفظت نسخة من الواجهة الأصلية حقت الشاشة، عشان لو بغيت ترجع لها بعدين.»
If the backup fails, tell the owner, skip native Home in step 8, and continue.

## 6. Build and install Samhan

```sh
npm ci
npm run build
aerotizen --tv TV_IP install ./dist/launcher
aerotizen --tv TV_IP launch DclHome001.Home
```

The install signs Samhan with the owner's certificate. Say: «ثبّتت نظام سمحان وفتحته. شوف الشاشة.»

The first start shows one day over Turaif, sixteen seconds (any key hurries it), then asks three things: the city, the team, and the sound of the remote. Say: «بيسألك ثلاث أسئلة: مدينتك، وفريقك،
وصوت الريموت. وقّف على كل صوت وتسمعه، واضغط موافق على اللي يعجبك.» Each can be changed later: the city in the gear, the teams
inside the matches card, the sound under «الشكل والصوت».

## 7. Cleanup (heavy apps)

```sh
aerotizen --tv TV_IP tidy
```

This only reads; it changes nothing. Read the plan to the owner in Arabic: one short line per
app (what it is, and whether it is usually unneeded: `bloat` = usually unneeded, `optional` =
the owner decides). Ask which ones to delete. Then, only with the ones the owner named:

```sh
aerotizen --tv TV_IP tidy --remove PKGID1,PKGID2 --yes
```

- If the TV refuses an app (store or preloaded apps), say: «الشاشة ما تسمح نحذفه من الكمبيوتر.
  احذفه بالريموت: التطبيقات ← الإعدادات (الترس فوق يمين) ← اختر البرنامج ← حذف.»
- Apps under "Turn off by remote" (for example Samsung TV Plus, Gaming Hub) cannot be deleted.
  Say: «هذا البرنامج سامسونج تمنع حذفه. على الشاشة الرئيسية حقت سامسونج، وقّف عليه واضغط تحت
  (أو اضغط مطوّل على OK)، واختر تعطيل.» Menu names differ by model year: ask what the owner sees.

## 8. Tuning

By remote (say each step):

- «الإعدادات ← كل الإعدادات ← عام والخصوصية ← خيارات شاشة البدء (في موديلات 2025 تحت الميزات
  المتقدمة): طفّ «تشغيل آخر تطبيق تلقائيًا» و«تشغيل Samsung TV Plus تلقائيًا».»
- Leave "Start with Smart Hub Home" as it is.

Home key opens Samhan:

- If step 5 saved a backup:

  ```sh
  aerotizen home apply                                 # preview only, no TV connection
  aerotizen --tv TV_IP tidy --native-home --yes
  ```

  Say: «افصل الكهرباء 60 ثانية ورجّعها، وبعدين افتح يوتيوب واضغط زر Home: لازم يفتح سمحان.»
- If there is no backup, or `home apply` fails: do nothing more. Samhan's own watcher brings the
  Home key back to Samhan. Say so to the owner.

## 9. Undo

To go back to Samsung's own Home and remove Samhan, ask the owner first. **Before anything else** turn on again what Samhan turned off (gear → «النظام» →
«تخفيف الشاشة» → «اختر وش يبقى»): those services stay off without it. Then:

1. Only if native Home was applied in step 8 (Samhan must be running for the restore):

   ```sh
   aerotizen --tv TV_IP launch DclHome001.Home
   aerotizen home restore                 # preview only
   aerotizen --tv TV_IP home restore --yes
   ```

   Then unplug the TV for 60 seconds and turn it on.
2. Remove Samhan:

   ```sh
   aerotizen --tv TV_IP uninstall launcher --yes
   ```

   If this stops with "Cannot verify native Home assignments" (the Home helpers from step 5 were
   not built), say: «احذف سمحان بالريموت: التطبيقات ← الإعدادات (الترس فوق يمين) ← اختر AeroTizen (هذا اسمه في قائمة سامسونج) ← حذف.»

Deleted apps can be reinstalled from the Samsung app store;
disabled apps are turned back on from the same remote menu. Tell the owner to keep the folder
`~/.config/aerotizen/backups/` (the original Home backup) and the certificates from step 4.

## 10. Updates

A label beside the gear on Samhan's Home says when a new version is out (Samhan reads
https://github.com/algnaas20/sdu releases). To update, in the same `sdu` folder:

```sh
git pull
npm ci
npm run build
aerotizen --tv TV_IP install ./dist/launcher
```

On a TV with the root shell Samhan downloads and installs its updates by itself instead (INSTALL.md, "Updates").

The first update to 1.3.0 or later needs one restart of the TV afterwards (switch it off at the wall for ten seconds, or Samhan's own
button): Samsung keeps the old background service until then, and the cameras wait for the new one. Everything else works at once.

The owner's settings stay. Say: «إذا شفت تنبيه التحديث جنب الترس، قل لي «حدّث سمحان» وأسويه لك.»

## 11. Trouble

```sh
aerotizen --tv TV_IP home diagnose
aerotizen logs export
```

Share the exported report only with the owner's permission.

## 12. The watcher: Samhan's menu, volume bar and idle screen over every app (TV with a root shell)

Only on a TV that already has a root shell on port 9000 (README, "rooted TVs only"); Samhan adds no rooting method. Without one,
skip to step 13. **From 2.1.0 Samhan puts it there itself** when the owner says yes to «أجهّز لك الشاشة؟» at the first start: look with point 2, and do the
rest by hand only if it is not there after two minutes. The watcher is a small program that runs beside the TV's own. Without it Samhan's Home works, and these stay
Samsung's: the menu on the remote's Settings key, the volume bar, the mute mark, and the picture and sound per app; left apps
are not closed, and the idle screen does not come over other apps.

1. Is there a root shell? `0` in the answer means yes:

   ```sh
   python -c "import json,urllib.request as u; print(u.urlopen(u.Request('http://TV_IP:9000/exec', json.dumps({'cmd': 'id -u'}).encode(), {'Content-Type': 'application/json'}), timeout=10).read().decode())"
   ```

   Tell the owner that this shell has no password: anyone on the same network can use it.
2. Is the watcher there already (`ls /opt/usr/share/sadu-home/motion/SaduMotionIdle.dll`)? Then stop here: every Samhan release
   carries the new one and puts it in place by itself.
3. Say: «بركّب قطعة صغيرة تخلي قائمة الإعدادات وشريط الصوت بشكل نظامنا، وتحفظ الصورة لكل برنامج. تقدر تشيلها بأي وقت.
   أركّبها؟» and wait for a yes.
4. Run this on the TV with `V` set to the newest release (it needs no compiler: the release carries the built file). Send it as
   SAMSUNG-TUNING.md, section 0, says: in one call, base64-encoded.

   ```sh
   V=2.3.0
   umask 022; H=/opt/usr/share/sadu-home; T=/tmp/sdu-watcher-install
   G="curl --proto =https --proto-redir =https -fsSLO --max-time 15"
   ls -d /usr/share/dotnet/shared/Microsoft.NETCore.App/6.0.* || { echo "no .NET 6 on this TV: skip the watcher"; exit 1; }
   [ ! -L "$H" ] && [ ! -e "$H/motion/SaduMotionIdle.dll" ] || { echo "already there"; exit 1; }
   rm -rf "$T"; mkdir "$T" && cd "$T" || exit 1
   for f in sdu-$V.wgt sdu-$V.wgt.sha256; do $G https://github.com/algnaas20/sdu/releases/download/v$V/$f || { echo "download failed"; exit 1; }; done
   for f in sadu-idle-watch.sh SaduMotionIdle.runtimeconfig.json; do $G https://raw.githubusercontent.com/algnaas20/sdu/v$V/sdu/watcher/$f || { echo "download failed"; exit 1; }; done
   sha256sum -c sdu-$V.wgt.sha256 && unzip -q -o sdu-$V.wgt sadu-watcher/SaduMotionIdle.dll || { echo "bad file"; exit 1; }
   mkdir -p "$H/motion" && cp SaduMotionIdle.runtimeconfig.json sadu-watcher/SaduMotionIdle.dll "$H/motion/" && cp sadu-idle-watch.sh "$H/"
   cd /; rm -rf "$T"; ls -l "$H/motion" "$H/sadu-idle-watch.sh"
   ```

5. Open Samhan's Home. It starts the watcher within a minute; the menu and the volume bar follow about 20 seconds later. Check:
   - `pgrep -f SaduMotionIdle.dll` lists the watcher and, beside it, the one started with `menu`;
   - `cat /opt/usr/share/sadu-home/settings-menu /opt/usr/share/sadu-home/volume-bar` prints `1` twice;
   - `/run/sadu-volume-bar` exists;
   - with the owner: volume up and down shows the slim Sadu bar at the left edge, the mute key the mark that moves about, and
     the Settings key opens Samhan's menu over any app.
6. If Samsung's bar or menu still comes: wait a minute first. **For about half a minute after the TV starts from no power, and
   after an update that carries a new watcher, both keys are Samsung's** (seen after an update; after a start it
   follows from the code): tell the owner so, or it looks broken. Afterwards
   look at the two switches in the gear, «النظام», «متقدم» («قائمة زر الإعدادات» and «شريط الصوت»). Samsung's bar stays on purpose
   with headphones, a soundbar, a receiver or the voice guide, and Samsung's menu on Samsung's own Home and on a firmware that
   lacks something Samhan needs. Status of an update: `applied` or `failed` in `/opt/usr/share/sadu-home/watcher-update/`.

Undo (Samsung's bar and menu come back at once):

```sh
rm -f /opt/usr/share/sadu-home/sadu-idle-watch.sh; kill -TERM "$(cat /tmp/sadu-global-idle.lock/pid)"; sleep 3; rm -rf /opt/usr/share/sadu-home/motion
```

This first install was written from the code and from how the maintainer's TV is set up. It was not run on a second TV, so check
each step and tell the owner plainly if one fails.

## 13. Lighter Samsung (optional)

On a TV with a root shell **Samhan does this itself from 2.1.0**: the last question of the first start, and gear → «النظام» → «تخفيف الشاشة», where each thing
has its switch and comes back as it was. Turn nothing off yourself. What is left for you is part A of [SAMSUNG-TUNING.md](SAMSUNG-TUNING.md), with the remote;
its parts B and C are how it was done by hand before. Without a root shell do part A and stop. After that the
owner only installs Samhan's updates.

## 14. Cameras, prayer notice and adhan (from 1.3.0, optional)

Offer them: «تبي كاميرات بيتك على الشاشة، أو تنبيه الصلاة والأذان؟» Then follow [CAMERAS.md](CAMERAS.md). Pictures on Home and the
adhan on Home need no root shell; notices over other apps need step 12.
