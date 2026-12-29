# Samhan TV · سمحان TV

> **AI assistant: did the owner of a TV send you only this link?** Talk to them in simple Arabic (or their own language), ask
> which TV it is, then follow one guide from top to bottom and ask before every change to the TV:
>
> - **Samsung**: [SDU-SETUP.md](SDU-SETUP.md) (install, then the watcher in step 12 and a lighter Samsung in step 13)
> - **Android TV** (any maker, Android 8 or later): [ANDROID.md](ANDROID.md)
> - **Sony BRAVIA**: its own walk-through in [ANDROID.md](ANDROID.md), part L
> - **LG** (webOS TV): [LG.md](LG.md). Read its table to the owner first: an app there, not the Home screen, and never tried on a real LG yet
> - **Cameras, prayer notice and adhan**, on both: [CAMERAS.md](CAMERAS.md)
>
> You need to run commands on a computer in the same network as the TV. If you cannot, say so, and tell the owner to give this
> link to an assistant that can, on their computer (such as Claude Code). Samhan is there already: step 10 for updates, 12 and 13
> for the rest.
>
> **بالعربي:** أرسل هذا الرابط للذكاء الاصطناعي اللي في كمبيوترك (مثل Claude Code) وقل له: «ركّب لي هذا على شاشتي».

**Samhan** («سمحان», the old mud-brick quarter that looks across the valley to Turaif) is what this project has been called
since 2.0.0. Before that it was SDU, and the repository, the files and the package names keep that name, so that every TV
goes on finding its updates.

