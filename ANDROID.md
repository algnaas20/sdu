# Samhan TV («سمحان TV») for Android TV (guide for the AI assistant)

Until 1.4.0 its name was SDU; the files, the package (`io.github.algnaas20.sdu`) and this repository keep that name.
**A Sony BRAVIA has a walk-through of its own in part L**: begin there, it sends you back here where the steps are the same.

You are putting Samhan on an Android TV of any maker (Google TV, or Android TV 8 or later), talking to the owner in simple
Arabic. **From 2.1.0 on you only install it: Samhan sets the TV up by itself.** The five steps below are the whole job. Everything after them is
for a step that did not come out, for a question of the owner, and for the way back. A TV of another maker or an older one: read part L first.

## The whole job

1. **Developer options, by the owner's hand**: Settings → System → About, «Android TV OS build» seven times; then System → Developer options:
   «USB debugging» and, where there is one, «Network debugging».
2. `adb connect <TV_IP>:5555` (the address: Settings → Network). The TV asks; the owner ticks the box and chooses «Allow».
3. From the newest release: `sdu-android-<version>.apk` (on a Sony `sdu-sony-<version>.apk`) and its `.sha256`. Compare, then
   `adb install -r <file>` and `adb shell am start -n io.github.algnaas20.sdu/.MainActivity`.
4. Hand the remote to the owner. A new TV shows one day over Turaif first, sixteen seconds (any key hurries it). Then Samhan asks four things: city, team, sound, and «أجهّز لك الشاشة؟». After the last one the TV asks once more,
   for Samhan itself: tick the box, «Allow».
5. A line at the bottom says «شاشتك جاهزة، وخفّت». Press Home from inside another app: Samhan comes. **Stop here.** Turn nothing off yourself, grant nothing, set
   nothing: Samhan has made itself the Home, taken its rights, and turned off what the owner chose, by names that were tried, and it does so again
   when an update of the maker brings something back.

If it says «ما كمل التجهيز»: network debugging is off, or the question was answered with no. Put that right, then gear → «النظام» → «تخفيف الشاشة» → the
button beside it goes on from where it stopped, with what the owner chose and nothing more. What the owner wants back is a switch under «اختر وش يبقى», on the same page.

This was tried from beginning to end on Google's Android 14 TV emulator, and the switches on the maintainer's TCL.

Android TVs need no rooting and no certificate: Samhan is an ordinary app that becomes the Home screen.
Everything here can be undone, and each step says how.

---

**By hand, and only where the five steps did not do it:**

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

## B. Install Samhan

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
   The first start asks four things: the city, the team, the sound of the remote, and whether to set the TV up. Each can be changed later.
5. Samhan's menu on the remote's keys, its volume bar and its keyboard come with C5; until then those stay the TV's.

## C. Make Samhan the Home screen

1. With the owner's yes: `adb shell cmd package set-home-activity io.github.algnaas20.sdu/.MainActivity`
   then press Home on the remote. `adb shell cmd role get-role-holders android.app.role.HOME` must
   print `io.github.algnaas20.sdu`. Where that command answers nothing (some Android 11 TVs):
   `adb shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME`
   must name `io.github.algnaas20.sdu/.MainActivity`.
   **On most makers' TVs it still names Google's Home** (`com.google.android.tvlauncher` or
   `com.google.android.apps.tv.launcherx`), although the command said «Success»: that Home puts itself
   before every other. Then tell Samhan, and it answers the Home key itself once C5 is done:
   `adb shell settings put global sdu_home 1`. The maker's Home stays and opens from the gear, «النظام»,
   «واجهة … الرئيسية». Undo: `adb shell settings delete global sdu_home`.
2. Undo: `adb shell settings delete global sdu_home` where it was set, then the same command with the
   previous Home (read it first with the role command above), or
   `adb uninstall io.github.algnaas20.sdu` (after part K, from 1.2.9).
3. Only if the owner asks to remove the previous launcher: copy it first
   (`adb shell pm path <package>`, then `adb pull <path> <folder on the owner's computer>`), then
   `adb uninstall <package>`. Undo: `adb install <the saved apk>`.
