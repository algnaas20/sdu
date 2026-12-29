# Samhan («سمحان») for LG (webOS TV): guide for the AI assistant

You are helping the owner of an LG TV put Samhan on it. Talk to the owner in simple Arabic. **Read this part to the owner
before anything else**, because an LG gives an app less than a Samsung or an Android TV does.

Until 1.4.0 its name was SDU; the files and this repository keep that name.

State: tried in LG's own simulators of webOS TV 6.0, 22, 23, 24, 25 and 26 (2021 to 2026): the first questions, Home, the cards, the
gear and the list of apps work in all of them. **Never tried on a real LG yet.** Samhan 2.1.0 does not work on webOS TV 6.0 (2021);
the version after it does.

## What it is on an LG, and what it is not

LG lets an ordinary app be an app, and nothing more (LG's own pages and staff answers, December 2026). So:

| | On an LG |
|---|---|
| Clock, Hijri date, prayer times with the seconds, matches, weather, idle card, night calm | yes, while Samhan is open |
| The questions of the first start, the settings inside each card, Samhan's keyboard on its own pages | yes |
| The adhan and the notice at prayer time | only while Samhan is open, and its settings offer no more than that |
| Quran radio | yes, while Samhan is open; it stops when another app opens |
| The guests' Wi-Fi as a code for their phones | yes |
| Row of apps | the ones Samhan knows by name and the TV says it has (`webosApps.ts`). LG gives no list, and may refuse to open them |
| HDMI and live TV | only if this TV opens them for an app; if not, they are not shown. LG does not say what hangs on a plug |
| Being the Home screen, opening when the TV turns on, the Home key | **no** |
| Samhan's settings menu, volume bar and keyboard over other apps, picture mode, turning the TV off | **no** |
| The notice of a goal over what is watched | **no** |
| Security cameras | **no**: a page cannot read the recorder's stream, and nothing was made for it on an LG |
| Turning off what weighs on the TV (ads, voice, casting) | **no**: LG gives no app the right to |
| Copying the settings from another TV | **no**: that goes through a small service that an LG does not have |
| Updating itself | **no**: Samhan says that there is a new version, and it comes from the computer |

Do not look for ways around these limits and do not change the TV's firmware.

## Which TV

webOS TV 5.0 (2020) or later: Settings → All Settings → Support → TV Information. On Full HD sets the page is made
smaller to fit; that was never seen on one.

## Putting it on

LG has two ways. **Developer Mode** is LG's way to try an app: it needs a free LG developer account, lasts for a number
of hours that the TV shows (about 1000 at most in December 2026), can be extended with a button while it still runs, and
when it ends the TV removes the app. LG says it is for trying, not for keeping. **LG's store** is the way to keep an app;
Samhan is not in it.

1. The owner makes an account at https://webostv.developer.lge.com and types the password himself.
2. On the TV: LG Apps → «Developer Mode» → install, open, sign in, «Dev Mode Status» on. The TV restarts.
3. In that app turn «Key Server» on. It shows a passphrase.
4. On a computer in the same network, with Node.js 20 or later:
   ```
   npm install -g @webos-tools/cli
   ares-setup-device
   ```
   Add a device: the TV's address, port 9922, user `prisoner`. Then `ares-novacom --device <name> --getkey` and the
   passphrase.
5. Take `sdu-lg-<version>.ipk`, check its sha256 against its `.sha256` file, and:
   ```
   ares-install --device <name> sdu-lg-<version>.ipk
   ares-launch --device <name> io.github.algnaas20.samhan
   ```
6. Tell the owner the date Developer Mode ends, and where the button to extend it is.

A new version: the same `ares-install` again; the owner's choices stay. Undo: `ares-install --device <name> --remove
io.github.algnaas20.samhan`, or hold OK on it in LG's own row of apps and delete it.

## What to look at the first time, and to write down

1. `ares-device --system-info --device <name>`: model and webOS version.
2. Does the whole page fit, and does the mark follow the arrows and the pointer? Leave the pointer lying on a row of the
   settings and walk on with the arrows: the mark must not jump back to it.
3. Which apps and inputs show in Samhan, and does each open? `ares-install --device <name> --list` names the apps of the
   developer, `ares-launch --device <name> --running` what runs.
4. Back on Samhan's first page: LG's Home has to come.
5. Leave it alone for some minutes: Samhan's idle card, then LG's own screen saver. Both are right.
6. Turn the TV off and on, open Samhan: are the time and the matches fresh?
7. The Quran radio: does it sound, and does it go on under the idle card?
8. Is it smooth? If not: Samhan's settings → «النظام» → «متقدم» → «وضع الأداء».

## Building it yourself

`npm ci`, then `npm run build:webos` makes `dist/webos/sdu-lg-<version>.ipk` and its `.sha256`.
