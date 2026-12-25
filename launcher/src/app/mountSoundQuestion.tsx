import { render } from "preact";

import type { LauncherConfig, RemoteKeyHandler } from "../contracts/launcher";
import type { SettingsService } from "../contracts/preferences";
import type { Translate } from "../shared/i18n/createTranslations";
import { SOUND_CHOICES, type SoundChoice } from "../shared/navigationSound/tones";
import { createStore } from "../shared/state/createStore";

import { SoundQuestion } from "./SoundQuestion/SoundQuestion";

/** Home first: it settles, and he sees where he is. */
const FIRST_LOOK_MS = 3000;
const LOOK_MS = 1000;
/** The first sound is heard without a key, once the question stands there. */
const FIRST_SOUND_MS = 450;
/** Whatever else may have the screen or the remote. */
const BUSY = '[data-sadu-idle], #fireplace, body.tv, body.editing, [role="dialog"]';

interface Options {
  /** The remote goes back to where it stood. */
  readonly focusHome: () => void;
  readonly keys: Pick<LauncherConfig["KEY"], "BACK" | "DOWN" | "ENTER" | "ESC" | "UP">;
  readonly play: () => void;
  readonly settings: Pick<SettingsService, "getSnapshot" | "update">;
  readonly toast: (message: string) => void;
  readonly translate: Translate;
}

/**
 * The first start of a launcher that has sounds, new on the TV or after an update: he is asked once which one he wants, or
 * none. Until then the remote is silent. Back leaves it open and he is asked again at the next start.
 */
export const mountSoundQuestion = (document: Document, options: Options) => {
  const { focusHome, keys, play, settings, toast, translate } = options;
  const window = document.defaultView as Window;
  const open = createStore(false);
  let host: HTMLElement | undefined;
  let timer: number | undefined;
  let at = 0;

  const buttons = () => Array.from(host?.querySelectorAll<HTMLElement>("button") ?? []);
  const stand = () => buttons()[at]?.focus({ preventScroll: true });
  // Home fills itself while the question is up and would take the remote back.
  const keep = (event: FocusEvent) => {
    if (host && !host.contains(event.target as Node)) {
      stand();
    }
  };
  const close = () => {
    window.clearTimeout(timer);
    if (!host) {
      return;
    }
    document.removeEventListener("focusin", keep);
    render(null, host);
    host.remove();
    host = undefined;
    open.set(false);
    focusHome();
  };
  const choose = (saduSound: SoundChoice) => {
    settings.update({ saduSound });
    close();
    toast(translate("sadu.soundAskLater"));
  };
  const show = () => {
    host = document.createElement("div");
    document.body.append(host);
    at = 0;
    render(<SoundQuestion choices={SOUND_CHOICES} onChoose={choose} translate={translate} />, host);
    open.set(true);
    document.addEventListener("focusin", keep);
    stand();
    timer = window.setTimeout(play, FIRST_SOUND_MS);
  };
  const look = () => {
    if (settings.getSnapshot().saduSound !== null) {
      return;
    }
    const ready = !document.hidden && document.querySelector("[data-home-content]") && !document.querySelector(BUSY);
    if (ready) {
      show();
    } else {
      timer = window.setTimeout(look, LOOK_MS);
    }
  };
  timer = window.setTimeout(look, FIRST_LOOK_MS);

  const handler: RemoteKeyHandler = {
    isActive: () => open.getSnapshot(),
    subscribe: open.subscribe,
    keydown(code, event) {
      event.preventDefault();
      if (code === keys.UP || code === keys.DOWN) {
        const next = Math.max(0, Math.min(SOUND_CHOICES.length - 1, at + (code === keys.DOWN ? 1 : -1)));
        if (next === at) {
          // Nowhere to go: the one he stands on is heard again.
          play();
          return;
        }
        at = next;
        stand();
      } else if (code === keys.ENTER) {
        choose(SOUND_CHOICES[at]);
      } else if (code === keys.BACK || code === keys.ESC) {
        close();
      }
    },
  };
  return { dispose: close, handler };
};