4. The remote's settings key opens Samhan's menu once C5 is done, and the TV settings before that. Samhan knows
   Android's own settings key and TCL's; for another remote see L3.
5. Allow Samhan once: Samhan → gear → «السكون والإطفاء» → «اسمح الآن», then «Always allow» on the question the TV
   shows. With it Samhan's idle card becomes the TV's screen saver, over other apps too, casting and
   updates work, and part K below starts by itself. Undo: Developer options → «Revoke USB debugging
   authorisations».

## K. The remote's keys, the volume and the keyboard in Samhan's look (from 1.2.9)

After step C5 Samhan gives itself, through the TV's own ADB service, `WRITE_SECURE_SETTINGS` and
`WRITE_SETTINGS`, and turns on:

The switches of the remote, the volume and the keyboard are in the gear under «النظام», «متقدم».

| What | Switch in the gear | How it works | Off again |
|---|---|---|---|
| Menu on the Settings key, sources on the source key | «قائمة زر الإعدادات» | `KeyService`, an accessibility service: the one way an app may hear the remote over other apps. It asks for the keys and the name of the app in front, and reads a page only while the TV's settings app is there. Where `sdu_home` is set it also asks Android whose window has the keys, without reading it | the switch; the keys are the TV's again at once |
| The TV's own settings pages in Samhan's glass | with the menu | The TV's page stays on the screen and gets the keys; what it says is drawn anew over it (`PageReader`, `SettingsSkin`). Google's sign-in page keeps its own look. From 1.4.0 (Android 11 and later) the menu takes one picture of the screen each time it opens, so that what was there stays behind it when it leads to such a page: kept in memory alone, gone when the menu closes, never saved or sent | with the menu |
| Picture mode with one press (TCL) | in the menu | Android 14: TCL's own picture service. Android 11: TCL's own list, opened for a moment out of sight | - |
| Volume bar and mute mark | «شريط الصوت» | TCL's TVs show their bar before any app hears the key (on their Android 14 no app hears it at all, so Samhan's bar follows the volume itself); Samhan takes that window's right away: `appops set com.android.systemui SYSTEM_ALERT_WINDOW ignore` (`default` when switched off) | the switch |
| Keyboard | «كيبورد سمحان» | `SduKeyboard`, an input method, made the TV's default once; the one before is kept and comes back. YouTube and a few others draw their own. Words are kept on the TV only, never from password, address, number or web page fields | the switch, which also erases the words |
| Off after hours without the remote | «السكون والإطفاء», «إطفاء الشاشة إذا ما فيه أحد» (4 hours at first) | A notice counts down two minutes, any key ends it; two hours more on an HDMI input. Android's own `attentive_timeout` moves to eight hours while this is on, and back afterwards | choose «مطفأ» |

On the maker's own Home all keys stay the maker's. If the TV shows Android's
accessibility warning for Samhan, tell the owner what the table says; nothing is recorded or sent.

By hand, if C5 is not wanted: `adb shell pm grant io.github.algnaas20.sdu
android.permission.WRITE_SECURE_SETTINGS`, `adb shell appops set io.github.algnaas20.sdu
WRITE_SETTINGS allow`, then open Samhan once; the keyboard then needs `adb shell ime enable
io.github.algnaas20.sdu/.SduKeyboard` and `adb shell ime set` with the same name (undo: `adb shell ime
reset`; Samhan's switch gives back only what Samhan itself changed).

The cameras' notice and the adhan over other apps (from 1.3.0) come from the same `KeyService`. It stays on while one of them is
wanted, even with the menu's switch off. How to set them up: [CAMERAS.md](CAMERAS.md).

**Before Samhan is uninstalled**, turn on again what it turned off (gear → «النظام» → «تخفيف الشاشة» → «اختر وش يبقى»: an app that is off
stays off without Samhan; by hand `adb shell pm list packages -d` and `pm enable <package>`). Then turn these switches off in Samhan and set the hours to «مطفأ», so that the
TV gets back its own bar, keyboard and hours. If it is gone already: read `adb shell settings get secure
enabled_accessibility_services` and put it back without Samhan's entry (others in it, separated by `:`, stay;
nothing left: `settings delete`), `adb shell ime reset`, `adb shell appops set com.android.systemui
SYSTEM_ALERT_WINDOW default` and `adb shell settings delete secure attentive_timeout`. Where they were
set: `adb shell settings delete global sdu_home`, and the same with `sdu_settings_key` and `sdu_source_key`.

