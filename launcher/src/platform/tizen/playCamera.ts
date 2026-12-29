import type { CameraLook } from "../../shared/cameras/cameras";

import { type CameraScreen, createCutter } from "./cameraFeed";
import { drawCamera } from "./drawCamera";
import { filmCamera } from "./filmCamera";

const AGAIN_MS = [500, 1000, 2000, 4000, 8000, 15_000];
const LONG_MS = 20_000;
const SILENT_MS = 12_000;
const STILL_MS = 2500;
/** The service's answer while the recorder does not play a moment yet, and when it is asked again. */
const TOO_EARLY = 425;
const SOON_MS = 20_000;
/** What happened so lately is still being filmed by SDU itself (service/cameras/keeper.ts). */
const FILMING_MS = 45_000;

/** Best first; a TV that cannot do one gets the next. */
const WAYS = ["film", "drawn", "drawnByTv", "stills"] as const;

/** For a TV whose browser cannot decode on the page (before Tizen 7): the recorder's own still, again and again. */
const playStills = (box: HTMLElement, look: CameraLook, address: () => string | undefined) => {
  const image = document.createElement("img");
  let timer = 0;
  const ask = () => {
    const from = address();
    if (from) {
      image.src = from + "&at=" + Date.now();
    } else {
      timer = window.setTimeout(ask, STILL_MS);
    }
  };
  const later = (state: "live" | "lost") => () => {
    look.onState(state);
    timer = window.setTimeout(ask, STILL_MS);
  };
  image.addEventListener("load", later("live"));
  image.addEventListener("error", later("lost"));
  box.append(image);
  ask();
  return () => {
    window.clearTimeout(timer);
    image.removeAttribute("src");
    image.remove();
  };
};

/**
 * Shows one camera inside a box of the page until it is ended: the large one through the TV's film decoder, a small one
 * drawn on the page. It comes back by itself after every break.
 */
export const playCamera = (
  box: HTMLElement,
  look: CameraLook,
  address: (name: "live" | "still", sharp: boolean) => string | undefined,
) => {
  const draws = typeof VideoDecoder === "function";
  let step = look.sharp || look.clip ? 0 : 1;
  const wayNow = () => (WAYS[step].startsWith("drawn") && !draws ? "stills" : WAYS[step]);
  let over = false;
  let live = false;
  let tries = 0;
  let timer = 0;
  let silent = 0;
  let screen: CameraScreen | undefined;
  let stop: AbortController | undefined;
  let endStills: (() => void) | undefined;

  const quiet = () => {
    window.clearTimeout(timer);
    window.clearTimeout(silent);
    stop?.abort();
  };
  const again = () => {
    if (over) {
      return;
    }
    quiet();
    if (look.clip && live) {
      // The recording is over: its last picture stays.
      return;
    }
    if (live || tries > 2) {
      look.onState("lost");
    }
    live = false;
    timer = window.setTimeout(() => void run(), AGAIN_MS[Math.min(tries++, AGAIN_MS.length - 1)]);
  };
  const failed = (reason: string) => {
    if (over) {
      return;
    }
    console.warn("Camera", look.channel, wayNow(), reason);
    if (!live || tries > 1) {
      step = Math.min(step + 1, WAYS.length - 1);
    }
    again();
  };
  const run = async () => {
    screen?.end();
    screen = undefined;
    const way = wayNow();
    if (way === "stills") {
      endStills = playStills(box, look, () => address("still", false));
      return;
    }
    const from = address("live", way === "film" && look.sharp);
    if (!from) {
      again();
      return;
    }
    const since = Date.now();
    // eslint-disable-next-line compat/compat -- as old as reading an answer piece by piece, which createTizenCameras asks for
    const own = new AbortController();
    stop = own;
    const heard = () => {
      window.clearTimeout(silent);
      silent = window.setTimeout(again, SILENT_MS);
    };
    heard();
    const now = (way === "film" ? filmCamera : drawCamera)(box, {
      failed: (reason) => own.signal.aborted || failed(reason),
      live() {
        if (!live && !over) {
          live = true;
          look.onState("live");
        }
      },
      paced: look.clip !== undefined,
      processor: way === "drawn",
    });
    screen = now;
    // The recorder goes on with what came after the part he wants.
    const lengthUs = look.clip ? (look.clip.to - look.clip.from) * 1000 : Infinity;
    let enough = false;
    const cut = createCutter((part) => {
      enough = enough || part.timeUs > lengthUs;
      if (!enough) {
        now.take(part);
      }
    });
    try {
      const reply = await fetch(from, { signal: own.signal });
      if (reply.status === TOO_EARLY) {
        window.clearTimeout(silent);
        const filming = look.clip !== undefined && Date.now() - look.clip.from < FILMING_MS;
        look.onState(filming ? "waiting" : "soon");
        timer = window.setTimeout(() => void run(), filming ? 1500 : SOON_MS);
        return;
      }
      const reader = reply.body?.getReader();
      if (!reply.ok || !reader) {
        throw new Error("Camera " + reply.status);
      }
      for (let part = await reader.read(); !part.done && !enough; part = await reader.read()) {
        heard();
        cut(part.value);
      }
      if (enough) {
        void reader.cancel();
      }
      window.clearTimeout(silent);
      await now.finish();
    } catch (error) {
      if (own.signal.aborted) {
        return;
      }
      console.warn("Camera", look.channel, error);
    }
    if (own.signal.aborted) {
      return;
    }
    tries = Date.now() - since > LONG_MS ? 0 : tries;
    again();
  };
  void run();
  return () => {
    over = true;
    quiet();
    screen?.end();
    endStills?.();
  };
};
