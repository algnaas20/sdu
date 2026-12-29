import { render } from "preact";

import type { LauncherConfig, RemoteKeyHandler } from "../contracts/launcher";
import type { SettingsService } from "../contracts/preferences";
import type { Translate } from "../shared/i18n/createTranslations";
import { greeting } from "../shared/mark/greeting";
import { createStore } from "../shared/state/createStore";

import { firstQuestions } from "./Question/firstQuestions";
import { Question } from "./Question/Question";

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
  /** Nothing of his is kept on this TV yet: he is asked where he lives and whom he follows as well. */
  readonly fresh?: boolean;
  readonly keys: Pick<LauncherConfig["KEY"], "BACK" | "DOWN" | "ENTER" | "ESC" | "UP">;
  readonly play: () => void;
  readonly settings: Pick<SettingsService, "getSnapshot" | "update">;
  readonly toast: (message: string) => void;
  readonly translate: Translate;
}

/**
 * The first start, new on the TV or after the update that brought the sounds: he is asked once (Question/firstQuestions).
 * Until then the remote is silent. Back leads to the question before; from the first one it leaves all open, and he is asked
 * again at the next start.
 */
export const mountSoundQuestion = (document: Document, options: Options) => {
  const { focusHome, fresh = false, keys, play, settings, toast, translate } = options;
  const window = document.defaultView as Window;
  const open = createStore(false);
  let host: HTMLElement | undefined;
  let timer: number | undefined;
  let at = 0;
  let asked: ReturnType<typeof firstQuestions> = [];
  let step = 0;
  /** By question: where he goes for what was not on its list. */
  const elsewhere: ((() => void) | undefined)[] = [];

  const buttons = () => Array.from(host?.querySelectorAll<HTMLElement>("button") ?? []);
  const stand = () => buttons()[at]?.focus({ preventScroll: true });
  // Home fills itself while the question is up and would take the remote back.
  const keep = (event: FocusEvent) => {
    if (host && !host.contains(event.target as Node)) {
      stand();
      return;
    }
    // A pointer walks here without a key (LG): OK takes what the mark stands on.
    at = Math.max(0, buttons().indexOf(event.target as HTMLElement));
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
  const ask = () => {
    if (!host) {
      return;
    }
    const { about, answers, foot, id, title } = asked[step];
    at = 0;
    render(
      <Question key={id} question={id} title={title} about={about} answers={answers} foot={foot} onChoose={choose} />,
      host,
    );
    stand();
    window.clearTimeout(timer);
    if (id === "sound") {
      timer = window.setTimeout(play, FIRST_SOUND_MS);
    }
  };
  const choose = (index: number) => {
    const { change, then } = asked[step].answers[index];
    if (Object.keys(change).length) {
      settings.update(change);
    }
    elsewhere[step] = then;
    if (step < asked.length - 1) {
      step++;
      ask();
      return;
    }
    close();
    const [first, ...rest] = elsewhere.filter((go) => go !== undefined);
    first?.();
    // The city is on the screen then; the team is one step further, and he is told where.
    toast(translate(rest.length ? "first.thenTeam" : "sadu.soundAskLater"));
  };
  const show = () => {
    host = document.createElement("div");
    document.body.append(host);
    step = 0;
    open.set(true);
    document.addEventListener("focusin", keep);
    ask();
  };
  const look = () => {
    asked = firstQuestions(settings.getSnapshot(), {
      fresh,
      language: document.documentElement.lang,
      translate,
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
    if (!asked.length) {
      return;
    }
    const ready =
      !document.hidden &&
      !greeting.getSnapshot() &&
      document.querySelector("[data-home-content]") &&
      !document.querySelector(BUSY);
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
      const { answers, id } = asked[step];
      if (code === keys.UP || code === keys.DOWN) {
        const next = Math.max(0, Math.min(answers.length - 1, at + (code === keys.DOWN ? 1 : -1)));
        if (next === at) {
          if (id === "sound") {
            // Nowhere to go: the one he stands on is heard again.
            play();
          }
          return;
        }
        at = next;
        stand();
      } else if (code === keys.ENTER) {
        choose(at);
      } else if (code === keys.BACK || code === keys.ESC) {
        if (step > 0) {
          step--;
          ask();
        } else {
          close();
        }
      }
    },
  };
  return { dispose: close, handler };
};
