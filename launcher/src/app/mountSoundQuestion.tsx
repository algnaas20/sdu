import { render } from "preact";

import type { LauncherConfig, RemoteKeyHandler } from "../contracts/launcher";
import type { SettingsService } from "../contracts/preferences";
import type { Translate } from "../shared/i18n/createTranslations";
import { onAskLighten } from "../shared/lighten/lighten";
import { greeting } from "../shared/mark/greeting";
import { createStore } from "../shared/state/createStore";

import { firstQuestions, type Ready, readyQuestion } from "./Question/firstQuestions";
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
  /** Undefined where SDU cannot set the TV up. */
  readonly ready?: () => Ready | undefined;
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
  const { focusHome, fresh = false, keys, play, ready, settings, toast, translate } = options;
  const window = document.defaultView as Window;
  const open = createStore(false);
  let host: HTMLElement | undefined;
  let timer: number | undefined;
  let at = 0;
  let asked: ReturnType<typeof firstQuestions> = [];
  let step = 0;
  /** By question: where he goes for what was not on its list. */
  const elsewhere: ((() => void) | undefined)[] = [];
  const acts: ((() => void) | undefined)[] = [];
  /** Where the remote stood when he was asked from the gear. */
  let back: HTMLElement | undefined;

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
    if (back?.isConnected) {
      back.focus({ preventScroll: true });
    } else {
      focusHome();
    }
    back = undefined;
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
    const { act, change, then } = asked[step].answers[index];
    if (Object.keys(change).length) {
      settings.update(change);
    }
    elsewhere[step] = then;
    acts[step] = act;
    if (step < asked.length - 1) {
      step++;
      ask();
      return;
    }
    close();
    const [first, ...rest] = elsewhere.filter((go) => go !== undefined);
    first?.();
    acts.forEach((does) => does?.());
    if (asked[step].id === "sound" || rest.length) {
      // The city is on the screen then; the team is one step further, and he is told where.
      toast(translate(rest.length ? "first.thenTeam" : "sadu.soundAskLater"));
    }
  };
  const show = () => {
    host = document.createElement("div");
    document.body.append(host);
    step = 0;
    elsewhere.length = 0;
    acts.length = 0;
    open.set(true);
    document.addEventListener("focusin", keep);
    ask();
  };
  const look = () => {
    const quiet =
      !document.hidden &&
      !greeting.getSnapshot() &&
      document.querySelector("[data-home-content]") &&
      !document.querySelector(BUSY);
    if (!quiet) {
      // Before Home there are not even words to ask with: a slow TV, or the day of a new one (Day/introduceDay.tsx).
      timer = window.setTimeout(look, LOOK_MS);
      return;
    }
    asked = firstQuestions(settings.getSnapshot(), {
      fresh,
      language: document.documentElement.lang,
      ready: ready?.(),
      translate,
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
    if (asked.length) {
      show();
    }
  };
  timer = window.setTimeout(look, FIRST_LOOK_MS);
  const stopAsking = onAskLighten(() => {
    const tv = ready?.();
    if (tv && !host) {
      window.clearTimeout(timer);
      back = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
      asked = [readyQuestion(translate, tv, settings.getSnapshot().saduParts)];
      show();
    }
  });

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
  return {
    dispose() {
      stopAsking();
      close();
    },
    handler,
  };
};
