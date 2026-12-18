# SDU setup guide (for the AI assistant)

You are installing SDU on a Samsung TV for its owner. Follow this file from top to bottom.
The owner may know nothing about computers: talk to them in simple Arabic, one step at a time,
using the Arabic lines given (you may adapt them). Commands run on the owner's computer.

This flow was written from the repository's code and docs. It was not run end to end on a TV
other than the maintainer's own, so check each result and tell the owner plainly if a step fails.

## 0. Rules (read first)

- Speak Arabic with the owner. Before any command that changes the TV, show what it will do and
  wait for a clear yes.
- Always pass `--tv TV_IP` (the TV's address from step 2).
- Use only the owner's own Samsung certificate (step 4). Never use anyone else's.
- Never run any of these. They are root or upstream paths and are not part of SDU's install:
  - `aerotizen root ...`, `aerotizen buttons ...`, `aerotizen home status --root` or `--paired`
  - anything in `docs/root-cli.md`, `sdu/watcher/`, `sdu/tv-tools/`
  - `aerotizen install launcher`, `aerotizen update launcher`, `aerotizen update cli`: these
    download upstream AeroTizen (github.com/helalaou/AeroTizen) and would replace SDU.
- Do not follow `AEROTIZEN.md` or other upstream docs as install steps; they describe AeroTizen.
- The one exception for root work is step 12, only on a TV that already has a root shell and
  only with the owner's yes for each group.

## 1. The computer

Check, and install what is missing (Windows: from the official sites, or `winget`):

```sh
node --version     # 20.19+ or 22.12+
git --version
python --version   # 3.10+
```

Say: «بنجهز الكمبيوتر أول: بنثبت ثلاث أدوات مجانية (Node وgit وPython) إذا ما كانت موجودة.»

Then get SDU and its command-line tool:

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

## 5. Save the original Home, before SDU is ever opened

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

## 6. Build and install SDU

```sh
npm ci
npm run build
aerotizen --tv TV_IP install ./dist/launcher
aerotizen --tv TV_IP launch DclHome001.Home
```

The install signs SDU with the owner's certificate. Say: «ثبّتت نظام SDU وفتحته. شوف الشاشة.»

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

Home key opens SDU:

- If step 5 saved a backup:

  ```sh
  aerotizen home apply                                 # preview only, no TV connection
  aerotizen --tv TV_IP tidy --native-home --yes
  ```

  Say: «افصل الكهرباء 60 ثانية ورجّعها، وبعدين افتح يوتيوب واضغط زر Home: لازم يفتح SDU.»
- If there is no backup, or `home apply` fails: do nothing more. SDU's own watcher brings the
  Home key back to SDU. Say so to the owner.

## 9. Undo

To go back to Samsung's own Home and remove SDU, ask the owner first, then:

1. Only if native Home was applied in step 8 (SDU must be running for the restore):

   ```sh
   aerotizen --tv TV_IP launch DclHome001.Home
   aerotizen home restore                 # preview only
   aerotizen --tv TV_IP home restore --yes
   ```

   Then unplug the TV for 60 seconds and turn it on.
2. Remove SDU:

   ```sh
   aerotizen --tv TV_IP uninstall launcher --yes
   ```

   If this stops with "Cannot verify native Home assignments" (the Home helpers from step 5 were
   not built), say: «احذف SDU بالريموت: التطبيقات ← الإعدادات (الترس فوق يمين) ← اختر SDU ← حذف.»

Deleted apps can be reinstalled from the Samsung app store;
disabled apps are turned back on from the same remote menu. Tell the owner to keep the folder
`~/.config/aerotizen/backups/` (the original Home backup) and the certificates from step 4.

## 10. Updates

A label beside the gear on SDU's Home says when a new version is out (SDU reads
https://github.com/algnaas20/sdu releases). To update, in the same `sdu` folder:

```sh
git pull
npm ci
npm run build
aerotizen --tv TV_IP install ./dist/launcher
```

The owner's settings stay. Say: «إذا شفت تنبيه التحديث جنب الترس، قل لي «حدّث SDU» وأسويه لك.»

## 11. Trouble

```sh
aerotizen --tv TV_IP home diagnose
aerotizen logs export
```

Share the exported report only with the owner's permission.

## 12. Lighter Samsung (optional)

When SDU works, offer the owner [SAMSUNG-TUNING.md](SAMSUNG-TUNING.md): «أقدر أخفف خدمات سامسونج
اللي ما تستخدمها، وأسألك قبل كل وحدة.» Part A there needs only the remote. Parts B and C need a
TV that already has a root shell on port 9000; without one, do part A and stop. After that the
owner only installs SDU's updates.
