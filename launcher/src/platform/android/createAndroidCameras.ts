import type {
  Camera,
  CameraEvent,
  CameraLook,
  CameraState,
  CameraTune,
  PhonePair,
  PictureState,
  RecorderAbout,
  TvCameras,
} from "../../shared/cameras/cameras";

/** The part of `window.SduAndroid` that reaches the owner's recorder (android/.../CamPage.java). */
export interface AndroidCameraBridge {
  /**
   * Something the recorder has to be asked for; the answer comes as the event `sdu-camera-answer` with this number.
   * JSON `{ what: "tunes" | "tune" | "about" | "clips" | "watch" | "film" | "clear" | "pair" | "pairOn" | "zone" | "moment", channel?, change?, zone?, from?, to?, quality?,
   * rate?, x?, y?, times? }`. `{ what: "live" }` gets none: the clearer picture is no longer wanted.
   */
  cameraAsk(id: number, question: string): void;
  /** Back to the app a notice was answered over. */
  cameraBack(): void;
  /** JSON `{ on, alerts, names, hidden }`. */
  cameraChoice(choice: string): void;
  /** What was seen, the newest first: JSON `[{ channel, kind, from, to }]`. */
  cameraEvents(): string;
  /** JSON `{ address, user, password }`, typed with the remote. */
  cameraLink(typed: string): void;
  /** Opens or closes the page for his phone. */
  cameraPhone(on: boolean): void;
  /** JSON `{ status, address?, model?, cameras, phone? }`. */
  cameras(): string;
  /** Shows a notice as if a camera had just seen somebody. */
  cameraSample(): void;
  /** JSON `[{ id, channel, sharp, behind, from?, to?, x, y, w, h }]` in pixels of a page 1920 wide: these, no others. */
  cameraShow(views: string): void;
  cameraUnlink(): void;
  /** The camera a notice was answered for, once; 0 when there is none. */
  cameraWanted(): number;
}

const PAGE_WIDTH = 1920;
/** A box still on its way (Home comes back from the list of apps) is shown once it stands. */
const LOOK_MS = 120;
const ANSWER_MS = 12_000;
/** Several questions to the recorder, one after the other. */
const LONG_MS = 40_000;
const STATUSES: readonly CameraState["status"][] = ["none", "connecting", "ready", "refused", "locked", "unreachable"];

const parse = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

export const readAndroidCameras = (bridge: AndroidCameraBridge): CameraState => {
  const row = parse(bridge.cameras()) as Record<string, unknown> | undefined;
  const cameras = (Array.isArray(row?.cameras) ? row.cameras : []) as Record<string, unknown>[];
  return {
    status: STATUSES.find((status) => status === row?.status) ?? "none",
    ...(typeof row?.address === "string" ? { address: row.address } : {}),
    ...(typeof row?.model === "string" ? { model: row.model } : {}),
    ...(typeof row?.phone === "string" && row.phone ? { phone: row.phone } : {}),
    cameras: cameras
      .filter((camera) => Number(camera.channel) > 0)
      .map((camera): Camera => ({
        channel: Number(camera.channel),
        name: typeof camera.name === "string" ? camera.name : "",
        online: camera.online === true,
      })),
  };
};

const share = (value: unknown) =>
  typeof value === "number" && value >= 0 && value <= 100 ? Math.round(value) : undefined;

/** What a camera says of itself, without what it does not have. */
export const readTune = (answer: unknown): CameraTune | undefined => {
  const row = answer as Record<string, unknown> | null | undefined;
  if (!row || typeof row !== "object") {
    return undefined;
  }
  const light = (["auto", "day", "night"] as const).find((name) => name === row.light);
  const tune: CameraTune = {
    ...(["brightness", "contrast", "saturation", "sharpness"] as const).reduce<Record<string, number>>(
      (found, part) => {
        const value = share(row[part]);
        return value === undefined ? found : { ...found, [part]: value };
      },
      {},
    ),
    ...(light ? { light } : {}),
    ...(typeof row.turned === "boolean" ? { turned: row.turned } : {}),
  };
  return Object.keys(tune).length ? tune : undefined;
};

interface View {
  readonly box: HTMLElement;
  readonly look: CameraLook;
}

