# Samsung tuning guide (for the AI assistant)

You are making a Samsung TV that already runs Samhan lighter and quieter, the way Samhan's maintainer
did on his own S90C (Tizen, 2023 model) in October to December 2026. Follow this file from top to
bottom, talking to the owner in simple Arabic. After this one-time setup the owner only follows
Samhan's releases: everything Samhan does by itself (listed in part D) arrives with updates.

**From 2.1.0 Samhan does parts B and C itself** where there is a root shell: gear → «النظام» → «تخفيف الشاشة». Use them by hand only for a group Samhan does not have
(5, the markers of 7), or where Samhan could not.

Every change here is optional. Part A needs only the remote. Parts B and C need a TV that already
has a root shell on port 9000 (see README, "rooted TVs only"); Samhan adds no rooting method. Without
that shell, do part A only and stop.

## 0. Rules (read first)

- Before each group, say in one Arabic line per item what it is and what the owner loses, then ask.
  Do only what the owner says yes to. Skipping a group is fine.
- One group per restart of the TV. After each restart run the health check (section B4). If
  anything the owner uses stopped working, undo that group (section B5) before going on.
- Model years differ. Before a group, check that each app id or unit exists on this TV
  (section B2) and leave out the ones that do not. Never guess a name.
- Never touch the keyboard, `com.samsung.tv.sboard-app` (S-Board, not "Daily Board" as this guide
  said until Samhan 1.2.0): without it nothing can be typed in any app. If it was turned off, Samhan 1.2.0
  puts it back by itself; restart the TV once.
- Never touch: picture, sound, HDMI and its control (CEC), network, Bluetooth, the remote,
  Samsung account and store login, DRM, the TV's own menus, or any app the owner opens.
  The protected list in B1 is never changed, whatever a group says.
- Never uninstall a system app, edit files under `/usr`, mask a unit with a file under `/etc` or
  `/usr`, or change factory data. Everything here is a switch with a saved way back.
- The root shell: `POST http://TV_IP:9000/exec` with JSON `{"cmd": "..."}`. Each call must
  finish within about 20 seconds. Pass multi-line scripts inline, base64-encoded:
  `/bin/sh -c "$(printf %s '<base64>' | base64 -d)"`. The TV refuses `sh <file>` for an unsigned
  file. Set `umask 077` in scripts that write files root will run later.
- The root shell has no password: anyone on the same network can use it. Say so to the owner.

## A. By remote (any TV)

1. **AI mode off.** Samsung's «وضع AI» changes the picture mode by itself about a second after
   an app opens, which undoes the owner's picture choices and Samhan's per-app picture profiles.
   Say: «الإعدادات ← كل الإعدادات ← الميزات المتقدمة ← إعدادات وضع AI: طفّه.» Menu names
   differ by model year: ask what the owner sees. Setting `db/aitech/enable` with vconftool does
   nothing on its own; only the menu works.
2. **Start-up options and the Home key**: already in [SDU-SETUP.md](SDU-SETUP.md) step 8.
3. **Heavy apps**: already in [SDU-SETUP.md](SDU-SETUP.md) step 7 (delete only what the owner
   names). An unofficial or duplicate YouTube app the owner does not use is a good candidate.
4. **Automatic firmware updates** (optional): «الإعدادات ← الدعم ← تحديث البرنامج ← التحديث
   التلقائي: طفّه.» Menu names differ by model year. Firmware updates can reset parts of this tuning; the owner can still update by
   hand. Ask first: some owners want automatic security updates.

## B. With the root shell: how every change is made

### B1. Protected (never changed)

`org.tizen.tv-viewer`, `org.tizen.menu`, `org.tizen.tts-engine-neural`,
`com.samsung.tv.aisound-app`, `org.tizen.chromium-efl.wrt-service`, `com.samsung.tv.mde-framework`,
`com.samsung.tizen.ssoservice` (Samsung account), `welcome-mode` (power-on and standby),
`comss` (account and store login), `nagsam-daemon` (DRM for streaming apps),
`com.samsung.tv.passthru-service`, `function-osd`, `volume-app`, system daemons
(`avocd`, `sensord`, `enlightenment`, `sfpmd`, `audio-share`, `boot-helper-dyboost-tv`), Samhan itself
(`DclHome001.*`, `SaduIdle01.*`) and every app the owner uses.

### B2. Check that it exists, and save the state first

App manager database: `/opt/dbspace/.pkgmgr_parser.db`.

```sh
sqlite3 -json -readonly /opt/dbspace/.pkgmgr_parser.db "SELECT app_id,app_onboot,app_autorestart,app_disable FROM package_app_info WHERE app_id IN ('ID1','ID2');"
```

An id missing from the answer does not exist on this TV: leave it out. Save the answer on the
computer and on the TV (`/opt/usr/share/sadu-home/backups/samsung-<group>.json`, folder created
with `umask 077`). This saved state is the way back; do not apply a group without it.

