import { render } from "preact";

import type { LauncherConfig, RemoteKeyHandler } from "../contracts/launcher";
import type { SettingsService } from "../contracts/preferences";
import type { Translate } from "../shared/i18n/createTranslations";
import { GUESTS_TILE, ownTileIds, QURAN_TILE } from "../shared/ownTiles/ownTiles";
import { quranRadio } from "../shared/ownTiles/quranRadio";
import { createStore } from "../shared/state/createStore";

import { GuestCode } from "./GuestCode/GuestCode";

/** Android says so when the screen goes off, also under the idle card, where the page is hidden already (MainActivity). */
export const TV_DARK = "samhan:tv-dark";
/** An idle card of the TV's own needs a moment before it says that it lies over Home. */
const RESTS_MS = 1500;

interface Options {
  readonly focusHome: () => void;
  readonly keys: Pick<LauncherConfig["KEY"], "BACK" | "ENTER" | "ESC">;
  /** The list of apps is read again: a button came or went. */
  readonly refresh: () => void;
  readonly resting: () => boolean;
  readonly settings: Pick<SettingsService, "getSnapshot" | "subscribe">;
  readonly toast: (message: string) => void;
  readonly translate: Translate;
}

/** What SDU's own buttons on Home do (shared/ownTiles): the Quran radio plays or stops, the guests' network shows its code. */
export const mountOwnButtons = (
  document: Document,
  { focusHome, keys, refresh, resting, settings, toast, translate }: Options,
) => {
  const window = document.defaultView as Window;
  const shown = createStore(false);
  let host: HTMLElement | undefined;
  let timer: number | undefined;
  let there = ownTileIds(settings.getSnapshot()).join();
  let before = quranRadio.getSnapshot();

  const close = () => {
    if (host) {
      render(null, host);
      host.remove();
      host = undefined;
      shown.set(false);
      focusHome();
    }
  };
  const showCode = () => {
    const wifi = settings.getSnapshot().saduGuestWifi;
    if (!wifi || host) {
      return;
    }
    host = document.createElement("div");
    document.body.append(host);
    render(<GuestCode {...wifi} translate={translate} onClose={close} />, host);
    host.querySelector<HTMLElement>("[data-guest-code]")?.focus({ preventScroll: true });
    shown.set(true);
  };
  const stopTelling = quranRadio.subscribe(() => {
    const now = quranRadio.getSnapshot();
    if (now === "failed" || (now === "on" && before === "waiting")) {
      toast(translate(now === "on" ? "quran.plays" : "quran.failed"));
    }
    // A short silence on the way is not worth a word each time.
    before = now === "waiting" && before === "on" ? "on" : now;
  });
  const stopLooking = settings.subscribe(() => {
    const now = ownTileIds(settings.getSnapshot()).join();
    if (now !== there) {
      there = now;
      if (!settings.getSnapshot().saduQuranRadio) {
        quranRadio.stop();
      }
      refresh();
    }
  });
  let speak: (() => void) | undefined;
  const seen = () => {
    window.clearTimeout(timer);
    if (!document.hidden) {
      speak?.();
      speak = undefined;
      return;
    }
    close();
    // Silent at once under another app; under the TV's own idle card it goes on.
    speak = speak ?? quranRadio.hush();
    timer = window.setTimeout(() => {
      if (document.hidden && !resting()) {
        quranRadio.stop();
      }
      speak?.();
      speak = undefined;
    }, RESTS_MS);
  };
  document.addEventListener("visibilitychange", seen);
  window.addEventListener(TV_DARK, quranRadio.stop);

  const handler: RemoteKeyHandler = {
    isActive: () => shown.getSnapshot(),
    subscribe: shown.subscribe,
    keydown(code, event) {
      event.preventDefault();
      if (code === keys.BACK || code === keys.ESC || code === keys.ENTER) {
        close();
      }
    },
  };
  return {
    dispose() {
      document.removeEventListener("visibilitychange", seen);
      window.removeEventListener(TV_DARK, quranRadio.stop);
      window.clearTimeout(timer);
      stopTelling();
      stopLooking();
      quranRadio.stop();
      close();
    },
    handler,
    open(id: string) {
      if (id === QURAN_TILE) {
        quranRadio.toggle();
      } else if (id === GUESTS_TILE) {
        showCode();
      }
    },
  };
};
