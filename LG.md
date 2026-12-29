# Samhan TV («سمحان TV») for LG (webOS TV): guide for the AI assistant

You are helping the owner of an LG TV put Samhan on it. Talk to the owner in simple Arabic. **Read this part to the owner
before anything else**, because an LG gives an app less than a Samsung or an Android TV does.

Until 1.4.0 its name was SDU; the files and this repository keep that name.

State: tried in LG's own simulators of webOS TV 6.0, 22, 23, 24, 25 and 26 (2021 to 2026): the first questions, Home, the cards, the
gear and the list of apps work in all of them. **Never tried on a real LG yet.** Samhan 2.1.0 does not work on webOS TV 6.0 (2021);
2.2.0 does.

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

## Before you begin

You, the assistant, have to run commands on a computer **in the same network as this TV** (the same home, the same Wi-Fi).
From another house it does not work: if you are not on such a computer, say so, and have the owner open this link with an
assistant there (such as Claude Code). A phone alone is not enough.

| Needed | How to see it |
|---|---|
| webOS TV 6.0 (2021) or later | Settings → All Settings → Support → TV Information. 5.0 (2020) was never tried, not even in a simulator: say that before you try it |
| Node.js 20 or later on the computer | `node -v`. LG's page still names 14 to 16; its tool (3.2.6, September 2026) asks for 20 |
| TV and computer in one network, no guest Wi-Fi | the TV's address is in its network settings; `ares-setup-device --search` finds it too |
| A free LG developer account | only the owner makes it, and types its password on the TV and nowhere else. Never ask for it |

On Full HD sets the page is made smaller to fit; that was never seen on a real one.

## Putting it on

LG has two ways. **Developer Mode** is LG's way to try an app: it lasts for a number of hours that the TV shows (about 1000 at
most in December 2026), can be extended with a button while it still runs, and when it ends the TV removes the app. LG says it
is for trying, not for keeping. **LG's store** is the way to keep an app; Samhan is not in it. Tell the owner this before step 1.

**The owner does steps 1 to 3 at the TV; you do the rest.** Go one step at a time and wait until each is done.

1. The owner makes an account at https://webostv.developer.lge.com (SIGN IN, top right).
2. On the TV: LG Apps → search «Developer Mode» → install, open, sign in, then «Dev Mode Status» on. The TV restarts by itself.
3. Open «Developer Mode» again and turn «Key Server» on. Six characters show at the bottom left (the passphrase). Leave this
   page open until step 6 is done.
4. On the computer, once:
   ```
   npm install -g @webos-tools/cli
   ares -V
   ```
5. Name the TV to the tool; `<address>` is the TV's, the port and the user are always these:
   ```
   ares-setup-device --add lgtv -i "host=<address>" -i "port=9922" -i "username=prisoner"
   ```
6. Fetch the key. It asks for the passphrase of step 3, capitals and small letters as shown; if your shell cannot answer a
   question, the owner runs this one line in a terminal:
   ```
   ares-novacom --device lgtv --getkey
   ares-device --system-info --device lgtv
   ```
   The second line answers with the model and the webOS version: the TV and the computer know each other now.
7. Take the two LG files of the newest release from https://github.com/algnaas20/sdu/releases/latest and compare the sha256
   (on Windows `Get-FileHash`, elsewhere `shasum -a 256`) with what the `.sha256` file says. For 2.3.0:
   ```
   curl -LO https://github.com/algnaas20/sdu/releases/download/v2.3.0/sdu-lg-2.3.0.ipk
   curl -LO https://github.com/algnaas20/sdu/releases/download/v2.3.0/sdu-lg-2.3.0.ipk.sha256
   ```
8. Install and open it:
   ```
   ares-install --device lgtv sdu-lg-2.3.0.ipk
   ares-launch --device lgtv io.github.algnaas20.samhan
   ```
