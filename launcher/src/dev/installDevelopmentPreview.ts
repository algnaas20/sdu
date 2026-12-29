import { launcherRuntime as runtime } from "../app/initializeLauncherRuntime";
import { createTizenCameras } from "../platform/tizen/createTizenCameras";
import { setTvSystem, tvSystem } from "../shared/tvSystem";

import { createPreviewCameras } from "./createPreviewCameras";
import { createPreviewContinueWatching, previewContinueSources } from "./createPreviewContinueWatching";
import { createPreviewPlatforms } from "./createPreviewPlatforms";
import { previewAppId } from "./previewApps";

const PREVIEW_MEDIUM_CARD_COLUMNS = 5;
const PREVIEW_MISSING_HDMI_PORT = 5;
const DEFAULT_HOME_APPS = ["YouTube", "Netflix", "Prime Video", "Disney+", "Apple TV", "Stremio"] as const;

// Explicit adapters and native SDK fixtures keep their own setup.
if (!("tizen" in window) && !runtime.platforms) {
  const config = runtime.config;
  runtime.config = {
    ...config,
    DEFAULTS: {
      continueWatching: true,
      continueWatchingApps: previewContinueSources.map((source) => source.id),
      homeCardColumns: PREVIEW_MEDIUM_CARD_COLUMNS,
      homeAppLayout: "scroll",
      home: DEFAULT_HOME_APPS.map(previewAppId),
    },
  };
  runtime.platforms = {
    ...createPreviewPlatforms(() => true, {
      missingHdmiPort: PREVIEW_MISSING_HDMI_PORT,
      notifyInput: (source) =>
        runtime.toast(runtime.translate("inputs.wouldSwitch", { input: runtime.inputs.label(source) })),
    }),
    nativeNavigation: (platform) => ({
      ...platform,
      commands: {
        ...platform.commands,
        openSamsungHome: () => runtime.toast(runtime.translate("handoff.wouldOpenHome")),
      },
    }),
  };
  runtime.continueWatching = createPreviewContinueWatching(runtime);
  // With the key of a camera service running on this PC the preview shows what it sends.
  const key = (window as { cameraKey?: string }).cameraKey;
  setTvSystem({
    ...tvSystem(),
    copy: {
      give: () => Promise.resolve("150 4821"),
      stop: () => undefined,
      take: (code) =>
        Promise.resolve(
          code.endsWith("4821")
            ? '{"is":"samhan-settings","family":"samsung","values":{"saduGlassClarity":100,"saduShowPrayer":false}}'
            : undefined,
        ),
    },
    goals: { configure: () => undefined },
    cameras: (key ? createTizenCameras({ files: undefined, key }) : undefined) ?? createPreviewCameras(),
  });
}
