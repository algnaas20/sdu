import type { MessageKey } from "../i18n/catalogues";

import type { AdhanSound } from "./prayerCall";

const MUEZZINS = {
  majed: "adhan.majed",
  mulla: "adhan.mulla",
  sunbul: "adhan.sunbul",
  surayhi: "adhan.surayhi",
} as const;
const MOSQUES = {
  haram: "adhan.mosqueHaram",
  nabawi: "adhan.mosqueNabawi",
  quba: "adhan.mosqueQuba",
  turki: "adhan.mosqueTurki",
} as const;

/** The muezzin, then his mosque. */
export const adhanKeys = (sound: AdhanSound) => [MUEZZINS[sound.muezzin], MOSQUES[sound.mosque]] as const;

/** The muezzin and his mosque, as the settings, the cards and the call itself name a recording. */
export const adhanName = (sound: AdhanSound, translate: (key: MessageKey) => string) => ({
  muezzin: translate(MUEZZINS[sound.muezzin]),
  mosque: translate(MOSQUES[sound.mosque]),
});