For a systemd unit: `test -f /usr/lib/systemd/system/<unit> && echo exists`.

### B3. Apply a group of service apps

Tell Samsung's app manager first, then the database (once the database says disabled, the manager
no longer finds some apps), then close what is running:

```sh
for id in ID1 ID2; do pkgcmd -D -t app -n "$id" --global >/dev/null 2>&1; done
sqlite3 /opt/dbspace/.pkgmgr_parser.db "BEGIN IMMEDIATE; UPDATE package_app_info SET app_onboot='false',app_autorestart='false',app_disable='true' WHERE app_id IN ('ID1','ID2'); COMMIT;"
for id in ID1 ID2; do app_launcher -k "$id" >/dev/null 2>&1; done
```

Systemd units that start outside the app manager are stopped and masked at runtime only
(`/run` is cleared at every boot, so nothing stays if the boot hook is removed):

```sh
for u in UNIT1 UNIT2; do [ -e /run/systemd/system/$u ] || ln -s /dev/null /run/systemd/system/$u; done
systemctl daemon-reload; systemctl stop --no-block UNIT1 UNIT2
```

Keep it after restarts with one boot hook, `/opt/usr/share/sadu-home/apply-samsung-tuning.sh`
(root-owned, written with `umask 077`), holding the lines of every group the owner said yes to.
Only an app the manager still runs needs telling again:

```sh
#!/bin/sh
grep -qx enabled /opt/usr/share/sadu-home/samsung-tuning-enabled 2>/dev/null || exit 0
running=$(app_launcher -S)
for id in ID1 ID2; do
  printf '%s\n' "$running" | grep -q "^[[:space:]]*$id " && { pkgcmd -D -t app -n "$id" --global; app_launcher -k "$id"; } >/dev/null 2>&1
done
sqlite3 /opt/dbspace/.pkgmgr_parser.db "UPDATE package_app_info SET app_onboot='false',app_autorestart='false',app_disable='true' WHERE app_id IN ('ID1','ID2');"
# Units (C6, C8), 60 s after boot. Masked anew each time, /run is empty after a start; only stopped, the TV starts some again.
(sleep 60
for u in UNIT1 UNIT2; do [ -e /run/systemd/system/$u ] || ln -s /dev/null /run/systemd/system/$u; done
systemctl daemon-reload; systemctl stop UNIT1 UNIT2) >/dev/null 2>&1 &
```

Then `printf 'enabled\n' > /opt/usr/share/sadu-home/samsung-tuning-enabled`. Samhan's watcher
script (`sdu/watcher/sadu-idle-watch.sh`, installed with the watcher) runs this hook whenever the
watcher starts, and Samhan keeps these files writable by root only.

### B4. Health check after each restart

- Sound plays (TV speakers and any soundbar), HDMI inputs show, the remote works.
- `vconftool get db/sso/login_status` reads `1` (Samsung account), and the app store opens.
- The owner's apps open and play (YouTube, Netflix, whatever they use).
- Each disabled app is not running: `app_launcher -S`.

### B5. Undo a group

Put back each saved row, tell the manager about the apps that were enabled, then restart the TV:

```sh
sqlite3 /opt/dbspace/.pkgmgr_parser.db "UPDATE package_app_info SET app_onboot='<saved>',app_autorestart='<saved>',app_disable='<saved>' WHERE app_id='ID1';"
pkgcmd -A -t app -n ID1 --global      # only for rows whose saved app_disable was 'false'
```

Remove the group's lines from the boot hook (or write `disabled` into `samsung-tuning-enabled` to
undo everything at once), delete its runtime masks (`/run/systemd/system/<unit>`, also gone after
a restart) and its markers (C7), then restart the TV.

## C. The groups the maintainer applied

Present them in this order. The words in brackets say why the maintainer turned them off.

1. **Voice and search** (he never used voice): `org.tizen.voice-onboarding`,
   `org.tizen.multi-assistant-service`, `com.samsung.tv.voice-instant-app`,
   `com.samsung.tv.voiceassistant-music`, `com.samsung.tv.bixby-context-client`,
   `com.samsung.tv.bixby-prov`, `com.samsung.tv.bixbycapsuleviewer`, `com.samsung.tv.mybixby`,
   `com.samsung.tv.wakeup-engine-bixby`, `com.samsung.tv.farfieldvoice`,
   `com.samsung.tv.ondevice-voice`, `org.tizen.voice-app`, `org.tizen.voice-app-service`,
   `org.tizen.voice-client`, `com.samsung.tv.utterance-recommender-core`,
   `com.samsung.tv.utterance-recommender-app`, `com.samsung.tv.cnvoice`,
   `com.samsung.tv.cnvoice-assistant`, `com.samsung.tv.searchall`,
   `com.samsung.tv.fuzzy-search-engine`; units `org.tizen.multi-assistant-service.service`,
   `com.samsung.tv.bixby-prov.service/.path`, `com.samsung.tv.farfieldvoice.service/.path`,
   `com.samsung.tv.ondevice-voice.service/.path`, `org.tizen.voice-app.service/.path`,
   `org.tizen.voice-client.service/.path`, `com.samsung.tv.voiceassistant-music.service`.
   Loses: the microphone button, Bixby, voice search.