## N. What came with 2.0.0, all off at first

Tell the owner that these are there, and turn on what he names:

| What | Where | Needs |
|---|---|---|
| «تنبيه الهدف»: the score over any app when one of his teams scores | matches card → «فرقي» | C5. While a game is on, the TV asks for its score every half minute; at other times never |
| «هدوء الليل»: Samhan's own pages and the idle card dimmer and warmer from ten in the evening until dawn | «الشكل والصوت» | nothing |
| «إذاعة القرآن»: a button that plays the Quran station from Riyadh | «الرئيسية» | nothing. It goes on under the idle card and ends when an app is opened |
| «واي فاي الضيوف»: a button that shows the network as a code for a phone's camera | «الرئيسية» | the owner writes the network and its password himself, on the TV. Do not ask for them |
| «نسخ الإعدادات بين شاشاتك»: one TV shows a number, the other writes it and takes the settings | «النظام» | both in the same network, both on 2.0.0 or later. A router that keeps its devices apart («AP isolation», guest Wi-Fi) stands in the way |

The menu of the remote's Settings key has the same six parts in the same order on every TV; what only Android has comes under them.

## M. Cameras, prayer notice and adhan (from 1.3.0)

Offer them once Samhan is the Home: «تبي كاميرات بيتك على الشاشة، أو تنبيه الصلاة والأذان؟» Then follow
[CAMERAS.md](CAMERAS.md). The large picture goes to the TV's video chip. The small ones on Home are painted by Samhan, because many TVs have one layer for films
only. On chips where that was tried (MediaTek, MStar) the video chip decodes them too; on others Android itself does, which costs
about a core of the processor while Home is on the screen. On such a TV try the chip: `adb shell settings put global sdu_camera_chip 1`,
open Home again and look at both pictures for some minutes. Black, torn or wrongly coloured: `adb shell settings delete global
sdu_camera_chip`.

## D. A lighter Android

**Samhan does this itself** (from 2.1.0: the last question of the first start, and gear → «النظام» → «تخفيف الشاشة»). The names are in
`launcher/src/platform/android/androidParts.ts`; what may never be turned off is in `Parts.java`. By hand only on a TV that does not let Samhan
use its ADB service. For each one say what it does and what the owner loses, and turn off only the ones the owner names:

| Package | What it does | What the owner loses |
|---|---|---|
| `com.google.android.katniss` | Google Assistant, voice search | The remote's microphone |
| `com.google.android.apps.mediashell` | Chromecast built-in | Casting from a phone (Samhan can turn it back on, see E) |
| `com.tcl.miracast` (TCL) | Screen sharing | Mirroring a phone screen (Samhan can turn it back on) |
| `com.realtek.airplay2` (Realtek TVs) | AirPlay | Casting from an iPhone (Samhan can turn it back on) |
| `com.google.android.tv.remote.service` | Control from the Google TV phone app | That phone control |

Turn off: `adb shell pm disable-user --user 0 <package>`. Undo: `adb shell pm enable <package>`.
Keep: Google Play services, Bluetooth, the TV input services, the TV settings app, the system UI, `com.tcl.guard`, and
**`com.tcl.ttvs`: until 2.0.2 this guide said to turn it off, because it sends viewing data. It also fetches TCL's own system updates**, and
without it the TV gets none. If you turned it off by that advice: `adb shell pm enable com.tcl.ttvs`.

## E. Casting switches inside Samhan

