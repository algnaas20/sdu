import { useEffect, useRef, useState } from "preact/hooks";

import type { InputResult, ScopedInputEvent } from "../../../contracts/remoteInput";
import {
  firstKey,
  formsOf,
  type KeyboardKey,
  type KeyboardLanguage,
  type KeyboardLayer,
  keysOf,
  rubOut,
  stepFrom,
} from "../keyboardModel";

const HOLD_MS = 420;
const RUB_AGAIN_MS = 85;
const RUB_FIRST_MS = 380;
/** So many letters one after the other, then whole words. */
const RUB_WORDS = 12;

interface Options {
  readonly change: (next: string) => void;
  readonly done: () => void;
  readonly language: KeyboardLanguage;
  readonly text: () => string;
}

export interface KeyboardState {
  readonly at: KeyboardKey;
  readonly choice: number;
  readonly forms: readonly string[];
  readonly keys: readonly KeyboardKey[];
  readonly layer: KeyboardLayer;
}

const opening = (language: KeyboardLanguage): KeyboardState => {
  const layer = { language, signs: false, capital: false };
  const keys = keysOf(layer);
  return { layer, keys, at: firstKey(keys, layer), forms: [], choice: 0 };
};

/** The remote on SDU's keyboard: arrows walk, OK writes, a long OK offers the other forms of a letter. */
export const useKeyboard = (options: Options) => {
  const [state, setState] = useState(() => opening(options.language));
  // Two keys can come before the next render.
  const now = useRef(state);
  const latest = useRef(options);
  latest.current = options;
  const held = useRef(0);
  const pressed = useRef(false);
  const show = (next: Partial<KeyboardState>) => {
    now.current = { ...now.current, ...next };
    setState(now.current);
  };
  const letGo = () => window.clearTimeout(held.current);
  useEffect(() => letGo, []);

  const type = (letter: string) => latest.current.change(latest.current.text() + letter);
  const change = (layer: KeyboardLayer, stay: string) => {
    const keys = keysOf(layer);
    show({ layer, keys, at: keys.find((key) => key.says === stay) ?? firstKey(keys, layer) });
  };
  const rub = (times: number) => {
    latest.current.change(rubOut(latest.current.text(), times > RUB_WORDS));
    held.current = window.setTimeout(
      () => rub(times + 1),
      times ? RUB_AGAIN_MS * (times > RUB_WORDS ? 3 : 1) : RUB_FIRST_MS,
    );
  };
  const does = ({ says }: KeyboardKey) => {
    const { layer } = now.current;
    switch (says) {
      case "shift":
        change({ ...layer, capital: !layer.capital }, says);
        return;
      case "signs":
        change({ ...layer, signs: !layer.signs, capital: false }, says);
        return;
      case "language":
        change({ language: layer.language === "ar" ? "en" : "ar", signs: false, capital: false }, says);
        return;
      case "space":
        type(" ");
        return;
      case "done":
        latest.current.done();
        return;
      default:
        type(layer.capital ? says.toUpperCase() : says);
        if (layer.capital) {
          // One large letter, as on a phone.
          change({ ...layer, capital: false }, says);
        }
    }
  };
  const press = () => {
    const { at, forms, choice, layer } = now.current;
    if (forms.length) {
      type(forms[choice]);
      show({ forms: [] });
      return;
    }
    pressed.current = true;
    if (at.says === "del") {
      rub(0);
      return;
    }
    const others = formsOf(at.says, layer.capital);
    if (!others.length) {
      pressed.current = false;
      does(at);
      return;
    }
    held.current = window.setTimeout(() => {
      pressed.current = false;
      show({ forms: others, choice: 0 });
    }, HOLD_MS);
  };
  const release = () => {
    letGo();
    if (pressed.current && now.current.at.says !== "del") {
      // Written when the key comes up: until then it may still become a long press.
      does(now.current.at);
    }
    pressed.current = false;
  };
  const walk = (action: "down" | "left" | "right" | "up") => {
    const { at, choice, forms, keys, layer } = now.current;
    if (!forms.length) {
      show({ at: stepFrom(keys, at, action) });
    } else if (action === "up" || action === "down") {
      show({ forms: [] });
    } else {
      const on = (action === "left") === (layer.language === "ar" && !layer.signs) ? 1 : -1;
      show({ choice: (choice + on + forms.length) % forms.length });
    }
  };
  const receive = ({ action, nativeEvent, phase, repeat }: ScopedInputEvent): InputResult => {
    switch (action) {
      case "left":
      case "right":
      case "up":
      case "down":
        if (phase === "down") {
          walk(action);
        }
        return "handled";
      case "confirm":
        if (phase === "up") {
          release();
        } else if (!repeat) {
          press();
        }
        return "handled";
      case "back":
      case "cancel":
        if (phase === "down" && now.current.forms.length) {
          show({ forms: [] });
          return "handled";
        }
        return "unhandled";
      default:
        // The figures of the remote, and a real keyboard.
        if (phase === "down" && nativeEvent.key?.length === 1) {
          type(nativeEvent.key);
          return "handled";
        }
        return "unhandled";
    }
  };
  /** A pointer lies on a key, or presses it (LG). */
  const point = (key: KeyboardKey) => {
    letGo();
    show({ at: key, forms: [] });
  };
  const tap = (key: KeyboardKey) => {
    point(key);
    if (key.says === "del") {
      latest.current.change(rubOut(latest.current.text(), false));
    } else {
      does(key);
    }
  };
  return { point, receive, state, tap };
};