2. **Phone casting** (only if the owner never casts from a phone): AirPlay
   `com.samsung.tv.airplay-app-2`, `com.samsung.tv.airplay-app-2-dummy`,
   `com.samsung.tv.airplay-service-2`; screen mirroring `org.tizen.ScreenMirroring-app-tv`,
   `dmr_service_app`; units `com.samsung.tv.airplay-service-2.service/.path`,
   `mirroring-recognition-manager.service`, `scmirroring.server.service`,
   `screen_sharing.service`, `vd_dmr.service`. Many owners use AirPlay: ask separately.
3. **Antenna channels** (only if the owner never watches antenna or cable channels):
   `org.tizen.channel-list`, `org.tizen.channel-search`, `com.samsung.tv.channel-list`,
   `com.samsung.tv.autosetup-channel-list`, `com.samsung.tv.broadcastingmenu`.
4. **SmartThings and Samsung devices** (he used none): `com.samsung.tizen.smartthings-client`,
   `com.samsung.tizen.smartthings-thing`, `com.samsung.tv.smartthingsfind-daemon`,
   `com.samsung.tv.iot-hub-control`, `com.samsung.tizen.mcf-agent`,
   `com.samsung.tv.MultiControl-Service`, `com.samsung.tv.buds-scanner` (Galaxy Buds pop-up),
   `com.samsung.tizen.samsung-cloud`, `com.samsung.tv.tvsensor-iot-service`,
   `com.samsung.tv.health-mde-service`, `com.samsung.tv.tap-service-agent` (tap phone to share),
   `com.samsung.tv.content-tiles-provider`, `com.samsung.tv.waapp-contents-provider`.
   Loses: controlling the TV from the SmartThings app, phone tap-to-share, Buds pop-up.
5. **Setup and device-trust helpers**, one per restart: `com.samsung.tv.aov-dashboard`,
   `org.tizen.easysetup-daemon` (setting the TV up from a phone), `com.samsung.tizen.knox-matrix`
   (Samsung device trust chain), `com.samsung.tv.wakeupless`. After each, check the account
   login and the store (B4); the maintainer's TV kept both.
