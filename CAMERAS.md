# Cameras, prayer notice and adhan in Samhan (guide for the AI assistant)

From version 1.3.0, on Samsung and Android alike. Install Samhan first ([SDU-SETUP.md](SDU-SETUP.md) or
[ANDROID.md](ANDROID.md)). Everything here is **off until the owner turns it on**. Talk to the owner in simple Arabic, and look
at each step on the TV before you say it works.

## 0. Rules (read first)

- **Never ask for the recorder's password, never type it, read it aloud, or keep it.** The owner types it, on the phone page
  or with the remote. Not in a chat, not in a command, not in a file.
- A recorder locks a user for about half an hour after a few wrong passwords. When it says «رفض», stop: the owner checks the
  password; do not press «اربط» again and again.
  Samhan itself stops asking as soon as it is refused, and hides the cameras until the recorder is linked again.
- Change nothing in the recorder. If something has to be set there, say what and where, and the owner does it. Samhan itself changes
  three things there, only when the owner presses for them: a camera's picture, motion detection, and how good the recordings are.
- Never open a port of the recorder or of the TV to the internet, and never switch on UPnP for this. It works at home only.
- Pictures of the owner's home are private: no screenshots of the cameras in reports, issues or chats unless the owner asks.

## 1. Cameras: what is needed

- A **Hikvision** recorder (NVR or DVR) or camera, or one that speaks the same language (ISAPI over http, RTSP), in the same
  network as the TV. Other makers are not supported. H.264 and H.265 both work. Tried on one: an eight-channel Hikvision NVR.
- **A user of its own for the TVs**, not `admin`. The owner makes it in the recorder: Configuration → System → User Management
  → Add → level «User» or «Operator», with only *Remote: Live View* (and *Remote: Playback* for the recordings of the log) for
  the cameras that may be seen. *Remote: Parameters Settings* only if brightness, day/night or motion detection should be set from
  the TV; without it Samhan says so and the owner sets them in the recorder.
- The recorder's web and RTSP «Authentication» may stay at digest; basic is never used.
- In the router, reserve the recorder's address (DHCP reservation), so that it does not move. Samhan looks for it again when it
  does, but that takes a minute.

## 2. Linking (once per TV)

1. Samhan → gear → «الرئيسية» → turn on «الكاميرات». The card «اربط كاميراتك» appears on Home: OK on it opens the cameras' settings.
2. «المسجّل» → «اربط من جوالي». The owner scans the code with the phone, which has to be on the same Wi-Fi, and types the user
   and the password there. The address stays empty: the TV finds the recorder. If it says that it found none, the owner reads the
   address in the recorder (Network) and types it.
   The page comes from the TV itself, for as long as the code is on the screen, ten minutes at most. The password is locked
   in the phone with a key that only the code on the screen carries, and it is kept on that TV alone.
   «اكتبها هنا» does the same with the remote.
3. «متصل» with the recorder's model means it is done. On Home the pictures stand between the cards. OK on one fills the screen;
   left and right go to the other cameras, and OK opens the buttons: zoom (up to 8 times, the arrows move it), «وضّح» while zoomed,
   all cameras, the log («وش صار»), the camera's picture, and «الإعدادات», which opens inside this page.
4. There, «على الرئيسية»: which camera stands on which side («ترتيب الكاميرات», «بدّل أماكنهم»), and where they stand («مكانها»).
   «الكاميرات»: each can be hidden, named, and told what to report. «المسجّل»: storage, motion, quality of the recordings, the phone.

«وضّح» makes the part on the screen clearer, for a plate or a face: up to 40 pictures of the camera's full stream (4K where it is one)
are laid over each other for a few seconds, so that noise goes and what is really there stays. It invents nothing: a plate that is
fifty dots wide on the camera's chip stays unreadable, and something that moves gains little. For plates at the end of a street the
answer is a camera with a longer lens there, not the TV. It works on the live picture, not on a recording.

**The quality of what the recorder keeps** is a setting of its own («جودة التسجيل»: عادية, عالية, أعلى شي), and it is what «وضّح» has to
work with. Higher fills the disk sooner; the line beside it says for how many days it will hold. Older recordings go first, as ever.

**Samsung, right after the update that brings the cameras**: the TV keeps the old background service until it restarts once.
Samhan says so with a button, «أعد التشغيل الحين». Pictures over Home need nothing else. A notice over other apps needs the watcher
(SDU-SETUP.md, step 12).

**Android**: notices over other apps need step C5 of ANDROID.md («اسمح الآن»).

## 3. Notice when somebody is there

The recorder decides, not Samhan, and it keeps the clips on its own disk; the TV only shows them. No notice can come before the
recorder looks for movement and tells of it:

- **Any movement**: the cameras' settings → «كشف الحركة» says for each camera whether it is on, and «شغّله» turns it on in the recorder,
  with its areas and its recording as they are. Only the owner presses it. A recorder that notices movement but tells nobody is
  read by its own log: the notice then comes within a quarter of a minute («شغال، يوصلك خلال ربع دقيقة»), and «خله فوري» makes the
  recorder tell the TV at once (*Notify Surveillance Center*). By hand: Event → Basic Event → Motion → Enable, and Linkage.
- **People and cars only**: in the recorder, for each camera, Smart Event or AcuSense, *Line Crossing* or *Intrusion Detection*
  with target **Human** and **Vehicle**, with the same Linkage. Then choose «شخص», «سيارة» or both for each camera under «الكاميرات».

- **Not from far away**: under each camera «وين ننتبه؟» has two choices. «الشارع قدام البيت» leaves out the uppermost ninth of the
  picture, where a street that crosses far away would call all day; «كل الصورة» is as recorders come. It is written into the
  recorder's own movement grid when the owner chooses it, and chosen back the same way. A recorder that records only while
  something moves then records nothing of that part either.

