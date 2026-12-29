import type { InputSource } from "../../contracts/launcher";
import type { PlatformOverrides } from "../../contracts/platformOverrides";
import type { Translate } from "../../shared/i18n/createTranslations";
import { brandArabicName, type TvSystem } from "../../shared/tvSystem";

import { createWebosUpdates } from "./createWebosUpdates";
import type { Luna } from "./luna";
import { readPresent, readWebosApps, WEBOS_LIVE_TV, webosHdmi } from "./webosApps";

/** What the TV itself puts on the page, besides the bus. */
export interface WebosHost {
  /** Leaves to LG's own Home, as Back does on the first page of any app. */
  platformBack?(): void;
}

const LAUNCH = "luna://com.webos.applicationManager/launch";
const HDMI_PORTS = [1, 2, 3, 4] as const;

/** SDU and LG's own parts that lead nowhere from a home screen. */
export const WEBOS_APP_FILTERS = {
  STORE_PACKAGE: /./,
  HIDDEN_APPS: /^io\.github\.algnaas20\./,
} as const;

export const createWebosSystem = (host: WebosHost): TvSystem => ({
  brand: "LG",
  brandArabic: brandArabicName("LG"),
  store: "LG",
  samsungFeatures: false,
  ordinaryApp: true,
  pointer: true,
  leave: () => host.platformBack?.(),
  // Over another app an ordinary LG app can say nothing: the call to prayer is Home's alone.
  prayers: { configure: () => undefined, everywhere: () => false },
  updates: createWebosUpdates(),
});

export const createWebosPlatforms = (
  luna: Luna,
  host: WebosHost,
  translate: Translate,
  toast: (text: string) => void,
  language: () => string,
): PlatformOverrides => {
  const open = (id: string, name: string, parameters: Readonly<Record<string, unknown>> = {}) => {
    luna.ask(LAUNCH, { id, params: parameters }).catch(() => toast(translate("apps.openFailed", { name })));
  };
  return {
    apps: (platform) => ({
      ...platform,
      cacheInventory: true,
      readInstalled(done) {
        let wanted = true;
        void readWebosApps(luna, language().startsWith("ar")).then((apps) => wanted && done(apps));
        return () => {
          wanted = false;
        };
      },
      launch: (app) => open(app.id, app.name),
      openStore: () => host.platformBack?.(),
    }),
    inputs: (platform) => ({
      ...platform,
      canEmbed: false,
      ipControl: undefined,
      native: false,
      refreshBeforeHdmi: false,
      openNative(source) {
        const live = source.type === "TV";
        open(
          live ? WEBOS_LIVE_TV : webosHdmi(source.number ?? 1),
          live ? translate("inputs.liveTv") : "HDMI " + source.number,
        );
        return true;
      },
      // LG tells an app neither which inputs there are nor what hangs on them: the ones it opens like an app are shown.
      read(done) {
        let wanted = true;
        void readPresent(luna, [...HDMI_PORTS.map(webosHdmi), WEBOS_LIVE_TV]).then((present) => {
          if (wanted) {
            done([
              ...HDMI_PORTS.filter((number) => present.includes(webosHdmi(number))).map((number): InputSource => ({
                type: "HDMI",
                number,
                connected: true,
              })),
              ...(present.includes(WEBOS_LIVE_TV) ? [{ type: "TV", number: 1 }] : []),
            ]);
          }
        });
        return () => {
          wanted = false;
        };
      },
    }),
    nativeNavigation: (platform) => ({
      ...platform,
      commands: { ...platform.commands, openSamsungHome: () => host.platformBack?.() },
    }),
  };
};
