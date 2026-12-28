# Cameras, prayer notice and adhan in SDU (guide for the AI assistant)

From version 1.3.0, on Samsung and Android alike. Install SDU first ([SDU-SETUP.md](SDU-SETUP.md) or
[ANDROID.md](ANDROID.md)). Everything here is **off until the owner turns it on**. Talk to the owner in simple Arabic, and look
at each step on the TV before you say it works.

## 0. Rules (read first)

- **Never ask for the recorder's password, never type it, read it aloud, or keep it.** The owner types it, on the phone page
  or with the remote. Not in a chat, not in a command, not in a file.
- A recorder locks a user for about half an hour after a few wrong passwords. When it says «رفض», stop: the owner checks the
  password; do not press «اربط» again and again.
  SDU itself stops asking as soon as it is refused, and hides the cameras until the recorder is linked again.
- Change nothing in the recorder. If something has to be set there, say what and where, and the owner does it. SDU itself changes
  two things there, only when the owner presses for them: a camera's picture, and motion detection.
- Never open a port of the recorder or of the TV to the internet, and never switch on UPnP for this. It works at home only.
- Pictures of the owner's home are private: no screenshots of the cameras in reports, issues or chats unless the owner asks.

## 1. Cameras: what is needed

- A **Hikvision** recorder (NVR or DVR) or camera, or one that speaks the same language (ISAPI over http, RTSP), in the same
  network as the TV. Other makers are not supported. H.264 and H.265 both work. Tried on one: an eight-channel Hikvision NVR.
- **A user of its own for the TVs**, not `admin`. The owner makes it in the recorder: Configuration → System → User Management
  → Add → level «User» or «Operator», with only *Remote: Live View* (and *Remote: Playback* for the recordings of the log) for
  the cameras that may be seen. *Remote: Parameters Settings* only if brightness, day/night or motion detection should be set from
  the TV; without it SDU says so and the owner sets them in the recorder.
- The recorder's web and RTSP «Authentication» may stay at digest; basic is never used.
- In the router, reserve the recorder's address (DHCP reservation), so that it does not move. SDU looks for it again when it
  does, but that takes a minute.

## 2. Linking (once per TV)

1. SDU → gear → «الرئيسية» → turn on «الكاميرات». The card «اربط كاميراتك» appears on Home: OK on it opens the cameras' settings.
2. «المسجّل» → «اربط من جوالي». The owner scans the code with the phone, which has to be on the same Wi-Fi, and types the user
   and the password there. The address stays empty: the TV finds the recorder. If it says that it found none, the owner reads the
   address in the recorder (Network) and types it.
   The page comes from the TV itself, for as long as the code is on the screen, ten minutes at most. The password is locked
   in the phone with a key that only the code on the screen carries, and it is kept on that TV alone.
   «اكتبها هنا» does the same with the remote.
3. «متصل» with the recorder's model means it is done. On Home the pictures stand between the cards. OK on one fills the screen;
   left and right go to the other cameras, and OK opens the buttons: zoom (up to 8 times, the arrows move it), «وضّح» while zoomed,
   all cameras, the log («وش صار»), the camera's picture, and «الإعدادات» for everything below.
4. «مكانها» moves them under the prayer card or makes one large. Under «كل كاميرا لحالها» each can be hidden, named, and told
   what to report.

«وضّح» makes the part on the screen clearer, for a plate or a face: eight full stills of the recorder are laid over each other for
a few seconds, so that noise goes and what is really there stays. It invents nothing: what the camera never saw stays unreadable,
and something that moves gains little. It works on the live picture, not on a recording, and uses the TV only while it is asked to.

**Samsung, right after the update that brings the cameras**: the TV keeps the old background service until it restarts once.
SDU says so with a button, «أعد التشغيل الحين». Pictures over Home need nothing else. A notice over other apps needs the watcher
(SDU-SETUP.md, step 12).

**Android**: notices over other apps need step C5 of ANDROID.md («اسمح الآن»).

## 3. Notice when somebody is there

The recorder decides, not SDU, and it keeps the clips on its own disk; the TV only shows them. No notice can come before the
recorder looks for movement and tells of it:

