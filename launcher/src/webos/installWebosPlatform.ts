import { launcherRuntime as runtime } from "../app/initializeLauncherRuntime";
import {
  createWebosPlatforms,
  createWebosSystem,
  WEBOS_APP_FILTERS,
  type WebosHost,
} from "../platform/webos/createWebosPlatforms";
import { createLuna, type LunaBridgeClass } from "../platform/webos/luna";
import { renameBack } from "../platform/webos/webosKeys";
import { startPointer } from "../platform/webos/webosPointer";
import { setTvSystem } from "../shared/tvSystem";

// Runs before the launcher (see ../webos.ts). The bus is there on every LG TV; `webOSSystem` is called `PalmSystem` on
// the older ones.
const tv = window as Window & { PalmServiceBridge?: LunaBridgeClass; PalmSystem?: WebosHost; webOSSystem?: WebosHost };
// LG gives a page 1280 pixels across on its Full HD sets; SDU is drawn for 1920.
const PAGE_WIDTH = 1920;
if (window.innerWidth < PAGE_WIDTH) {
  document.documentElement.style.setProperty("zoom", String(window.innerWidth / PAGE_WIDTH));
}
renameBack(window);
startPointer(document);
const host: WebosHost = { platformBack: () => (tv.webOSSystem ?? tv.PalmSystem)?.platformBack?.() };
setTvSystem(createWebosSystem(host));
if (tv.PalmServiceBridge) {
  runtime.config = { ...runtime.config, ...WEBOS_APP_FILTERS };
  runtime.platforms = createWebosPlatforms(
    createLuna(tv.PalmServiceBridge, window),
    host,
    (key, values) => runtime.translate(key, values),
    (text) => runtime.toast(text),
    () => document.documentElement.lang || navigator.language,
  );
}
