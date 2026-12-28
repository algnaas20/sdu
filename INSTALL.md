# Installing SDU

SDU is installed from this repository: https://github.com/algnaas20/sdu

You need a Samsung TV with Tizen (tested on an S90C, Tizen 9), a Windows, macOS or Linux computer
on the same network as the TV, and your own Samsung account (it is used to make your own signing
certificate; nobody else's certificate works on your TV). The assistant installs Node.js, git and
Python 3.10+ on the computer if they are missing.

Give the prompt below to an AI coding assistant on your computer (one that can run commands, such
as Claude Code). It follows [SDU-SETUP.md](SDU-SETUP.md): it installs SDU, offers to remove heavy
apps, tunes the TV's start-up settings and the Home key, and asks you before each change.

## Prompt for the AI assistant

```text
Clone https://github.com/algnaas20/sdu, read SDU-SETUP.md and follow it with me step by step.
Talk to me in simple Arabic and ask me before every change to the TV.
```

## Lighter Samsung (optional)

[SAMSUNG-TUNING.md](SAMSUNG-TUNING.md) holds every change SDU's maintainer made to Samsung's own
services on his TV (what was turned off and why, how to check it, how to undo it). Give your
assistant this prompt after SDU is installed:

```text
Read https://github.com/algnaas20/sdu/blob/main/SAMSUNG-TUNING.md and follow it with me step by
step on my TV. Talk to me in simple Arabic and ask me before every change.
```

Without a root shell on the TV only its remote steps apply (for example turning AI mode off).

## Updates

Every installed SDU reads this repository's latest GitHub Release by itself. It never talks to
anyone else's computer or TV.

- On a TV with a root shell (advanced; see README "rooted TVs only"): the TV downloads the new
  version from GitHub, checks it, and installs it on OK, or by itself if you choose «تلقائي»
  (automatic) in Settings > «النظام والتحديث». No certificate is needed for these updates.
- On any other TV: a label beside the gear tells you a new version is out. Ask your AI assistant:
  "Update SDU on my TV to the latest release of https://github.com/algnaas20/sdu", and it rebuilds
  and reinstalls it with your own certificate. Your settings stay.

## Publishing a new version (maintainers)

1. Raise `SDU_VERSION` in `launcher/src/shared/sduVersion.ts` (for example `1.0.1`). Leave
   `launcher/version.txt` as it is.
2. Run the checks: `npm run lint`, `npm run test:components`, `npm test`, `npm run build`.
3. Commit, then tag the commit with the same number: `git tag -a v1.0.1 -m "SDU 1.0.1"`.
4. Push `main` and the tag (`git push origin main`, then `git push origin v1.0.1`).
5. The `Release` workflow (`.github/workflows/release.yml`) builds the package and publishes the
   GitHub Release `v1.0.1` with `sdu-1.0.1.wgt` and `sdu-1.0.1.wgt.sha256`. It refuses a tag that
   is not `v` + `SDU_VERSION`, and it never replaces a release that already exists.
6. TVs see the new release the next time Home is shown (at most once every 6 hours), or at once from «النظام والتحديث».

To publish an existing tag again after a failed run, open Actions > Release > Run workflow and
enter the tag.

### Android releases (maintainers)

Android uses the same number and the same release: after the workflow above publishes `v<version>`,
add the Android file to it.

1. Same `SDU_VERSION` as above, same checks.
2. `npm run build:android`, then in `android/`: `gradlew assembleRelease` (Gradle 8.9). The release key stays on
   the maintainer's computer (`%USERPROFILE%/.sdu-signing/signing.properties`, or the file named by
   `SDU_SIGNING`), never in this repository or its secrets. Losing it means every Android TV must
   uninstall and install SDU again, so keep an offline copy.
3. Rename the APK to `sdu-android-<version>.apk`, write its `sdu-android-<version>.apk.sha256`, and
   attach both to the release `v<version>` (Edit release on GitHub). Android TVs look among the
   repository's last 100 releases for the newest one that has the APK.

## بالعربي

النظام يتثبّت من هذا المستودع: https://github.com/algnaas20/sdu

تحتاج شاشة سامسونج بنظام Tizen (مجرّب على S90C)، وكمبيوتر على نفس شبكة الشاشة، وحساب سامسونج
حقك. الحساب يسوي لك شهادة توقيع خاصة فيك، وشهادة أي أحد ثاني ما تشتغل على شاشتك.

أسهل طريقة: انسخ البرومت اللي فوق (داخل المربع) وعطه للذكاء الاصطناعي في كمبيوترك (مثل Claude
Code). هو يمشي على الدليل `SDU-SETUP.md` خطوة خطوة ويكلمك بالعربي:

- يجهّز الكمبيوتر، ويعلّمك تشغّل وضع المطوّر في الشاشة ضغطة ضغطة.
- يسوي لك شهادة توقيع بحسابك أنت، ويثبّت النظام.
- يعرض لك البرامج الثقيلة ويشرح كل واحد بسطر، ويحذف بس اللي توافق عليه، ويعلّمك تطفي اللي
  سامسونج تمنع حذفه.
- يضبط الشاشة: يطفي تشغيل آخر برنامج وSamsung TV Plus تلقائيًا، ويحفظ الواجهة الأصلية قبل أي
  تغيير، ويخلي زر Home يفتح نظامنا، ويشرح لك كيف ترجع لكل شي.
- إذا الشاشة فيها صلاحية روت: يركّب القطعة اللي تخلي قائمة الإعدادات وشريط الصوت وعلامة الكتم بشكل نظامنا، وبعدها
  يعرض عليك تخفيف خدمات سامسونج مجموعة مجموعة (`SAMSUNG-TUNING.md`).

وقبل أي تغيير في الشاشة يسألك أول.
التحديثات تجي من هذا المستودع مباشرة، وما لها علاقة بجهاز أحد ثاني:

- إذا الشاشة فيها صلاحية روت (للمتقدمين): تنزّل التحديث لحالها وتثبّته لما تضغط موافق، أو لحالها
  إذا اخترت «تلقائي» في الإعدادات ← «النظام والتحديث». وما تحتاج شهادة.
- غير كذا: يطلع لك تنبيه جنب الترس إن فيه نسخة جديدة. قل للذكاء الاصطناعي: «حدّث SDU على
  شاشتي لآخر إصدار من https://github.com/algnaas20/sdu»، ويثبّته لك من جديد، وإعداداتك تبقى.

### إصدار نسخة جديدة (لصاحب المستودع)

1. غيّر الرقم `SDU_VERSION` في `launcher/src/shared/sduVersion.ts` (مثلًا `1.0.1`).
2. شغّل الفحوص، واحفظ التعديل، وحط الوسم بنفس الرقم: `v1.0.1`.
3. ارفع `main` والوسم.
4. قيت هب يجهّز الإصدار لحاله ويرفق ملفي التحديث، والشاشات تشوفه في فحصها الجاي. إذا الوسم ما يطابق
   الرقم اللي في الكود، يرفض ولا ينشر شي.