- **Any movement**: a camera's settings → «كشف الحركة في المسجّل» says for each camera whether it is on, and «شغّله» turns it on in
  the recorder (motion detection with the areas and the recording as they are, and *Notify Surveillance Center*). Only the owner
  presses it. By hand: Event → Basic Event → Motion → Enable, and Linkage → *Notify Surveillance Center*.
- **People and cars only**: in the recorder, for each camera, Smart Event or AcuSense, *Line Crossing* or *Intrusion Detection*
  with target **Human** and **Vehicle**, with the same Linkage. Then choose «شخص», «سيارة» or both under «كل كاميرا لحالها».

One notice a minute for each camera at most; the log has them all, and also the recorder's own motion clips of the last three
days, played from there. «تخزين المسجّل» shows how large its disk is, how much is free and how old the oldest recording is.

«تنبيه الكاميرات» has four choices:

| Choice | Where the notice comes |
|---|---|
| كامل | over everything |
| أستثني برامج | over everything but the apps chosen in the list under it |
| الرئيسية والسكون | on SDU's Home and over its idle card |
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
- The recordings are not part of SDU and not in this repository. Each TV fetches the ones it was told to use from the Internet
  Archive, once, and keeps them. The line under the voice says whether they are there.
- Over other apps the same things are needed as for the cameras: the watcher on Samsung, C5 on Android. On Samsung a film
  keeps its place: Home comes up for the adhan and the app comes back after it. Without the watcher or C5 SDU calls while its
  Home is on the screen.
- The times follow the city in the same section. When they are wrong, look at the city first.

## 5. The cameras on the phone, away from home

SDU stays inside the house. For the phone the owner uses Hikvision's own app, Hik-Connect: a camera's settings → «على جوالك وأنت برا
البيت» shows codes for both shops and the steps, and says whether the recorder's service is on and connected. The owner turns
*Platform Access* on in the recorder and makes up its verification code: treat that code like a password. No port is opened.

## 6. When something is wrong

| What the owner sees | Why, and what to do |
|---|---|
| «المسجّل ما يرد» | TV and recorder are not in the same network, or the recorder is off. Guest Wi-Fi is another network. |
| «المسجّل رفض الاسم أو كلمة السر» | The user has no Live View for the cameras, or a typing mistake. Once more by the owner, then stop. |
| «المسجّل قفل المستخدم مؤقتًا» | Too many wrong passwords, perhaps from another device. Wait half an hour with the recorder switched on. |
| A camera stays dark | It is off in the recorder too, or a large stream the TV cannot decode: SDU then takes the small one by itself. |
| No notice ever comes | Section 3: motion detection is off in the recorder, or it does not *Notify Surveillance Center*. |
| «المسجّل ما سمح» at the motion button | The user has no *Remote: Parameters Settings*. The owner gives it, or turns detection on in the recorder. |
| «وضّح» says «المسجّل ما عطى صورة كاملة الحين» | The recorder gives no stills to this user, or is busy: once more after a moment. |
| The recorder is not found | Type its address. Its RTSP port has to be 554 and the web port 80, or write `address:web:rtsp`. |
| Samsung: «تحتاج إعادة تشغيل» | Once after the update, see section 2. |

What SDU keeps on the TV: the address, the user and the password (Android: locked with the TV's own key store; Samsung: in a
file of SDU's own), and the log of the last days. «فك الربط» erases them.

**A Samsung TV with a root shell on port 9000**: that shell has no password, so whoever is on the same network can read every
file of the TV, this one too. That is one more reason for a user in the recorder that may only look, and never `admin`.

## بالعربي

الكاميرات والأذان مطفية لين تشغّلها أنت من الترس، «الرئيسية». بعدها اضغط بطاقة «اربط كاميراتك»، «اربط من جوالي»، صوّر الباركود
واكتب المستخدم وكلمة السر بنفسك، ولا تعطيها للذكاء الاصطناعي ولا لأحد. الأفضل تسوي في المسجّل مستخدم للمشاهدة بس. الصور تجي
من مسجّلك داخل بيتك، وما يطلع منها شي للإنترنت. مقاطع الحركة تبقى في هارد المسجّل نفسه، والشاشة تعرضها بس. وإذا قربت
الصورة، زر «وضّح» يصفّيها لك عشان تقرأ لوحة أو تشوف وجه. والأذان له ثلاثة أصوات، وأي زر يوقفه.