One notice a minute for each camera at most; the log has them all, and also the recorder's own motion clips of the last three
days, played from there. What has just happened lies in the file the recorder is still writing, often for the better part of an
hour, and a Hikvision plays that file for nobody. So Samhan keeps about twelve seconds of the newest alerts itself (the last
twelve, out of the small stream, never over the internet) and shows those; of what happened while the TV was off it shows the
recorder's own still until the file is closed. «تخزين المسجّل» shows how large its disk is, how much is free and how old the oldest recording is.

«تنبيه الكاميرات» has four choices:

| Choice | Where the notice comes |
|---|---|
| دايم | over everything |
| إلا برامج | over everything but the apps chosen in the list under it |
| الرئيسية | on Samhan's Home and over its idle card |
| بدون | nowhere; the log goes on |

«شكل التنبيه» shows one at once. On the notice OK opens the camera and Back sends it away.

## 4. Prayer notice and adhan

The prayer card on Home → «الإعدادات» → «تنبيه الصلاة», with the same four choices. Under it the voice, the same for all five
prayers:

| Choice | Who calls |
|---|---|
| الحرم المكي | علي أحمد ملا |
| مسجد قباء | عبدالمجيد السريحي |
| مسجد الإمام تركي بالرياض (نجدي) | عبدالعزيز بن ماجد |
| بدون صوت | the notice alone |

- The button beside it plays it at once. Any key stops an adhan.
- The recordings are not part of Samhan and not in this repository. Each TV fetches the ones it was told to use from the Internet
  Archive, once, and keeps them. The line under the voice says whether they are there.
- Over other apps the same things are needed as for the cameras: the watcher on Samsung, C5 on Android. On Samsung a film
  keeps its place: Home comes up for the adhan and the app comes back after it. Without the watcher or C5 Samhan calls while its
  Home is on the screen.
- The times follow the city in the same section. When they are wrong, look at the city first.

## 5. The cameras on the phone, away from home

Samhan stays inside the house. For the phone the owner uses Hikvision's own app, Hik-Connect. Everything is done from the TV: the
cameras' settings → «على جوالك وأنت برا البيت» → «اربط جوالك», four steps, one at a time:

1. the app, with the code of the shop for an iPhone or an Android phone;
2. an account in the app;
3. the recorder: a code to scan inside the app (+, *Scan QR Code*), and beside it the verification code and the recorder's number, to
   type if the app asks. Where the recorder's phone service (*Platform Access*) is off, a button turns it on, with a verification code of
   its own if it had none; only the owner presses it;
4. a try with the phone's mobile data.

The verification code is like a password: it is read from the recorder while that step is on the screen, and kept nowhere. An assistant
does not ask for it and does not take pictures of that step. «added by another account» means that somebody else's phone, often
the installer's, has the recorder: it has to be deleted there first. No port is opened.

## 6. When something is wrong

| What the owner sees | Why, and what to do |
|---|---|
| «المسجّل ما يرد» | TV and recorder are not in the same network, or the recorder is off. Guest Wi-Fi is another network. |
| «المسجّل رفض الاسم أو كلمة السر» | The user has no Live View for the cameras, or a typing mistake. Once more by the owner, then stop. |
| «المسجّل قفل المستخدم مؤقتًا» | Too many wrong passwords, perhaps from another device. Wait half an hour with the recorder switched on. |
| A camera stays dark | It is off in the recorder too, or a large stream the TV cannot decode: Samhan then takes the small one by itself. |
| No notice ever comes | Section 3: motion detection is off in the recorder («كشف الحركة» says so). |
| «المسجّل ما سمح» at the motion button | The user has no *Remote: Parameters Settings*. The owner gives it, or turns detection on in the recorder. |
| «وضّح» says «المسجّل ما عطى صورة كاملة الحين» | The recorder is busy, or the TV cannot decode the full stream beside the others: once more after a moment. |
| A camera's picture buttons change nothing | They say why: the user has no *Remote: Parameters Settings*, or the camera has no such setting. |
| «المقطع يفتح لما يقفل المسجّل ملفه» | It happened while the TV was off, and the recorder is still writing that file (section 3). The still shows it meanwhile. |
| The recorder is not found | Type its address. Its RTSP port has to be 554 and the web port 80, or write `address:web:rtsp`. |
| Samsung: «كمّل التحديث» or «تحتاج إعادة تشغيل» | Once after the update, see section 2. |

What Samhan keeps on the TV: the address, the user and the password (Android: locked with the TV's own key store; Samsung: in a
file of Samhan's own), and the log of the last days. «فك الربط» erases them.

**A Samsung TV with a root shell on port 9000**: that shell has no password, so whoever is on the same network can read every
file of the TV, this one too. That is one more reason for a user in the recorder that may only look, and never `admin`.

## بالعربي

الكاميرات والأذان مطفية لين تشغّلها أنت من الترس، «الرئيسية». بعدها اضغط بطاقة «اربط كاميراتك»، «اربط من جوالي»، صوّر الباركود
واكتب المستخدم وكلمة السر بنفسك، ولا تعطيها للذكاء الاصطناعي ولا لأحد. الأفضل تسوي في المسجّل مستخدم للمشاهدة بس. الصور تجي
من مسجّلك داخل بيتك، وما يطلع منها شي للإنترنت. مقاطع الحركة تبقى في هارد المسجّل نفسه، والشاشة تعرضها بس. وإذا قربت
الصورة، زر «وضّح» يصفّيها لك عشان تقرأ لوحة أو تشوف وجه. والأذان له ثلاثة أصوات، وأي زر يوقفه.