6. **Lighter Samsung Home and ads** (December 2026, about 80 MB of memory in all):
   `com.samsung.tv.adagent-service` (ads and usage statistics), `com.samsung.tv.preview-updater` (Samsung Home previews),
   `org.tizen.art-app` (Art mode: never on a Frame TV), `com.samsung.tizen.samsung-pass-agent`,
   `org.tizen.autofilld` (Samsung Pass and password autofill); then
   `com.samsung.tv.slive-daemon` (Samsung TV Plus channels), `com.samsung.tv.contentservicemanager`
   (Samsung Home tiles), `com.samsung.tv.vd-sc-client-service` (SmartThings and TV Plus cloud
   client), `com.samsung.tv.aoc-enabler` (apps on channels), `p2p-asm`, `p2p-asm-UI` (phone screen
   mirroring). Units Samsung restarts on its own, stopped 60 s after boot by the hook:
   `slive-provider-daemon.path`, `slive-provider-daemon.service`, `p2p-asm.service`,
   `contents-recognition-service.service` (ACR: reports what is on screen; the same can be turned
   off in Samsung's privacy menu, «معلومات المشاهدة»).
7. **Markers for units that check a file** (persistent; take effect after a full power cut).
   Some Tizen units carry `ConditionPathExists=!/opt/usr/share/systemd/system/<marker>`: an empty
   file there keeps them from starting. Read the unit first (`systemctl cat <unit>`) and use only
   a marker it really checks. The maintainer's: `canalysis-daemon` (content analysis),
   `slive-provider-daemon` (ads and recommendations), `pisa-service` (ad agents manager),
   `com.samsung.tv.context-aware-agent` and `com.samsung.tv.context-aware-service` (ads by what is
   watched), `com.samsung.tv.bixby-prov`, `com.samsung.tv.ghdaemon` (Gaming Hub: only if unused),
   `bms` (its role on 2023 models is not confirmed: ask, and leave it if unsure). Create with
   `: > /opt/usr/share/systemd/system/<marker>`; undo by deleting the file and a full power cut.

8. **Usage and fault reports** (December 2026, about 45 MB of memory together with the ad units of group 6; nothing to be
   gained in processor time). They collect how the TV is used and what went wrong in it, and send it to Samsung:
   `org.tizen.tv.sp-kpi.service`, `issue_report_agent.service`, `devicetracker.service`,
   `abnormal_user_behavior.service`, `org.tizen.tv.tagpro-service-tv.service`; and the ad units that run even when their apps
   are off: `adagent-service.service`, `pisa-service.service/.path/.socket`, `bms.service/.path` (Samsung TV Plus).
   Mask them in `/run` before stopping them (B3): only stopped, `slive-provider-daemon` was started again by the TV within a
   day. On the maintainer's TV they were still off twelve hours later; a full restart had not been seen yet (26 December 2026), so
   check once with `systemctl is-active <unit>`. The owner loses nothing he sees; Samsung's support has no logs to look at. Left on, because they do more than report:
   `stability-monitor` (ends programs that run wild), `data-service` (also the data of TV channels),
   `screen-analysis-service-manager` and `contents-cognition-service-manager` (subtitles and game type),
   `swu-auto-upgrade` (updates).

## D. What Samhan does by itself (no setup; arrives with releases)

With the root shell and the watcher installed (SDU-SETUP.md, step 12: install it first if
`/opt/usr/share/sadu-home/motion/SaduMotionIdle.dll` is not there), Samhan itself:

- turns off, on the owner's yes, ads and tracking, voice, casting, antenna channels, SmartThings, TV Plus, Gaming Hub and the work-computer apps, each with a switch of its own
  (`launcher/src/platform/tizen/tizenParts.ts`). How each app was is kept in `/opt/usr/share/sadu-home/lighten/before` and goes back so, also what was turned off by hand before, where
  the copy of B2 lies in `backups/`; an app that was off before anybody touched it stays off. A TV that was tuned before is not changed until the owner presses there;
- stops Samsung's own Home helpers whenever Samhan's Home is shown (they start again with Samsung's
  Home), and closes the old Vetro dashboard app (`vetrotvapp.app`, 30-60 MB) when it is not on
  screen (Vetro's service and root shell stay);
- closes apps left in the background longer than the owner's limit, standby included (Settings «النظام»,
  12 hours by default; one that has been running for more than a day goes two hours after it was left, and opens fresh; never the app on screen, Home, the idle screen or services), and has a
  «حرّر الذاكرة الآن» button;
- keeps picture and sound per app (SDR and HDR apart) from the owner's edits in Samsung's menus;
- shows the idle screen and protects the panel, wakes straight back to the last app, and keeps
  Samsung's protection over HDMI unless the owner turns on «السكون فوق مداخل HDMI»;
- opens its own menu on the remote's Settings key over any app, with Samsung's own settings in it (switch «قائمة زر
  الإعدادات» in the gear, «النظام», «متقدم»; on Samsung's own Home the key stays Samsung's);
- draws the volume bar and the mute mark in its own look (switch «شريط الصوت», same page). Samsung's `volume-app` still does the
  work and is only asked to hide its bar: never turn it off. With headphones, a soundbar, a receiver or the voice guide
  Samsung's bar stays. For half a minute after a start from no power or an update, both keys are Samsung's;
- turns the TV off after four hours without the remote (never, 2, 4 or 6 hours; Settings «السكون والإطفاء»), with a notice that counts
  down two minutes and goes with any key; on HDMI with a moving picture two hours later. While it is on, Samsung's own auto
  power off stands at eight hours; its earlier value comes back when the owner turns ours off;
- has a sleep timer, and can move the remote's Prime Video and Disney+ keys to Emby and YouTube
  (off by default).

## بالعربي

هذا الملف يقراه الذكاء الاصطناعي ويمشي عليه. فيه كل شي سويناه في شاشة سامسونج عشان تصير أخف،
وكل خطوة لها طريقة رجوع.

- بدون روت (أي شاشة): إطفاء «وضع AI» من القائمة، وخيارات التشغيل، وحذف البرامج الثقيلة.
- مع الروت (منفذ 9000): إيقاف خدمات ما تستخدمها على مجموعات (الصوت وبكسبي، البث من الجوال،
  القنوات الأرضية، سمارت ثينقز، الإعلانات وتلفزيون سامسونج بلس)، مجموعة مع
  كل إعادة تشغيل، وفحص الصوت والحساب والمتجر بعد كل وحدة.
- ما يلمس الصورة ولا الصوت ولا HDMI ولا النت ولا الريموت ولا حساب سامسونج ولا برامجك.
- يسألك قبل كل مجموعة، ويحفظ الحالة قبل أي تغيير عشان يرجعها لو احتجت.

البرومت:

```text
Read https://github.com/algnaas20/sdu/blob/main/SAMSUNG-TUNING.md and follow it with me step by
step on my TV. Talk to me in simple Arabic and ask me before every change.
```
