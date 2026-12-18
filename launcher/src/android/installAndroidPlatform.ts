import { launcherRuntime as runtime } from "../app/initializeLauncherRuntime";
import { ANDROID_APP_FILTERS, createAndroidPlatforms } from "../platform/android/createAndroidPlatforms";

// Runs before the launcher (see ../android.ts): in the Android TV shell the page has window.SduAndroid.
const bridge = window.SduAndroid;
if (bridge) {
  runtime.config = { ...runtime.config, ...ANDROID_APP_FILTERS };
  runtime.platforms = createAndroidPlatforms(bridge);
}
