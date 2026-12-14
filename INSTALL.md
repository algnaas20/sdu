# Installing SDU

SDU is installed from this repository: https://github.com/algnaas20/sdu

You need a Samsung TV with Tizen (tested on an S90C, Tizen 9), a Windows, macOS or Linux computer
on the same network as the TV, and your own Samsung account (it is used to make your own signing
certificate; nobody else's certificate works on your TV).

The easiest way is to give the prompt below to an AI coding assistant on your computer (one that
can run commands, such as Claude Code). It does the steps and asks you when it needs you, for
example to switch on Developer Mode on the TV or to sign in to your Samsung account.

## Prompt for the AI assistant

Copy everything in the box:

```text
Install SDU on my Samsung TV from https://github.com/algnaas20/sdu.

1. Clone the repository (the latest release tag, vX.Y.Z, if there is one; otherwise main) and read
   README.md, INSTALL.md, AEROTIZEN.md (Quick Start) and docs/manage-installation.md before you run
   anything.
2. Check what I have: Node.js 20.19+ (or 22.12+), git, and my TV's IP address. Ask me for anything
   you cannot find; do not guess.
3. Walk me through switching on Developer Mode on the TV with this computer's IP address, if it is
   not on yet.
4. Build: npm ci, then npm run build (the app ends up in dist/launcher).
5. Make MY OWN Samsung signing certificate for MY TV (Samsung account sign-in), and sign and
   install the build on the TV the way AEROTIZEN.md describes. Never use a certificate, password or
   file from anyone else, and never send my certificate anywhere.
6. Start the app on the TV and tell me what I should see (the Sadu home screen in Arabic).
7. Tell me in plain words how updates reach me (see "Updates" below), and which of the two cases
   applies to my TV.

Stop and ask me before anything that changes the TV beyond installing this app, and before any
root or "jailbreak" tool. Do not run root tools unless I ask for them.
```

## Updates

Every installed SDU reads this repository's latest GitHub Release by itself. It never talks to
anyone else's computer or TV.

- On a TV with a root shell (advanced; see README "rooted TVs only"): the TV downloads the new
  version from GitHub, checks it, and installs it on OK, or by itself if you choose «تلقائي»
  (automatic) in Settings > «عن النظام». No certificate is needed for these updates.
- On any other TV: a label beside the gear tells you a new version is out. Ask your AI assistant:
  "Update SDU on my TV to the latest release of https://github.com/algnaas20/sdu", and it rebuilds
  and reinstalls it with your own certificate. Your settings stay.

## بالعربي

النظام يتثبّت من هذا المستودع: https://github.com/algnaas20/sdu

تحتاج شاشة سامسونج بنظام Tizen (مجرّب على S90C)، وكمبيوتر على نفس شبكة الشاشة، وحساب سامسونج
حقك. الحساب يسوي لك شهادة توقيع خاصة فيك، وشهادة أي أحد ثاني ما تشتغل على شاشتك.

أسهل طريقة: انسخ البرومت اللي فوق (داخل المربع) وعطه للذكاء الاصطناعي في كمبيوترك (مثل Claude
Code). هو يسوي الخطوات ويسألك إذا احتاجك، مثل تشغيل وضع المطوّر في الشاشة أو تسجيل الدخول
بحساب سامسونج.

التحديثات تجي من هذا المستودع مباشرة، وما لها علاقة بجهاز أحد ثاني:

- إذا الشاشة فيها صلاحية روت (للمتقدمين): تنزّل التحديث لحالها وتثبّته لما تضغط موافق، أو لحالها
  إذا اخترت «تلقائي» في الإعدادات ← «عن النظام». وما تحتاج شهادة.
- غير كذا: يطلع لك تنبيه جنب الترس إن فيه نسخة جديدة. قل للذكاء الاصطناعي: «حدّث SDU على
  شاشتي لآخر إصدار من https://github.com/algnaas20/sdu»، ويثبّته لك من جديد، وإعداداتك تبقى.