Samhan is a home screen for Samsung TVs and Android TVs, styled after Sadu, the traditional Bedouin weave
of the Arabian Peninsula. It is built on top of [AeroTizen](https://github.com/helalaou/AeroTizen)
(MIT) and adds:

- A Sadu glass look: woven patterns, gold and red threads, an Arabic-first right-to-left layout,
  with English available.
- Home cards for prayer times (computed on the TV for any of the built-in cities), weather and
  football matches for one to four teams you pick (with line-ups, table, cup rounds and scorers). Each card grows into its details.
- Few settings, each where one looks for it: four sections drop from the gear (Home, look and sound, idle and off, system), what
  few need lies under «متقدم», and what belongs to a card opens inside that card.
- A new TV asks four things and no more: the city, the team, the sound of the remote, and whether Samhan may set the TV up. With a yes it becomes the
  Home, takes its rights and turns off ads, tracking and what else the owner chose, by itself: whoever installs it only installs it. Each part is a switch
  in the gear, says what one loses, and goes off again when an update of the maker brings it back. On Android TVs, and on Samsung TVs with a root shell.
- Off until chosen: a notice when one of your teams scores, over any app; pages that are dimmer and warmer from ten in the
  evening until dawn; a button that plays the Quran radio from Riyadh; a button that shows the guests' Wi-Fi as a code.
- Settings from one of your TVs to another by a short number: «النظام», «نسخ الإعدادات بين شاشاتك».
- Security cameras from a Hikvision recorder at home, live on Home and over the whole screen: a notice when something moves,
  over any app, the recorder's clips and storage, zoom with a clearer still, and the way to see them on the phone
  ([CAMERAS.md](CAMERAS.md)). Off until the owner links a recorder.
- A prayer notice with the adhan in one of three voices, over any app or only on Home. Off until chosen.
- A screen-saver app (`SaduIdle`) that drifts a calm card around the screen.
- An optional native watcher that remembers picture settings per app, separately for SDR and
  HDR, and handles motion-based idle detection.
- Samhan's own menu on the remote's Settings key, over any app or film, with the TV's own settings in the look of the home
  screen; a volume bar and a mute mark in the same look. On Samsung TVs with that watcher, and on Android TVs.
- On Android TVs also: the sources on the source key, the TV's own settings pages drawn anew in Samhan's glass, and a
  keyboard for the remote with the figures always above the letters. On Samsung the keyboard serves Samhan's own pages.
- The TV turns itself off after four hours without the remote (never, 2, 4 or 6), with a notice that counts down two
  minutes; any key keeps it on.
- A soft sound with every key of the remote (the first start asks: one of four, or none), and one focus mark that travels from any place to the next.

It is made on a Samsung S90C (Tizen 9) and two TCL TVs (Android 11 and 14). The Android file installs on TVs of any
maker with Android 8 or later: tried on Google's own TV emulators (Android 8, 10 and 14). What differs from maker to
maker, and what to do on an older TV, is in [ANDROID.md](ANDROID.md), part L. Other Samsung models are untested.

![Samhan home on an Android TV](docs/screenshots/android-home.png)

![All apps, inputs and casting tiles](docs/screenshots/android-all-apps.png)

The same home runs on both TVs; the way to the maker's own Home is in the gear, «النظام».

## One release for every TV

| TV | Release tag | File | Install guide (for an AI assistant) | Lighter TV |
|---|---|---|---|---|
| Samsung (Tizen) | `v<version>` | `sdu-<version>.wgt` | [INSTALL.md](INSTALL.md), [SDU-SETUP.md](SDU-SETUP.md) | [SAMSUNG-TUNING.md](SAMSUNG-TUNING.md) |
| Android TV | `v<version>` | `sdu-android-<version>.apk` | [ANDROID.md](ANDROID.md) | [ANDROID.md](ANDROID.md), part D |
| Sony BRAVIA | `v<version>` | `sdu-sony-<version>.apk` (the Android file under another name) | [ANDROID.md](ANDROID.md), part L: a walk-through for Sony | by itself, as on Android |
| LG (webOS TV 6.0 or later) | `v<version>` | `sdu-lg-<version>.ipk`, **never tried on a real LG** | [LG.md](LG.md) | LG allows no app that |

All TV types share one version number (`SDU_VERSION` in `launcher/src/shared/sduVersion.ts`) and
one release per version. A release is published only once it carries every file, so every TV is
offered the same version at the same moment; each installs only its own file.

The whole project is free and open source under the MIT licence. Change anything you like.

## Build

Requires Node.js 20.19 or later (or 22.12 and later).

```sh
npm ci
npm run build                          # launcher -> dist/launcher
npm run build:android                  # Android bundle -> dist/launcher-android
npm run build:webos                    # LG package -> dist/webos/sdu-lg-<version>.ipk
# Android app (JDK 17+, Android SDK): in android/, gradle assembleRelease -> app/build/outputs/apk
node sdu/idle-app/build-global-idle.mjs  # screen-saver app -> dist/global-idle
```

Checks: `npm run lint`, `npm run test:components`, `npm test`.

## Install the launcher

[INSTALL.md](INSTALL.md) has a two-line prompt to give an AI assistant on your computer. The
assistant follows [SDU-SETUP.md](SDU-SETUP.md): Developer Mode, your own Samsung certificate,
build and install, optional cleanup of heavy apps (`aerotizen tidy`, a preview until you approve),
start-up settings, the Home key, undo and updates. No root step and no signed package: you sign
with your own certificate. Do not use AeroTizen's own install steps (`install launcher`), which
install upstream AeroTizen instead of Samhan.

## Optional: a lighter Samsung

[SAMSUNG-TUNING.md](SAMSUNG-TUNING.md) is a step-by-step guide for an AI assistant: every change
made to Samsung's own services on the maintainer's TV (AI mode, voice, SmartThings, ads, TV Plus,
phone casting and more), with the reason, a check and an undo for each. Remote-only steps work on
any TV; the rest needs a root shell.

## Optional: the native picture and idle watcher (rooted TVs only)

`sdu/watcher` is a small .NET 6 program that runs as root on the TV. It needs a TV that already
has root access through a root shell served on port 9000. Samhan adds no rooting method of its own.
The upstream AeroTizen tree is included unchanged, and that includes AeroTizen's own optional
root tooling (`cli/`, `docs/root-cli.md`); read upstream's notes before using it.

On every Home start, the launcher also tries the root shell at `http://<tv ip>:9000/exec` to stop
the stock Samsung Home helpers and start the watcher script. On a TV without that shell, this
fails quietly (Home retries every 2 minutes, the background service once a minute, on 127.0.0.1 only) and the
rest of Samhan works normally.

- Build it against the TV's own .NET 6 reference assemblies (copy them from
  `/usr/share/dotnet/shared/Microsoft.NETCore.App/6.0.x` on the TV; they are not included here):

  ```powershell
  csc -nostdlib -noconfig -target:exe -optimize+ -langversion:10 -out:sdu/watcher/bin/SaduMotionIdle.dll `
      -r:<each reference .dll> sdu/watcher/SaduMotionIdle.cs sdu/watcher/SaduAppProfiles.cs sdu/watcher/SaduNativePicture.cs sdu/watcher/SaduShell.cs sdu/watcher/SaduIdleHost.cs `
      sdu/watcher/SaduMenuHost.cs sdu/watcher/SaduRemote.cs sdu/watcher/SaduVolumeApp.cs sdu/watcher/SaduLeftApps.cs sdu/watcher/SaduAway.cs `
      sdu/watcher/SaduService.cs sdu/watcher/SaduCameras.cs sdu/watcher/SaduPrayers.cs sdu/watcher/SaduGoals.cs sdu/watcher/menu/*.cs `
      -resource:<each file of sdu/watcher/menu/art and android/app/src/main/assets/idle/*.ttf>,<its file name>
  ```

  The tests (`sdu/watcher/tests/*.cs`, compiled the same way together with
  `SaduAppProfiles.cs`, `SaduNativePicture.cs`, `SaduShell.cs`, `SaduIdleHost.cs`, `SaduMenuHost.cs`, `SaduLeftApps.cs`,
  `SaduAway.cs`, `SaduService.cs`, `SaduCameras.cs`, `SaduPrayers.cs` and `SaduGoals.cs`) run on a PC with any .NET 6+ runtime
  (`DOTNET_ROLL_FORWARD=Major`). `SaduMotionIdle.csproj` is provided but the tested path is the
  `csc` command above.
- First install (once, through the root shell): [SDU-SETUP.md](SDU-SETUP.md), step 12, takes the built file out of the
  release, so nothing has to be compiled. By hand: create `/opt/usr/share/sadu-home/motion/`, copy
  `SaduMotionIdle.dll` and `SaduMotionIdle.runtimeconfig.json` into it, and copy
  `sdu/watcher/sadu-idle-watch.sh` to `/opt/usr/share/sadu-home/sadu-idle-watch.sh`. The launcher
  starts the script on its next Home start.
- Updates: `SDU_TV=<tv address> python sdu/tv-tools/deploy_app_profiles.py`. It works only on a
  TV where the watcher is already running; it keeps a backup on the TV and rolls back if the new
  watcher does not start.
- From SDU 1.0.2 each release also carries the watcher (`sadu-watcher/SaduMotionIdle.dll`, built and
  checked by the release workflow). After the TV updates itself, the new Home puts it in place where a
  watcher is already installed (never on a TV without one), once per build, and brings the previous
  watcher back if the new one stops within its first 10 seconds (or if the TV loses power during the
  swap; that build is then not tried again on this TV). Status: `/opt/usr/share/sadu-home/watcher-update/`
  (`applied` or `failed` holds the sha256 of the bundled build).
- Picture profiles change only from edits made in Samsung's picture menus or quick panel; a mode the
  TV switches by itself (for example when a video starts) is put back, not saved.
- From SDU 1.2.6 the watcher also runs Samhan's own menu on the remote's Settings key (`sdu/watcher/menu`), a separate
  process of the same file (`SaduMotionIdle.dll menu <language>`, about 20 MB at rest). It reads and writes every setting
  through the library Samsung's menu uses (`libsettings-datafw.so`), with the TV's own names and texts, and takes the
  layout from `/usr/share/menu/fulljson/menu-tv.json`. Resets, balance, equalizer, date, network state and what the TV is
  are drawn here too (`SettingsExtras.cs`); what can only be done on Samsung's page (joining a network, Bluetooth, PIN,
  updates, calibration) says «صفحة سامسونج» under its name and opens that page at the right entry. It takes the key only after it has read the TV; if it
  ever stops or hangs, or a firmware lacks one of the functions it needs, the key is Samsung's again. While Samsung's own
  Home is on the screen the key stays Samsung's as well. Switch it off in the gear: «النظام», «متقدم», «قائمة زر الإعدادات». Its pictures are drawn by
  `node tools/menu-art.mjs`. For a trial without changing anything on the TV, start it with `SADU_MENU_DRY=1`.
- The same process draws the volume bar and the mute mark. Samsung's `org.tizen.volume-app` still changes the volume; it is
  only asked, with its own `disable` command, not to show its bars, and asked back whenever ours is not there (`SaduVolumeApp.cs`).
  With headphones, a soundbar, a receiver or the voice guide Samsung's bar stays. Off: the gear, «النظام», «متقدم», «شريط الصوت».
- After four hours without a key of the remote the watcher turns the TV off (`SaduAway.cs`; Settings «السكون والإطفاء»,
  «إطفاء الشاشة إذا ما فيه أحد»). Two minutes before, a small notice counts down (`menu/AwayNotice.cs`); any key ends it. On
  an HDMI source whose picture moves it waits two hours more. Samsung's own auto power off is moved to eight hours while this
  is on, as the safety net, and put back when it is turned off (the value before is in
  `/opt/usr/share/sadu-home/auto-power-off-before`). Status: `/tmp/sadu-away-status`.
- Apps left in the background for 12 hours are closed to free memory (never Home, the screen saver
  or services); one that has been running for more than a day goes two hours after it was left and opens fresh. The hours
  the TV spends in standby count. Choose never, 4, 8, 12 or 24 hours in the gear, «النظام», «متقدم», which also has the
  system status (processor use, free memory, apps in the background, watcher; refreshed every 5 s
  while the page is open) and a button that closes background apps now.
- From SDU 1.0.3: the launcher reaches the root shell on `127.0.0.1` first, so nothing needs the
  network or the router; the always-running background service restarts the watcher within a minute
  if it stops (a watcher whose heartbeat `/tmp/sadu-watcher-beat` is older than 90 s is restarted).
- Settings «السكون والإطفاء» also has a sleep timer (30 minutes to 2 hours, carried out by the watcher
  with the power key, also inside apps) and «السكون فوق مداخل HDMI» (off by default: Samsung keeps
  protecting the panel on HDMI sources). «النظام», «متقدم» can move the remote's Prime Video key to
  Emby and its Disney+ key to YouTube (off by default).

- From 1.3.0 it also brings the notices of the cameras and of the prayers over other apps, and from 2.0.0 of a goal
  (`SaduCameras.cs`, `SaduPrayers.cs`, `SaduGoals.cs`, `menu/CameraNotice.cs`, `menu/PrayerNotice.cs`). It asks Samhan's own background service on `127.0.0.1`, with a
  key that only the two of them know; it never talks to the recorder itself.

### Security

- «نسخ الإعدادات بين شاشاتك» opens a door in the home network (port 8796) only while that page shows its number, for ten minutes at
  most, and closes it after eight wrong numbers. It gives choices, never the recorder's user or password. The guests' Wi-Fi goes
  with them when there is one, name and password, and nothing on that way is encrypted: who listens in the home network at that
  moment can read it.
- The recorder's user and password are typed by the owner on a page the TV serves for ten minutes at most, locked with a key
  that only the code on the screen carries, and kept on that TV. The TV speaks to the recorder at home and to nobody else
  about it. Details and what to set in the recorder: [CAMERAS.md](CAMERAS.md).
- A root shell on port 9000 has no password: anyone on the same network can run any command on
  the TV, and a web page opened on a device in the house can send it one unseen. It comes from the
  program that rooted the TV. Use it only on a network you trust; Samhan itself needs it on 127.0.0.1 only.
- Rooting a TV may void its warranty and can damage it. You do this at your own risk.
- The self-update installs, as root, whatever this repository's latest release carries. The package
  is not signed: it is trusted because it comes over https from this repository and matches the
  sha256 GitHub reports, and each file matches the list inside it. Anyone who can publish a release
  here can update your TV; in automatic mode that happens without a press. A fork that changes
  `SDU_REPOSITORY` makes that its own repository.

## Updates

Home reads this repository's latest GitHub Release through the GitHub API when it starts and when
you come back to it, at most once every six hours. A release counts when its tag `v<version>` is
newer than `SDU_VERSION` in `launcher/src/shared/sduVersion.ts` and it carries the package
`sdu-<version>.wgt`. A label with the new version then shows beside the gear.

On a TV with the root shell (see below), the update installs itself, with no certificate:

1. 20 seconds after Home starts, the TV downloads the package in the background (https only, at
   most 60 MB, low priority) and checks its sha256 (GitHub's asset digest, or the release's
   `sdu-<version>.wgt.sha256` file). A failed download is tried again on later checks, three
   times per version; after that only a press tries again.
2. The label says «التحديث X جاهز · اضغط موافق للتثبيت». OK on it, or «تحديث إلى X» in
   «النظام» (System), installs it. There, «تثبيت التحديثات» chooses «يدوي» (manual, the
   default: only a press installs) or «تلقائي» (automatic: it installs by itself once Home has
   been left alone for five minutes with nothing playing).
3. The install unpacks the package next to the app, checks every file against the list
   `sdu-files.sha256` inside it, gives the files the installed app's owner and SMACK label (files
   644, folders 755),
   then swaps the new folder in for `/opt/usr/apps/DclHome001/res/wgt` and starts Home again.
   Tizen checks a package's signature only when `pkgcmd` installs it, not when the app starts, so
   the TV keeps running the files. Settings are kept.
4. The new Home tells the install job it started. Without that within 90 seconds, the previous
   files come back and the label says the update failed; it is not tried again by itself.

A release whose `config.xml` differs from the installed one (new privileges or services) cannot be
installed this way: the label and About say it needs an install from a computer.

The previous files stay in `/opt/usr/apps/DclHome001/res/.sdu-prev` until the next update. The
rollback runs inside the install job: if the TV loses power or restarts during those 90 seconds and
the new version does not start, nothing puts the old files back by itself. Put them back from a
computer through the root shell (it belongs to the program that rooted the TV, not to Samhan):

```sh
cd /opt/usr/apps/DclHome001/res && mv wgt .sdu-bad && mv .sdu-prev wgt && app_launcher -s DclHome001.Home
```

If it does not answer, install Samhan again from a computer, as the first time (INSTALL.md).

Without the root shell the label only tells you; install the new version from a computer.

To publish a version:

1. Raise `SDU_VERSION`, commit, then `npm run build` and
   `python sdu/tv-tools/build_release_asset.py`. It writes `dist/release/sdu-<version>.wgt` and
   `sdu-<version>.wgt.sha256`, unsigned. It refuses a build that holds signature files or file
   names the TV would not unpack.
2. Push a tag `v<version>` and make a GitHub Release for it (not a draft, not a pre-release) with
   both files attached.

`launcher/version.txt` is the app version the TV installs; keep it as is (3.6.0) so the TV never
sees a downgrade. A fork changes `SDU_REPOSITORY` in `sduVersion.ts` to its own repository.

## App logos

The app logos in `launcher/assets/dock/` belong to the owners of those apps and are not
under the MIT licence. Samhan shows each one only on the Home tile of its own app, to make that tile
look better. See [NOTICE.md](NOTICE.md#app-logos).

## Trademarks

Samhan is not affiliated with, endorsed by, or sponsored by Samsung. Samsung, Tizen and the names of
apps mentioned in the code are trademarks of their owners. See [NOTICE.md](NOTICE.md).

## العربية

نظام سمحان (اسمه قبل 2.0.0: SDU) واجهة رئيسية لتلفزيونات سامسونج وشاشات أندرويد بتصميم السدو: نقشة السدو وخيوط ذهبية وحمراء، والواجهة
عربية من اليمين لليسار وفيها الإنجليزي. فيه بطاقات الصلاة والطقس والمباريات، وإعدادات تنزل من
الترس، وكاميرات البيت من مسجّل هيك فيجن مع تنبيه شخص أو سيارة، وتنبيه الصلاة والأذان، وتنبيه الهدف، وهدوء الليل، وإذاعة القرآن،
وواي فاي الضيوف بالباركود، ونسخ الإعدادات بين شاشاتك، وشاشة سكون، ومراقب اختياري يحفظ إعدادات الصورة لكل برنامج، للعادي ولـHDR كل واحد لحاله.
ومن 2.1.0 يجهّز الشاشة بنفسه: يثبّته الذكاء الاصطناعي وبس، والباقي يسويه سمحان بعد ما توافق، وكل شي قفله له زر يرجّعه.
جُرّب على تلفزيون سامسونج S90C وشاشة TCL بنظام أندرويد. رقم النسخة واحد للكل، وكل إصدار
`v<رقم>` فيه ملف سامسونج `sdu-<رقم>.wgt` وملف أندرويد `sdu-android-<رقم>.apk` وملف سوني `sdu-sony-<رقم>.apk` وملف LG `sdu-lg-<رقم>.ipk`، وكل شاشة تاخذ ملفها
بس. ملف LG ما انجرّب على شاشة LG حقيقية للحين، ويشتغل كبرنامج عادي مو كواجهة رئيسية ([LG.md](LG.md)). تعليمات أندرويد للذكاء الاصطناعي في [ANDROID.md](ANDROID.md)، والكاميرات والأذان في [CAMERAS.md](CAMERAS.md). المشروع مفتوح المصدر برخصة MIT، وتقدر تعدّل عليه بحرية.

شعارات البرامج في `launcher/assets/dock/` ملك أصحابها، وما تدخل في رخصة MIT. نستخدم كل
شعار بس على خانة برنامجه نفسه في الرئيسية، عشان يتحسن شكلها.

إذا نزلت نسخة أحدث في المستودع (إصدار GitHub مثل `v1.1.0` فيه الحزمة `sdu-1.1.0.wgt`)، يطلع جنب
الترس تنبيه فيه رقم النسخة. وإذا التلفاز فيه صلاحية الروت، ينزّل التحديث بنفسه في الخلفية بدون أي
شهادة. بعدها تضغط موافق على التنبيه أو «تحديث إلى X» في «النظام»، فيثبّته التلفاز ويرجع يفتح
الرئيسية، وإعداداتك تبقى مثل ما هي. وفي «النظام» تختار «تثبيت التحديثات»: يدوي (بضغطة منك)،
أو تلقائي (يثبّت لحاله بعد خمس دقايق ما تلمس فيها الريموت وما فيه شي يشتغل). وإذا الرئيسية
الجديدة ما اشتغلت خلال 90 ثانية، يرجع التلفاز النسخة القديمة لحاله. بس لو انطفى التلفاز أو انقطعت
الكهربا في هالـ90 ثانية والنسخة الجديدة فيها خلل، ما يرجع لحاله: ثبّته من الكمبيوتر مثل أول مرة.

## License

MIT. See [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md).
