// SDU's own release number, separate from launcher/version.txt (the app version the TV installs, kept at
// 3.6.0 so the TV never sees a downgrade). Raise this with each SDU tag pushed to the repository below.
export const SDU_VERSION = "1.0.5";
// SDU for Android TV has its own releases (tag android-vX.Y.Z with sdu-android-X.Y.Z.apk) and its own number;
// android/app/build.gradle reads it for versionName and versionCode.
export const SDU_ANDROID_VERSION = "1.0.0";
export const SDU_REPOSITORY = "algnaas20/sdu";
