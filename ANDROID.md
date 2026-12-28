# SDU for Android TV (guide for the AI assistant)

You are putting SDU on an Android TV of any maker (Google TV, or Android TV 8 or later) and making the
TV lighter, the way SDU's maintainer did on his TCLs (Android 11 and 14, armeabi-v7a, December 2026).
What another maker's TV or an older one needs besides is in part L: read it before you begin. Follow this file
from top to bottom, talking to the owner in simple Arabic. After this one-time setup the TV updates
itself from this repository's Android releases.

Android TVs need no rooting and no certificate: SDU is an ordinary app that becomes the Home screen.
Everything here can be undone, and each step says how.

## 0. Rules (read first)

- Before each change, say in one Arabic line what it is and what the owner loses, then ask. Do only
  what the owner says yes to. In part D (lightening) list every item first and wait for the owner's
  answer before turning any of them off.
- Never uninstall a system app, never factory-reset, never change the account, the network, the
  picture or the sound. Turning a system app off is always `pm disable-user`, undone with `pm enable`.
- Before removing the owner's current launcher, copy its APK to the owner's computer (step C3).
- Check, do not guess: before each package below, confirm it exists on this TV
  (`adb shell pm list packages | grep <name>`) and leave out the ones that do not.
- Talk to the TV with `adb` from the Android SDK platform-tools on the owner's computer.

## A. Connect to the TV

1. On the TV: Settings → System → About → press «Android TV OS build» seven times to show the
   developer options. Then Settings → System → Developer options: turn on «USB debugging» and,
   where the TV has it, «Network debugging» (port 5555).
2. Find the TV: `adb mdns services` lists `_adb._tcp` with its address, or read the IP address in
   Settings → Network.
3. `adb connect <TV_IP>:5555`. The TV asks once to allow the computer: the owner chooses «Always
   allow from this computer».

## B. Install SDU

1. Download `sdu-android-<version>.apk` from the newest release of this repository that has it
   (tag `v<version>`; the same release also carries the Samsung `.wgt`, which is not for Android).
   Check its sha256 against the release page or its `.sha256` file.
2. `adb install -r sdu-android-<version>.apk` (an install from the computer clears the Home choice:
   repeat C1 after it)
3. Grants for the system status page (memory, processor, apps in the background):
   `adb shell pm grant io.github.algnaas20.sdu android.permission.DUMP`
   `adb shell appops set io.github.algnaas20.sdu GET_USAGE_STATS allow`
4. Open it beside the current Home first, so the owner can try it:
   `adb shell am start -n io.github.algnaas20.sdu/.MainActivity`
   The first start asks which sound goes with the remote: one of four, or none (later in Settings «الشكل والصوت»).
5. SDU's menu on the remote's keys, its volume bar and its keyboard come with C5; until then those stay the TV's.

## C. Make SDU the Home screen

1. With the owner's yes: `adb shell cmd package set-home-activity io.github.algnaas20.sdu/.MainActivity`
   then press Home on the remote. `adb shell cmd role get-role-holders android.app.role.HOME` must
   print `io.github.algnaas20.sdu`. Where that command answers nothing (some Android 11 TVs):
   `adb shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME`
   must name `io.github.algnaas20.sdu/.MainActivity`.
   **On most makers' TVs it still names Google's Home** (`com.google.android.tvlauncher` or
   `com.google.android.apps.tv.launcherx`), although the command said «Success»: that Home puts itself
   before every other. Then tell SDU, and it answers the Home key itself once C5 is done:
   `adb shell settings put global sdu_home 1`. The maker's Home stays and opens with the button at the top
   of SDU. Undo: `adb shell settings delete global sdu_home`.
2. Undo: `adb shell settings delete global sdu_home` where it was set, then the same command with the
   previous Home (read it first with the role command above), or
   `adb uninstall io.github.algnaas20.sdu` (after part K, from 1.2.9).
3. Only if the owner asks to remove the previous launcher: copy it first
   (`adb shell pm path <package>`, then `adb pull <path> <folder on the owner's computer>`), then
   `adb uninstall <package>`. Undo: `adb install <the saved apk>`.
4. The remote's settings key opens SDU's menu once C5 is done, and the TV settings before that. SDU knows
   Android's own settings key and TCL's; for another remote see L3.