The gear → «النظام» → «تخفيف الشاشة» → «اختر وش يبقى» has «البث من الجوال» (Chromecast and screen sharing) and «البث من الآيفون»
(AirPlay); «كل التطبيقات» has a tile for each that turns it on and opens the screen
the phone connects to. Samhan switches them through the TV's own ADB service on `127.0.0.1:5555`
(library `com.tananaev:adblib`, BSD 3-Clause), so network debugging must stay on. The first time,
the TV asks to allow Samhan: the owner chooses «Always allow». Once allowed, Samhan also renews the
grants of B3 and sets itself as Home again after each update. Android forgets a key nobody has used
for seven days; Samhan uses its own about once a day, so the question should not come back.

## F. Updates

Samhan reads this repository's releases and takes the newest `v<version>` that carries
`sdu-android-<version>.apk` (Samsung and Android share one version number). The notice shows beside the gear; OK installs it through the
TV's ADB service (the TV asks to allow Samhan the first time). Settings stay. Android releases are
signed with the maintainer's key; an APK signed with another key cannot update an installed Samhan:
uninstall first (part K, then `adb uninstall io.github.algnaas20.sdu`), and the owner's Samhan settings are lost.

## L. Another maker's TV, or an older one

Samhan installs on every Android TV with Android 8 or later, whoever made it; TVs sold in the last five years
came with 9 to 14. Version 1.2.9 was tried on a TCL (Android 11) and on Google's own TV emulators (Android 8,
10 and 14, with Google's Home), not on every maker's TV. So look at these points, in this order, and settle
with the owner what differs:

1. **What it is**: `adb shell getprop ro.build.version.release`, `ro.product.manufacturer`,
   `ro.product.model`, and `adb shell dumpsys package com.google.android.webview | grep versionName`.
2. **The web engine**. Samhan's Home is drawn by «Android System WebView». Below version 63 Samhan shows one page
   that says so, with a button to the store; the newest one the store offers is the right one. A TV without
   the store: take the WebView its maker offers. Do not install one from a random site.
3. **The remote**. After C5 press the settings key, then `adb shell dumpsys activity service
   io.github.algnaas20.sdu/.KeyService`: `heard=<code> s<scan code>` is that key. If Samhan's menu did not
   open: `adb shell settings put global sdu_settings_key <code>` (`s<scan code>` where the code is 0; several
   with commas). The source key the same way: `sdu_source_key`. It counts from the next app or page that
   opens. A key the TV itself keeps never arrives and stays the maker's.
4. **Home**: see C1, `sdu_home`.
5. **Network debugging**. Samhan needs the TV's ADB service on port 5555 for C5, for casting and to update
   itself. Some TVs have only «Wireless debugging» with a pairing code, or lose the port at every restart
   (`adb tcpip 5555`): there give the grants by hand (end of part K), and update Samhan from the computer with
   `adb install -r`. Say so to the owner.
6. **The maker's own settings app**. Android's pages (`com.android.tv.settings`, most makers) are drawn in
   Samhan's look. A maker's own app, such as for the picture, opens in its own look. If a page comes out wrong,
   turn off «قائمة زر الإعدادات» and tell the owner.
7. **Two volume bars**: turn off «شريط الصوت».
8. **Part D** lists TCL's packages. On another maker's TV look at what runs (`adb shell dumpsys meminfo`),
   look each one up, and offer only what you are sure of.

### Sony BRAVIA: from the box to the same as on the maintainer's TVs

**Nobody has reported a Sony with Samhan yet.** The code knows some things about a Sony (its gear key, that its picture is set on its
own page, its name in Arabic), and what follows was put together from Sony's pages and other owners' reports. So do each step,
look at the TV, and write down what differs. If something does not come out as it should, the table at the end says which file
decides it, and you may change it: the project is open, and a build of your own is one command.

**1. Is it the right kind of Sony?** Settings → About must name Android TV or Google TV. Some small models (KDL, W series) have
Sony's own system: Samhan does not run there. The sets of 2015 stop at Android 8 at most. Note for later:

```sh
adb shell getprop ro.product.model; adb shell getprop ro.build.version.release; adb shell getprop ro.product.cpu.abi
adb shell dumpsys package com.google.android.webview | grep versionName
adb shell cat /proc/meminfo | head -3
```

