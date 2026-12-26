import type { Camera, CameraEvent, CameraLook, CameraState, PictureState, TvCameras } from "../../shared/cameras/cameras";

/** The part of `window.SduAndroid` that reaches the owner's recorder (android/.../CamPage.java). */
export interface AndroidCameraBridge {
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
  /** JSON `[{ id, channel, sharp, behind, from?, to?, x, y, w, h }]` in pixels of a page 1920 wide: these, no others. */
  cameraShow(views: string): void;
  cameraUnlink(): void;
  /** The camera a notice was answered for, once; 0 when there is none. */
  cameraWanted(): number;
}

const PAGE_WIDTH = 1920;
/** A box still on its way (Home comes back from the list of apps) is shown once it stands. */
const LOOK_MS = 120;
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
  window.addEventListener("sdu-camera-picture", (event) => {
    const { id, state } = (event as CustomEvent<{ id: string; state: string }>).detail;
    const known: Partial<Record<string, PictureState>> = { live: "live", lost: "lost", refused: "lost", waiting: "waiting" };
    views.get(id)?.look.onState(known[state] ?? "waiting");
  });
  return {
    outside: true,
    back: () => bridge.cameraBack(),
    configure: (choice) => bridge.cameraChoice(JSON.stringify(choice)),
    events() {
      const rows = parse(bridge.cameraEvents());
      return Array.isArray(rows) ? (rows as CameraEvent[]) : [];
    },
    link: (recorder) => bridge.cameraLink(JSON.stringify(recorder)),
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
    phone: (on) => bridge.cameraPhone(on),
    read: () => readAndroidCameras(bridge),
    subscribe(changed) {
      window.addEventListener("sdu-cameras", changed);
      return () => window.removeEventListener("sdu-cameras", changed);
    },
    unlink: () => bridge.cameraUnlink(),
    wanted: () => bridge.cameraWanted(),
  };
};