5. Allow SDU once: SDU → gear → «السكون والإطفاء» → «اسمح الآن», then «Always allow» on the question the TV
   shows. With it SDU's idle card becomes the TV's screen saver, over other apps too, casting and
   updates work, and part K below starts by itself. Undo: Developer options → «Revoke USB debugging
   authorisations».

## K. The remote's keys, the volume and the keyboard in SDU's look (from 1.2.9)

After step C5 SDU gives itself, through the TV's own ADB service, `WRITE_SECURE_SETTINGS` and
`WRITE_SETTINGS`, and turns on:

| What | Switch in SDU's Settings | How it works | Off again |
|---|---|---|---|
| Menu on the Settings key, sources on the source key | «الريموت والكيبورد», «قائمة زر الإعدادات» | `KeyService`, an accessibility service: the one way an app may hear the remote over other apps. It asks for the keys and the name of the app in front, and reads a page only while the TV's settings app is there. Where `sdu_home` is set it also asks Android whose window has the keys, without reading it | the switch; the keys are the TV's again at once |
| The TV's own settings pages in SDU's glass | with the menu | The TV's page stays on the screen and gets the keys; what it says is drawn anew over it (`PageReader`, `SettingsSkin`). Google's sign-in page keeps its own look. From 1.4.0 (Android 11 and later) the menu takes one picture of the screen each time it opens, so that what was there stays behind it when it leads to such a page: kept in memory alone, gone when the menu closes, never saved or sent | with the menu |
| Picture mode with one press (TCL) | in the menu | Android 14: TCL's own picture service. Android 11: TCL's own list, opened for a moment out of sight | - |
| Volume bar and mute mark | «الريموت والكيبورد», «شريط الصوت» | TCL's TVs show their bar before any app hears the key (on their Android 14 no app hears it at all, so SDU's bar follows the volume itself); SDU takes that window's right away: `appops set com.android.systemui SYSTEM_ALERT_WINDOW ignore` (`default` when switched off) | the switch |
| Keyboard | «الريموت والكيبورد», «كيبورد SDU» | `SduKeyboard`, an input method, made the TV's default once; the one before is kept and comes back. YouTube and a few others draw their own. Words are kept on the TV only, never from password, address, number or web page fields | the switch, which also erases the words |
| Off after hours without the remote | «السكون والإطفاء», «إطفاء الشاشة إذا ما فيه أحد» (4 hours at first) | A notice counts down two minutes, any key ends it; two hours more on an HDMI input. Android's own `attentive_timeout` moves to eight hours while this is on, and back afterwards | choose «مطفأ» |

On the maker's own Home (the button at the top) all keys stay the maker's. If the TV shows Android's
accessibility warning for SDU, tell the owner what the table says; nothing is recorded or sent.

By hand, if C5 is not wanted: `adb shell pm grant io.github.algnaas20.sdu
android.permission.WRITE_SECURE_SETTINGS`, `adb shell appops set io.github.algnaas20.sdu
WRITE_SETTINGS allow`, then open SDU once; the keyboard then needs `adb shell ime enable
io.github.algnaas20.sdu/.SduKeyboard` and `adb shell ime set` with the same name (undo: `adb shell ime
reset`; SDU's switch gives back only what SDU itself changed).

The cameras' notice and the adhan over other apps (from 1.3.0) come from the same `KeyService`. It stays on while one of them is
wanted, even with the menu's switch off. How to set them up: [CAMERAS.md](CAMERAS.md).

**Before SDU is uninstalled**, turn these switches off in SDU and set the hours to «مطفأ», so that the
TV gets back its own bar, keyboard and hours. If it is gone already: read `adb shell settings get secure
enabled_accessibility_services` and put it back without SDU's entry (others in it, separated by `:`, stay;
nothing left: `settings delete`), `adb shell ime reset`, `adb shell appops set com.android.systemui
SYSTEM_ALERT_WINDOW default` and `adb shell settings delete secure attentive_timeout`. Where they were
set: `adb shell settings delete global sdu_home`, and the same with `sdu_settings_key` and `sdu_source_key`.

## M. Cameras, prayer notice and adhan (from 1.3.0)