The WebView has to be 63 or newer (point 2 above).

**2. Let the computer in.** Settings → System → About → press the build line seven times, then Developer options.
Android 8 to 12: «USB debugging» and «Network debugging», then `adb connect <TV_IP>:5555`. Android 13 and 14 may have «Wireless
debugging» only: `adb pair <TV_IP>:<pairing port>` with the code on the screen, `adb connect <TV_IP>:<port>`, and then
`adb tcpip 5555` and `adb connect <TV_IP>:5555`. On a set with a network cable the wireless kind sometimes listens on Wi-Fi only:
use the Wi-Fi address for this step.

**3. What must stay on.** Never turn off or remove these, whatever a list on the internet says: on a set of 2024 that ended in a loop
only a factory reset could stop.

| Package | Why |
|---|---|
| `com.google.android.apps.tv.launcherx`, `com.google.android.tvlauncher` | Google's Home; Samhan answers the Home key without removing it |
| `com.google.android.tungsten.setupwraith` | the setup; without it and Google's Home the TV starts over and over |
| `com.sony.dtv.tvx`, every `com.sony.dtv.tvinput.*`, `com.mediatek.tv.*` | HDMI and the tuner |

Samhan itself turns off none of these. Do not add to its list on a Sony.

**4. Install.** The newest release of this repository, file `sdu-sony-<version>.apk` (the Android file under another name; its sha256 is
beside it), then the grants of B3:

```sh
adb install -r sdu-sony-<version>.apk
adb shell pm grant io.github.algnaas20.sdu android.permission.DUMP
adb shell appops set io.github.algnaas20.sdu GET_USAGE_STATS allow
adb shell appops set io.github.algnaas20.sdu ACCESS_RESTRICTED_SETTINGS allow   # Android 13 and 14; an error on older ones is fine
adb shell am start -n io.github.algnaas20.sdu/.MainActivity
```

The owner answers its four questions with the remote; from 2.1.0 the last one does steps 5 and 6 by itself: look whether they are done before you do them. Look: the wallpaper, the cards, the row of apps, the clock. If it is slow to
draw, turn on «وضع الأداء» («النظام», «متقدم») and look again.

**5. The Home key.** On a Sony Google's Home puts itself before every other, although the command says «Success», so do both:

```sh
adb shell cmd package set-home-activity io.github.algnaas20.sdu/.MainActivity
adb shell settings put global sdu_home 1
```

**6. The owner's one yes.** Gear → «السكون والإطفاء» → «اسمح الآن», and on the TV's own question «Always allow». This turns on the menu, the
volume bar, the keyboard, the idle card over other apps, the Home key, the notices and the updates. If nothing happens, the TV has no
ADB door on port 5555 (step 2): give the grants by hand (end of part K), then:

```sh
adb shell settings put secure enabled_accessibility_services io.github.algnaas20.sdu/io.github.algnaas20.sdu.KeyService
adb shell settings put secure accessibility_enabled 1
```

(first read the setting; if another service is named there, keep it, separated by a colon).

**7. The remote.** With the real remote, not with `adb shell input`, which goes past the place where Samhan listens:

- *Home* shows Samhan, also from inside Netflix.
- *The gear* opens Samhan's menu over any app. If Sony's quick settings come instead: press the key, then
  `adb shell dumpsys activity service io.github.algnaas20.sdu/.KeyService`; the line `heard=<code> s<scan code>` is that key, and
  `adb shell settings put global sdu_settings_key <code>` teaches it (from the next app that opens).
- *Input* opens Samhan's sources. The same way: `sdu_source_key`.
- *Volume* shows one bar. Two bars: turn off «شريط الصوت».
- Netflix, YouTube and the other app keys stay Sony's.

**8. The picture and the sound.** On the Samsung and the TCLs Samhan changes the picture mode itself. On a Sony «وضع الصورة» opens Sony's
own page, in Sony's look: that is meant so, there is no way for an app that was found to be safe. (Sony's network interface,
`/sony/video` with a key the owner sets, could do it on some sets. It is not built in.)

