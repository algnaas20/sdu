// SDU's own release number, separate from launcher/version.txt (the app version the TV installs, kept at
// 3.6.0 so the TV never sees a downgrade). Raise this with each SDU tag pushed to the repository below.
export const SDU_VERSION = "1.2.0";
// One number for both TVs: release vX.Y.Z carries sdu-X.Y.Z.wgt (Samsung) and sdu-android-X.Y.Z.apk (Android);
// android/app/build.gradle reads SDU_VERSION too.
export const SDU_REPOSITORY = "algnaas20/sdu";
