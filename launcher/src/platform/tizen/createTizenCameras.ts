import {
  type CameraEvent,
  CAMERAS_SPEAK,
  type CameraState,
  type CameraTune,
  type PhonePair,
  type RecorderAbout,
  type TvCameras,
} from "../../shared/cameras/cameras";
import { clearPicture } from "../../shared/cameras/clearPicture";

import { grabCamera } from "./grabCamera";
import { playCamera } from "./playCamera";
import type { ReadonlyTizenFilesystem } from "./readonlyFilesystem";
import { requestSaduSystem } from "./saduSystem";
import { createServiceLine } from "./serviceLine";

const AGAIN_MS = 3000;
const OLD_MS = 60_000;
const CAME_UP_MS = 8000;
const CLIP_END_MS = 3_600_000;

/** The parts of the TV's own API this needs. */
export interface CameraTizen {
  readonly application?: { getCurrentApplication?(): { hide?(): void } };
  readonly filesystem?: ReadonlyTizenFilesystem;
}

interface Said extends CameraState {
  readonly events?: readonly CameraEvent[];
  /** When the remote's Home key was pressed over SDU itself. */
  readonly home?: number;
  /** A notice was answered: the camera to open, and which notice it was. */
  readonly open?: { readonly channel: number; readonly id: number };
  readonly revision?: number;
  /** What the service can be asked (CAMERAS_SPEAK); the one of before 2.0.0 does not say. */
  readonly speaks?: number;
}

const NOTHING: Said = { status: "none", cameras: [] };

/**
 * The owner's recorder on a Samsung: SDU's own service talks to it, and the browser's decoder shows it. Undefined where
 * the TV's browser cannot take pictures one by one.
 */
export const createTizenCameras = ({
  files,
  key,
  hide,
}: {
  files: ReadonlyTizenFilesystem | undefined;
  /** Goes behind the app that was there before. */
  hide?(): void;
  /** For the preview on a PC. */
  key?: string;
}): TvCameras | undefined => {
  if (typeof MediaSource !== "function" || typeof ReadableStream !== "function") {
    return undefined;
  }
  const { address, forget, isOpen, open, send } = createServiceLine({ files, key });
  let said = NOTHING;
  let choice = "";
  let opened = 0;
  let homeAsked = 0;
  let fromNotice = false;
  let listening = false;
  let cameUp = 0;
  /** The clearer picture that is being made now. */
  let clearing: AbortController | undefined;
  const heard = new Set<() => void>();

  const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));
  /** Asks what is new as long as somebody wants to know and Home is on the screen. */
  const listen = async () => {
    if (listening) {
      return;
    }
    listening = true;
    let first = true;
    while (heard.size && !document.hidden) {
      await open();
      try {
        const reply = await fetch(address("state", first ? {} : { since: said.revision ?? 0 }));
        if (reply.status === 403) {
          forget();
          throw new Error("Another key");
        }
        const next = (await reply.json()) as Said;
        if (next.revision === undefined) {
          // The TV runs a service's program for as long as it is on: after an update it is still the old one, and it
          // answers everything with something else.
          said = { status: "restart", cameras: [] };
          heard.forEach((changed) => changed());
          await wait(OLD_MS);
          continue;
        }
        if (first && choice) {
          await send("choice", JSON.parse(choice) as object);
        }
        first = false;
        said = { ...next, old: (next.speaks ?? 1) < CAMERAS_SPEAK };
        heard.forEach((changed) => changed());
        if (next.home && next.home > homeAsked) {
          homeAsked = next.home;
          // The same event as on Android: whatever lies over Home closes.
          window.dispatchEvent(new Event("sdu-home"));
        }
        if (next.open && next.open.id > opened) {
          // Home came up for this camera alone: Back leads to the film again.
          fromNotice = Date.now() - cameUp < CAME_UP_MS;
          window.dispatchEvent(new CustomEvent("sdu-camera-open"));
        }
      } catch {
        first = true;
        await wait(AGAIN_MS);
      }
    }
    listening = false;
  };
  document.addEventListener("visibilitychange", () => {
    cameUp = Date.now();
    void listen();
  });

  return {
    about: () =>
      send("about", {}).then((answer) =>
        Array.isArray((answer as RecorderAbout | undefined)?.motions) ? (answer as RecorderAbout) : undefined,
      ),
    clear(channel, zoom) {
      clearing?.abort();
      // eslint-disable-next-line compat/compat -- as old as reading an answer piece by piece, which is asked for above
      const now = new AbortController();
      clearing = now;
      return clearPicture(grabCamera(address("live", { channel, sharp: 1 }), now.signal), zoom).then(
        (picture) => (now.signal.aborted ? undefined : picture),
        (error: unknown) => {
          console.warn("Clearer picture", error);
          return undefined;
        },
      );
    },
    clips: (from, to) =>
      send("clips", { from, to }).then((answer) => (answer as { clips?: CameraEvent[] } | undefined)?.clips ?? []),
    outside: false,
    back() {
      if (fromNotice) {
        fromNotice = false;
        hide?.();
      }
    },
    configure(next) {
      choice = JSON.stringify(next);
      void send("choice", next);
    },
    events: () => said.events ?? [],
    film: (channel, quality, rate) =>
      send("film", { channel, quality, rate }).then(
        (answer) => (answer as { taken?: unknown } | undefined)?.taken === true,
      ),
    link: (recorder) => void send("link", recorder),
    mount: (box, look) =>
      playCamera(box, look, (name, sharp) =>
        isOpen()
          ? address(name, {
              channel: look.channel,
              sharp: sharp ? 1 : 0,
              // The service of before 2.0.2 runs until the TV restarts and tells the recorder this end: one inside the file
              // that would play leaves a Hikvision silent, one that is still to come does not.
              ...(look.clip ? { from: look.clip.from, to: Date.now() + CLIP_END_MS } : {}),
            })
          : undefined,
      ),
    live: () => clearing?.abort(),
    pair: () => send("pair", {}).then((answer) => (answer as { pair?: PhonePair } | undefined)?.pair),
    pairOn: () => send("pairOn", {}).then((answer) => (answer as { taken?: unknown } | undefined)?.taken === true),
    phone: (on) => void send("phone", { on }),
    read: () => said,
    sample: () => void send("sample", {}),
    restart: () =>
      void requestSaduSystem("/exec", { cmd: "sync; (sleep 1; reboot) >/dev/null 2>&1 &" }).catch((error: unknown) =>
        console.warn("Restart", error),
      ),
    subscribe(changed) {
      heard.add(changed);
      void listen();
      return () => heard.delete(changed);
    },
    tune: (channel, change) =>
      send("tune", { channel, change }).then((answer) => (answer as { taken?: unknown } | undefined)?.taken === true),
    tunes: (channel) =>
      send("tunes", { channel }).then((answer) =>
        answer && Object.keys(answer).length ? (answer as CameraTune) : undefined,
      ),
    unlink: () => void send("unlink", {}),
    moment: (channel, from) => Promise.resolve(address("still", { channel, from })),
    zone: (channel, zone) =>
      send("zone", { channel, zone }).then((answer) => (answer as { taken?: unknown } | undefined)?.taken === true),
    watch: (channel) =>
      send("watch", { channel }).then((answer) => (answer as { taken?: unknown } | undefined)?.taken === true),
    wanted() {
      if (said.open && said.open.id > opened) {
        opened = said.open.id;
        return said.open.channel;
      }
      return 0;
    },
  };
};