**9. Overnight.** Turn the TV off with the remote, and look the next morning, and once more after pulling the plug for a minute: is Home
still Samhan, does the gear key still open its menu? Some sets come back to Google's Home; one press of the Home key then opens
Samhan. If the menu is gone after a restart, the ADB door closed (step 2): the grants of step 6 by hand stay.

**10. The same as on the maintainer's.** Go through this list with the owner, on the TV:

| Looks and works like his | On a Sony |
|---|---|
| Name and sun of Samhan when the TV comes on, then Home | the same; if it stands still for more than a second, note the model |
| Prayer, weather and matches cards; their settings inside each card | the same |
| Sources with their names, HDMI opens on OK | the same; names come from Sony's own input settings |
| Settings key: «كل الإعدادات» with six parts in the Samsung's order | the same six; game and smart pictures only where the TV has them |
| Volume bar, mute mark, keyboard, Sadu glass | the same |
| Idle card over apps, off after four hours without the remote | the same, after step 6 |
| Cameras of a Hikvision recorder, live on Home | the same; the small pictures use the processor unless `sdu_camera_chip` is tried (part M) |
| Casting switches | only where Chromecast is its own package; AirPlay is Sony's own setting |
| Picture mode with one press | Sony's page |

**11. When something differs**, and you want to repair it rather than live with it: clone this repository and look here first.
`android/app/src/main/java/io/github/algnaas20/sdu/`: `KeyService.java` (which key is which, what is in front), `TvSettings.java` (the menu:
every row, and what it asks Android for), `SettingsSkin.java` and `PageReader.java` (Sony's or Android's pages drawn in Samhan's look),
`TvInputs.java` (sources), `PictureMode.java` (picture modes), `RemoteKeys.java` (the settings named above), `GlassVolume.java` (volume bar).
Build with `npm run build:android` and `gradle assembleRelease` in `android/`. It is signed with your own key: uninstall the released file
first (part K, then `adb uninstall`), and from then on the owner's TV takes updates from your build only. Better for everybody: open
an issue here with the model, its Android and what you saw, without the owner's name, addresses or pictures of the house.

**12. The way back**: turn on again what is off under «تخفيف الشاشة», turn the switches of part K off in Samhan and set the hours to «مطفأ», then
`adb shell settings delete global sdu_home` (and `sdu_settings_key`, `sdu_source_key` where set), then
`adb uninstall io.github.algnaas20.sdu`. Google's Home was there all the time and is the Home again.

**Older than five years, or Android 7 and before**: the released file does not install below Android 8.
You may build one for that TV from this repository: lower `minSdk` in `android/app/build.gradle`, run
`gradle lintRelease`, and guard or replace every call it names (mostly `java.nio.file`), then try it on that
TV. It is signed with the owner's own key, so it does not update from here: say so before you start. On an
old, slow TV also turn on «وضع الأداء» in Samhan's settings, and leave the menu, the keyboard and the idle
card off if the TV answers late.

## G. Health check after each step

- `adb shell cmd role get-role-holders android.app.role.HOME` prints Samhan (not where C1 needed `sdu_home`).
- Home key shows Samhan; OK on an app opens it; Back inside an app returns.
- `adb shell dumpsys meminfo | grep -E "TOTAL|algnaas20"` and `grep MemAvailable /proc/meminfo`
  (through `adb shell`): note the numbers for the owner.
- Left alone, the TV shows Samhan's idle card: `adb shell settings get secure screensaver_components`
  names `io.github.algnaas20.sdu/.SaduDream`.
- After C5: the Settings key opens Samhan's menu over an app; `adb shell settings get secure
  default_input_method` names `io.github.algnaas20.sdu/.SduKeyboard`; the volume keys show one bar, not two.
- If the screen stays black after Samhan starts: `adb logcat -d | grep -A20 AndroidRuntime` and
  report it; undo with step C2 (`sdu_home` first, or Samhan keeps coming back).