export const createAndroidCameras = (bridge: AndroidCameraBridge): TvCameras => {
  const views = new Map<string, View>();
  /** Where each box was at the last look, and where it was found standing. */
  const seen = new Map<string, string>();
  const standing = new Map<string, string>();
  let count = 0;
  let timer = 0;
  const tell = () => {
    const shown = [...views].filter(([id]) => standing.has(id));
    bridge.cameraShow(
      JSON.stringify(
        shown.map(([id, { look }]) => ({
          id,
          channel: look.channel,
          sharp: look.sharp,
          behind: look.behind === true,
          ...look.clip,
          ...(JSON.parse(standing.get(id) ?? "{}") as object),
        })),
      ),
    );
  };
  const look = () => {
    let changed = false;
    const unit = PAGE_WIDTH / (window.innerWidth || PAGE_WIDTH);
    views.forEach(({ box }, id) => {
      const { left, top, width, height } = box.getBoundingClientRect();
      const now = JSON.stringify({ x: left * unit, y: top * unit, w: width * unit, h: height * unit });
      // Twice at the same place: it stands.
      if (seen.get(id) === now && standing.get(id) !== now && width > 0) {
        standing.set(id, now);
        changed = true;
      }
      seen.set(id, now);
    });
    if (changed) {
      tell();
    }
  };
  let questions = 0;
  const ask = (what: string, more: object, patience = ANSWER_MS) =>
    new Promise<unknown>((resolve) => {
      const id = ++questions;
      const done = (answer: unknown) => {
        window.clearTimeout(late);
        window.removeEventListener("sdu-camera-answer", heard);
        resolve(answer);
      };
      const heard = (event: Event) => {
        const answer = (event as CustomEvent<{ id: string; state: string }>).detail;
        if (answer.id === String(id)) {
          done(parse(answer.state));
        }
      };
      const late = window.setTimeout(() => done(undefined), patience);
      window.addEventListener("sdu-camera-answer", heard);
      bridge.cameraAsk(id, JSON.stringify({ what, ...more }));
    });
  window.addEventListener("sdu-camera-picture", (event) => {
    const { id, state } = (event as CustomEvent<{ id: string; state: string }>).detail;
    const known: Partial<Record<string, PictureState>> = {
      live: "live",
      lost: "lost",
      refused: "lost",
      soon: "soon",
      waiting: "waiting",
    };
    views.get(id)?.look.onState(known[state] ?? "waiting");
  });
  return {
    about: () =>
      ask("about", {}, LONG_MS).then((answer) =>
        Array.isArray((answer as RecorderAbout | undefined)?.motions) ? (answer as RecorderAbout) : undefined,
      ),
    clear: (channel, zoom) =>
      ask("clear", { channel, ...zoom }, LONG_MS).then((answer) => (typeof answer === "string" ? answer : undefined)),
    clips: (from, to) =>
      ask("clips", { from, to }, LONG_MS).then((answer) => (Array.isArray(answer) ? (answer as CameraEvent[]) : [])),
    outside: true,
    back: () => bridge.cameraBack(),
    configure: (choice) => bridge.cameraChoice(JSON.stringify(choice)),
    sample: () => bridge.cameraSample(),
    events() {
      const rows = parse(bridge.cameraEvents());
      return Array.isArray(rows) ? (rows as CameraEvent[]) : [];
    },
    film: (channel, quality, rate) =>
      ask("film", { channel, quality, rate }).then(
        (answer) => (answer as { taken?: unknown } | undefined)?.taken === true,
      ),
    link: (recorder) => bridge.cameraLink(JSON.stringify(recorder)),
    live: () => bridge.cameraAsk(++questions, JSON.stringify({ what: "live" })),
    mount(box, wanted) {
      const id = "c" + ++count;
      views.set(id, { box, look: wanted });
      window.clearInterval(timer);
      timer = window.setInterval(look, LOOK_MS);
      look();
      return () => {
        const shown = standing.delete(id);
        views.delete(id);
        seen.delete(id);
        if (!views.size) {
          window.clearInterval(timer);
        }
        if (shown) {
          tell();
        }
      };
    },
    pair: () =>
      ask("pair", {}).then((answer) =>
        typeof (answer as PhonePair | null | undefined)?.model === "string" ? (answer as PhonePair) : undefined,
      ),
    pairOn: () => ask("pairOn", {}).then((answer) => (answer as { taken?: unknown } | undefined)?.taken === true),
    phone: (on) => bridge.cameraPhone(on),
    read: () => readAndroidCameras(bridge),
    subscribe(changed) {
      window.addEventListener("sdu-cameras", changed);
      return () => window.removeEventListener("sdu-cameras", changed);
    },
    tune: (channel, change) =>
      ask("tune", { channel, change }).then((answer) => (answer as { taken?: unknown } | undefined)?.taken === true),
    tunes: (channel) => ask("tunes", { channel }).then(readTune),
    unlink: () => bridge.cameraUnlink(),
    wanted: () => bridge.cameraWanted(),
    moment: (channel, from) =>
      ask("moment", { channel, from }).then((answer) => (typeof answer === "string" ? answer : undefined)),
    zone: (channel, zone) =>
      ask("zone", { channel, zone }, LONG_MS).then(
        (answer) => (answer as { taken?: unknown } | undefined)?.taken === true,
      ),
    watch: (channel) =>
      ask("watch", { channel }, LONG_MS).then((answer) => (answer as { taken?: unknown } | undefined)?.taken === true),
  };
};
