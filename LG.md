# SDU for LG (webOS TV): guide for the AI assistant

You are helping the owner of an LG TV put SDU on it. Talk to the owner in simple Arabic. **Read this part to the owner
before anything else**, because an LG gives an app less than a Samsung or an Android TV does.

State: made for SDU 1.4.0 and tried in a browser with a made-up TV behind it. **Never tried on a real LG yet.**

## What it is on an LG, and what it is not

LG lets an ordinary app be an app, and nothing more (LG's own pages and staff answers, December 2026). So:

| | On an LG |
|---|---|
| Clock, Hijri date, prayer times with the seconds, matches, weather, idle card | yes, while SDU is open |
| The adhan and the notice at prayer time | only while SDU is open |
| Row of apps | the ones SDU knows by name and the TV says it has (`webosApps.ts`). LG gives no list, and may refuse to open them |
| HDMI and live TV | only if this TV opens them for an app; if not, they are not shown |
| Being the Home screen, opening when the TV turns on, the Home key | **no** |
| SDU's settings menu, volume bar and keyboard over other apps, picture mode | **no** |
| Security cameras | not yet |
| Updating itself | **no**: a new version comes from the computer |

Do not look for ways around these limits and do not change the TV's firmware.

## Which TV

webOS TV 5.0 (2020) or later: Settings → All Settings → Support → TV Information. On Full HD sets the page is made
smaller to fit; that was never seen on one.

## Putting it on

LG has two ways. **Developer Mode** is LG's way to try an app: it needs a free LG developer account, lasts for a number
of hours that the TV shows (about 1000 at most in December 2026), can be extended with a button while it still runs, and
when it ends the TV removes the app. LG says it is for trying, not for keeping. **LG's store** is the way to keep an app;
SDU is not in it.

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
2. Does the whole page fit, and does the mark follow the arrows and the pointer?
3. Which apps and inputs show in SDU, and does each open? `ares-install --device <name> --list` names the apps of the
   developer, `ares-launch --device <name> --running` what runs.
4. Back on SDU's first page: LG's Home has to come.
5. Leave it alone for some minutes: SDU's idle card, then LG's own screen saver. Both are right.
6. Turn the TV off and on, open SDU: are the time and the matches fresh?
7. Is it smooth? If not: SDU's settings → «النظام والتحديث» → «وضع الأداء».

## Building it yourself

`npm ci`, then `npm run build:webos` makes `dist/webos/sdu-lg-<version>.ipk` and its `.sha256`.