Offer them once SDU is the Home: «تبي كاميرات بيتك على الشاشة، أو تنبيه الصلاة والأذان؟» Then follow
[CAMERAS.md](CAMERAS.md). The large picture goes to the TV's video chip. The small ones on Home are painted by SDU, because many TVs have one layer for films
only. On chips where that was tried (MediaTek, MStar) the video chip decodes them too; on others Android itself does, which costs
about a core of the processor while Home is on the screen. On such a TV try the chip: `adb shell settings put global sdu_camera_chip 1`,
open Home again and look at both pictures for some minutes. Black, torn or wrongly coloured: `adb shell settings delete global
sdu_camera_chip`.

## D. A lighter Android (list first, then the owner's choice)

These ran in the background on the maintainer's TCL. For each one say what it does and what the
owner loses. Turn off only the ones the owner names:

| Package | What it does | What the owner loses |
|---|---|---|
| `com.google.android.katniss` | Google Assistant, voice search | The remote's microphone |
| `com.google.android.apps.mediashell` | Chromecast built-in | Casting from a phone (SDU can turn it back on, see E) |
| `com.tcl.miracast` (TCL) | Screen sharing | Mirroring a phone screen (SDU can turn it back on) |
| `com.realtek.airplay2` (Realtek TVs) | AirPlay | Casting from an iPhone (SDU can turn it back on) |
| `com.tcl.ttvs` (TCL) | Sends viewing data to TCL | Nothing visible |
| `com.google.android.tv.remote.service` | Control from the Google TV phone app | That phone control |

Turn off: `adb shell pm disable-user --user 0 <package>`. Undo: `adb shell pm enable <package>`.
Keep: Google Play services, Bluetooth, the TV input services, the TV settings app, the system UI.

## E. Casting switches inside SDU

Settings → «البرامج والمداخل» → «خيارات المداخل» has «البث من الجوال» (Chromecast and screen sharing) and «البث من الآيفون»
(AirPlay), off by default; «كل التطبيقات» has a tile for each that turns it on and opens the screen
the phone connects to. SDU switches them through the TV's own ADB service on `127.0.0.1:5555`
(library `com.tananaev:adblib`, BSD 3-Clause), so network debugging must stay on. The first time,
the TV asks to allow SDU: the owner chooses «Always allow». Once allowed, SDU also renews the
grants of B3 and sets itself as Home again after each update. Android forgets a key nobody has used
for seven days; SDU uses its own about once a day, so the question should not come back.

## F. Updates

SDU reads this repository's releases and takes the newest `v<version>` that carries
`sdu-android-<version>.apk` (Samsung and Android share one version number). The notice shows beside the gear; OK installs it through the
TV's ADB service (the TV asks to allow SDU the first time). Settings stay. Android releases are
signed with the maintainer's key; an APK signed with another key cannot update an installed SDU:
uninstall first (part K, then `adb uninstall io.github.algnaas20.sdu`), and the owner's SDU settings are lost.

## L. Another maker's TV, or an older one

SDU installs on every Android TV with Android 8 or later, whoever made it; TVs sold in the last five years
came with 9 to 14. Version 1.2.9 was tried on a TCL (Android 11) and on Google's own TV emulators (Android 8,
10 and 14, with Google's Home), not on every maker's TV. So look at these points, in this order, and settle
with the owner what differs:

1. **What it is**: `adb shell getprop ro.build.version.release`, `ro.product.manufacturer`,
   `ro.product.model`, and `adb shell dumpsys package com.google.android.webview | grep versionName`.
2. **The web engine**. SDU's Home is drawn by «Android System WebView». Below version 63 SDU shows one page
   that says so, with a button to the store; the newest one the store offers is the right one. A TV without
   the store: take the WebView its maker offers. Do not install one from a random site.
3. **The remote**. After C5 press the settings key, then `adb shell dumpsys activity service
   io.github.algnaas20.sdu/.KeyService`: `heard=<code> s<scan code>` is that key. If SDU's menu did not
   open: `adb shell settings put global sdu_settings_key <code>` (`s<scan code>` where the code is 0; several
   with commas). The source key the same way: `sdu_source_key`. It counts from the next app or page that
   opens. A key the TV itself keeps never arrives and stays the maker's.
