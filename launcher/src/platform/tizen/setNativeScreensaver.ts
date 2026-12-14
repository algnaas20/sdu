import { setSaduSystemScreensaver } from "./saduSystem";

interface ScreensaverApi {
  AppCommonScreenSaverState: { SCREEN_SAVER_OFF: number; SCREEN_SAVER_ON: number };
  setScreenSaver(state: number, success: () => void, failure: (error: unknown) => void): void;
}

export const setNativeScreensaver = (enabled: boolean): void => {
  setSaduSystemScreensaver(enabled);
  const api = (window as Window & { webapis?: { appcommon?: ScreensaverApi } }).webapis?.appcommon;
  if (!api) {
    return;
  }
  try {
    const state = api.AppCommonScreenSaverState;
    api.setScreenSaver(
      enabled ? state.SCREEN_SAVER_ON : state.SCREEN_SAVER_OFF,
      () => undefined,
      (error) => console.warn("Sadu screensaver control", error),
    );
  } catch (error) {
    console.warn("Sadu screensaver control", error);
  }
};
