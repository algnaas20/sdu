import type { CameraEvent, CameraState, CameraTune, TvCameras } from "../../shared/cameras/cameras";

import { playCamera } from "./playCamera";
import type { ReadonlyTizenFilesystem } from "./readonlyFilesystem";

const SERVICE = "http://127.0.0.1:47790/cameras/";
/** Written by the service in the folder only this app can read (service/cameras/index.ts). */
const KEY_FILE = "wgt-private/sdu-cameras-key.txt";
const AGAIN_MS = 3000;
const CAME_UP_MS = 8000;

/** The parts of the TV's own API this needs. */
export interface CameraTizen {
  readonly application?: { getCurrentApplication?(): { hide?(): void } };
  readonly filesystem?: ReadonlyTizenFilesystem;
}

interface Said extends CameraState {
  readonly events?: readonly CameraEvent[];
  /** A notice was answered: the camera to open, and which notice it was. */
  readonly open?: { readonly channel: number; readonly id: number };
  readonly revision?: number;
}

const NOTHING: Said = { status: "none", cameras: [] };

const readFile = (files: ReadonlyTizenFilesystem | undefined) =>
  new Promise<string>((resolve) => {
    if (!files) {
      resolve("");
      return;
    }
    try {
      files.resolve(
        KEY_FILE,
        (file) =>
          file.readAsText(
            (text) => resolve(text.trim()),
            () => resolve(""),
            "UTF-8",
          ),
        () => resolve(""),
        "r",
      );
    } catch {
      resolve("");
    }
  });

/**
 * The owner's recorder on a Samsung: SDU's own service talks to it, and the browser's decoder shows it. Undefined where
 * the TV's browser cannot take pictures one by one.
 */
export const createTizenCameras = ({
  files,
  key: known,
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
  let key = known ?? "";
  let said = NOTHING;
  let choice = "";
  let opened = 0;
  let fromNotice = false;
  let listening = false;
  let cameUp = 0;
  const heard = new Set<() => void>();

  const address = (name: string, query: Record<string, number | string> = {}) =>
    SERVICE + name + "?" + new URLSearchParams({ ...query, key }).toString();
  const send = async (name: string, body: object): Promise<unknown> => {
    key = key || (await readFile(files));
    try {
      const reply = await fetch(address(name), { method: "POST", body: JSON.stringify(body) });
      if (reply.status === 403) {
        // The service started anew, and with it the key.
        key = known ?? "";
        return undefined;
      }
      return reply.ok ? ((await reply.json()) as unknown) : undefined;
    } catch {
      return undefined;
    }
  };
  const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));
  /** Asks what is new as long as somebody wants to know and Home is on the screen. */
  const listen = async () => {
    if (listening) {
      return;
    }
    listening = true;
    let first = true;
    while (heard.size && !document.hidden) {
      key = key || (await readFile(files));
      try {
        const reply = await fetch(address("state", first ? {} : { since: said.revision ?? 0 }));
        if (reply.status === 403) {
          key = known ?? "";
          throw new Error("Another key");
        }
        const next = (await reply.json()) as Said;
        if (first && choice) {
          await send("choice", JSON.parse(choice) as object);
        }
        first = false;
        said = next;
        heard.forEach((changed) => changed());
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
    link: (recorder) => void send("link", recorder),
    mount: (box, look) =>
      playCamera(box, look, (name, sharp) =>
        key
          ? address(name, {
              channel: look.channel,
              sharp: sharp ? 1 : 0,
              ...(look.clip ? { from: look.clip.from, to: look.clip.to } : {}),
            })
          : undefined,
      ),
    phone: (on) => void send("phone", { on }),
    read: () => said,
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
    wanted() {
      if (said.open && said.open.id > opened) {
        opened = said.open.id;
        return said.open.channel;
      }
      return 0;
    },
  };
};