4. **Home**: see C1, `sdu_home`.
5. **Network debugging**. SDU needs the TV's ADB service on port 5555 for C5, for casting and to update
   itself. Some TVs have only «Wireless debugging» with a pairing code, or lose the port at every restart
   (`adb tcpip 5555`): there give the grants by hand (end of part K), and update SDU from the computer with
   `adb install -r`. Say so to the owner.
6. **The maker's own settings app**. Android's pages (`com.android.tv.settings`, most makers) are drawn in
   SDU's look. A maker's own app, such as for the picture, opens in its own look. If a page comes out wrong,
   turn off «قائمة زر الإعدادات» and tell the owner.
7. **Two volume bars**: turn off «شريط الصوت».
8. **Part D** lists TCL's packages. On another maker's TV look at what runs (`adb shell dumpsys meminfo`),
   look each one up, and offer only what you are sure of.

### Sony BRAVIA (from 1.4.0)

The Sony file of a release (`sdu-sony-<version>.apk`) is the Android file under another name: SDU sees by itself that it runs on a
Sony. Updates afterwards come like on any Android TV. **SDU has not been tried on a Sony yet**: what follows is from Sony's pages
and other owners' reports, so go through points 1 to 8 with the owner and look at every step on the TV.

1. **Is it Android?** Settings → About must name Android TV or Google TV. Some small models (KDL, W series) have Sony's own
   system: SDU does not run there. The sets of 2015 stop at Android 8 at most.
2. **Never turn off Sony's or Google's Home, nor the setup** (`com.google.android.apps.tv.launcherx`,
   `com.google.android.tvlauncher`, `com.google.android.tungsten.setupwraith`), and leave out part D on a Sony: on a 2024 set
   that ended in a loop only a factory reset could stop. SDU needs none of it: `sdu_home` (C1) answers the Home key. Keep too:
   `com.sony.dtv.tvx` and every `com.sony.dtv.tvinput.*` (they show HDMI).
3. **Debugging**: Android 9 to 12: «Network debugging», port 5555. Android 14 may have «Wireless debugging» only: pair, then
   `adb tcpip 5555`; it is often gone after a restart, so give the grants by hand (end of part K).
4. **Android 14 and 13** may refuse the menu's service to an app installed from a computer («Restricted setting»):
   `adb shell appops set io.github.algnaas20.sdu ACCESS_RESTRICTED_SETTINGS allow`, then C5 again.
5. **The gear** of Sony's remote is known to SDU. If it opens Sony's own menu, see point 3 of this part. Netflix, YouTube and the
   other app keys stay Sony's.
6. **The picture** is set on Sony's own page, in Sony's look. SDU changes no picture mode there.
7. After the first night in standby look whether Home is still SDU: some sets come back to Google's Home. The Home key then opens SDU.
8. **The way back** is at the end of part K and in C2.

**Older than five years, or Android 7 and before**: the released file does not install below Android 8.
You may build one for that TV from this repository: lower `minSdk` in `android/app/build.gradle`, run
`gradle lintRelease`, and guard or replace every call it names (mostly `java.nio.file`), then try it on that
TV. It is signed with the owner's own key, so it does not update from here: say so before you start. On an
old, slow TV also turn on «وضع الأداء» in SDU's settings, and leave the menu, the keyboard and the idle
card off if the TV answers late.

## G. Health check after each step

- `adb shell cmd role get-role-holders android.app.role.HOME` prints SDU (not where C1 needed `sdu_home`).
- Home key shows SDU; OK on an app opens it; Back inside an app returns.
- `adb shell dumpsys meminfo | grep -E "TOTAL|algnaas20"` and `grep MemAvailable /proc/meminfo`
  (through `adb shell`): note the numbers for the owner.
- Left alone, the TV shows SDU's idle card: `adb shell settings get secure screensaver_components`
  names `io.github.algnaas20.sdu/.SaduDream`.
- After C5: the Settings key opens SDU's menu over an app; `adb shell settings get secure
  default_input_method` names `io.github.algnaas20.sdu/.SduKeyboard`; the volume keys show one bar, not two.
- If the screen stays black after SDU starts: `adb logcat -d | grep -A20 AndroidRuntime` and
  report it; undo with step C2 (`sdu_home` first, or SDU keeps coming back).
