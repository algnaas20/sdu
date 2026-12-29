import { useLayoutEffect, useRef } from "preact/hooks";

import type { InputsSnapshot } from "../contracts/inputs";
import { useStoreSelector } from "../shared/hooks/useStore";
import type { Store } from "../shared/state/createStore";

export interface InputPlaybackViewProps {
  document: Document;
  inputs: Store<InputsSnapshot>;
}

// The TV window is an external video surface. Preact owns its shell visibility;
// source selection and device callbacks remain in the service and adapter.
export const InputPlaybackView = ({ inputs, document }: InputPlaybackViewProps) => {
  const playback = useStoreSelector(inputs, (snapshot) => snapshot.playback);
  const background = useRef<string | null>(null);
  useLayoutEffect(() => {
    const body = document.body;
    const html = document.documentElement;
    body.classList.toggle("tv", playback === "playing");
    if (playback === "playing") {
      body.setAttribute("data-input-playing", "");
      if (background.current === null) {
        background.current = html.style.background;
      }
      html.style.background = "transparent";
    } else {
      body.removeAttribute("data-input-playing");
      if (background.current !== null) {
        html.style.background = background.current;
        background.current = null;
      }
    }
  }, [playback, document]);
  useLayoutEffect(
    () => () => {
      const html = document.documentElement;
      document.body.classList.remove("tv");
      document.body.removeAttribute("data-input-playing");
      if (background.current !== null) {
        html.style.background = background.current;
      }
    },
    [document],
  );
  return null;
};