9. First comes one day over Turaif, sixteen seconds (any key hurries it). Then the owner answers Samhan's questions with the remote (city, team, sound of the remote). Samhan speaks the TV's language;
   another is chosen in the gear, «النظام», «متقدم», «اللغة».
10. Tell the owner three things: Samhan is opened from LG's own row of apps, it is not the Home screen; the hours that are left
    in «Developer Mode»; and to press «EXTEND» there every few weeks, because when they have run out nothing can extend them and
    the TV removes Samhan. A TV that restarts ten times without a network ends it as well.

A new version: steps 7 and 8 again; the owner's choices stay. After Developer Mode ended: from step 2. Undo:
`ares-install --device lgtv --remove io.github.algnaas20.samhan`, or hold OK on it in LG's own row of apps and delete it.

## When something does not work

| What happens | Look at |
|---|---|
| `--getkey` finds nobody, or time runs out | «Key Server» is still on? The address is still the TV's? Both in one network, no VPN, no guest Wi-Fi? |
| The passphrase is refused | capitals and small letters; it changes when «Key Server» is turned off and on |
| Install or launch is refused, though it worked before | Developer Mode ended or was turned on anew: the key is another now, so step 6 again |
| `ares` is not found | open a new terminal after step 4 |
| Samhan stays dark or does not answer the remote | write down model and webOS version, `ares-launch --device lgtv --close io.github.algnaas20.samhan`, open it again. If it stays so, remove it and report |

## What to look at the first time, and to write down

1. `ares-device --system-info --device lgtv`: model and webOS version.
2. Does the whole page fit, and does the mark follow the arrows and the pointer? Leave the pointer lying on a row of the
   settings and walk on with the arrows: the mark must not jump back to it.
3. Which apps and inputs show in Samhan, and does each open? `ares-install --device lgtv --list` names the apps of the
   developer, `ares-launch --device lgtv --running` what runs.
4. Back on Samhan's first page: LG's Home has to come.
5. Leave it alone for some minutes: Samhan's idle card, then LG's own screen saver. Both are right.
6. Turn the TV off and on, open Samhan: are the time and the matches fresh?
7. The Quran radio: does it sound, and does it go on under the idle card?
8. Is it smooth? If not: Samhan's settings → «النظام» → «متقدم» → «وضع الأداء».

Nobody has seen Samhan on a real LG yet, so what you find is worth a lot. Write the answers in a short text for the owner to hand
to whoever sent this link: model, webOS version, Samhan's version, and what did not work. No addresses, accounts, passphrases or
serial numbers in it.

## Building it yourself

`npm ci`, then `npm run build:webos` makes `dist/webos/sdu-lg-<version>.ipk` and its `.sha256`.

## بالعربي لصاحب الشاشة

سمحان على LG **برنامج عادي**: تفتحه من شريط برامج LG، وما يصير هو الواجهة الرئيسية. فيه الساعة والصلاة والطقس والمباريات وإذاعة
القرآن، وما فيه كاميرات ولا إعدادات فوق البرامج، لأن LG ما تسمح.

تحتاج كمبيوتر على **نفس الواي فاي** حق الشاشة وفيه ذكاء اصطناعي مثل Claude Code. أرسل له رابط هذا المستودع وقل: «ركّب لي هذا على
شاشة LG». هو يسوي الباقي، وأنت عليك ثلاث أشياء بس:

1. تسوي حساب مطوّر مجاني في موقع LG، وتكتب كلمة السر بنفسك على الشاشة ولا تعطيها أحد.
2. تنزّل برنامج «Developer Mode» من متجر الشاشة، وتسجّل دخولك فيه، وتشغّل «Dev Mode Status». الشاشة بتعيد التشغيل.
3. تفتحه مرة ثانية وتشغّل «Key Server»، وتقول للذكاء الاصطناعي الستة أحرف اللي تطلع تحت.

وكل كم أسبوع افتح «Developer Mode» واضغط «EXTEND»، لأن الوقت إذا خلص تنحذف سمحان من الشاشة وتحتاج تركّبه من جديد.
