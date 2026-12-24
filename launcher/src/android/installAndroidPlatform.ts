import { launcherRuntime as runtime } from "../app/initializeLauncherRuntime";
import {
  ANDROID_APP_FILTERS,
  createAndroidPlatforms,
  createAndroidSystem,
} from "../platform/android/createAndroidPlatforms";
import { setTvSystem } from "../shared/tvSystem";

// Runs before the launcher (see ../android.ts): in the Android TV shell the page has window.SduAndroid.
const bridge = window.SduAndroid;
if (bridge) {
  setTvSystem(createAndroidSystem(bridge));
  runtime.config = { ...runtime.config, ...ANDROID_APP_FILTERS };
  runtime.platforms = createAndroidPlatforms(
    bridge,
    (key, values) => runtime.translate(key, values),
    (text) => runtime.toast(text),
  );
}
