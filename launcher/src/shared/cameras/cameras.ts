import type { Alerts } from "../alerts";

// The owner's security cameras: pictures live from his own recorder, over his own network and nowhere else. What
// talks to the recorder is the app around the page (Android: android/.../cam, Samsung: service/cameras); the page only
// says which cameras it wants to see and where.

/** Where the cameras stand on Home. */
export const CAMERA_PLACES = ["sky", "side", "wide", "pair"] as const;
export type CameraPlace = (typeof CAMERA_PLACES)[number];

/** What a camera's notices are for: anything that moves, people and cars, one of the two, or none from this one. */
export const CAMERA_CARES = ["any", "people", "person", "car", "none"] as const;
export type CameraCares = (typeof CAMERA_CARES)[number];

/** More than this at once is too much for a modest TV. */
export const MOST_CAMERAS = 4;

export interface Camera {
  /** The recorder's own number, as in D3. */
  readonly channel: number;
  /** What the recorder calls it; often "Camera 01" for all of them. */
  readonly name: string;
  readonly online: boolean;
}

export type CameraStatus =
  /** Nothing is known of a recorder yet. */
  | "none"
  | "connecting"
  | "ready"
  /** The recorder says no to the name or the password. Never tried again by itself: it locks the user after a few. */
  | "refused"
  /** It has already locked the user for a while. */
  | "locked"
  | "unreachable"
  /** The part of SDU that talks to the recorder is still the one from before the update (Samsung). */
  | "restart";

/**
 * What the page and SDU's service on the Samsung can say to each other; one more whenever a question is added or answered
 * differently. The TV keeps the service of before an update until it has restarted once, and the old one knows less.
 */
export const CAMERAS_SPEAK = 3;

export interface CameraState {
  /** The recorder's address at home. */
  readonly address?: string;
  readonly cameras: readonly Camera[];
  readonly model?: string;
  /** Pictures come, but the service is the one from before the update: what is new works once the TV has restarted (Samsung). */
  readonly old?: boolean;
  /** While the TV waits for the phone: the address its code leads to. */
  readonly phone?: string;
  readonly status: CameraStatus;
}

export type CameraEventKind = "car" | "motion" | "person";

export interface CameraEvent {
  readonly channel: number;
  /** When it began and, once it is over, when it ended (epoch ms). */
  readonly from: number;
  readonly kind: CameraEventKind;
  readonly to?: number;
}

/** How well the recorder keeps what a camera sees: how little it leaves out, and how much a second may take (kbit). */
export interface RecorderFilm {
  readonly channel: number;
  readonly mostRate: number;
  /** What it lets one choose, the best last. */
  readonly qualities: readonly number[];
  readonly quality: number;
  readonly rate: number;
}

/** What the recorder keeps and watches for; asked for only while he looks at it. */
export interface RecorderAbout {
  /** Hikvision's own way to his phone: whether the recorder is open to it, and whether it got through. */
  readonly app?: { readonly on: boolean; readonly online: boolean };
  /** In megabytes; missing when it does not let this user read it. */
  readonly disks?: readonly { readonly capacity: number; readonly free: number; readonly good: boolean }[];
  readonly films?: readonly RecorderFilm[];
  /** Whether each camera looks for movement, and whether the recorder tells of it. */
  readonly motions: readonly {
    readonly channel: number;
    readonly detects: boolean;
    readonly tells: boolean;
    /** The part of the picture it looks at; "own" was drawn in another program. */
    readonly zone?: MotionZone | "own";
  }[];
  /** When the oldest recording it still has began (epoch ms). */
  readonly oldest?: number;
}

/** What Hikvision's own app needs to take the recorder in. Asked for while he links his phone, and kept by nobody. */
export interface PhonePair {
  /** The word the app asks for, like a password; missing where the recorder keeps it to itself. */
  readonly code?: string;
  readonly model: string;
  /** The recorder is open to that app. */
  readonly on: boolean;
  /** And it got through to it. */
  readonly online: boolean;
  /** The short number on its sticker. */
  readonly serial?: string;
}

/** Where a camera looks for movement: in all of its picture, or without the far end of the street at the top. */
export type MotionZone = "street" | "whole";

/** "soon": the recorder does not play what he wants to see yet. */
export type PictureState = "live" | "lost" | "soon" | "waiting";

/** A part of what the recorder keeps, played instead of what is there now (epoch ms). */
export interface CameraClip {
  readonly from: number;
  readonly to: number;
}

export interface CameraLook {
  /** It fills the screen: where the app draws the pictures itself, it does so behind the page. */
  readonly behind?: boolean;
  readonly channel: number;
  readonly clip?: CameraClip;
  onState(state: PictureState): void;
  /** The sharp stream for a picture that fills the screen, the small one for a card. */
  readonly sharp: boolean;
}

export interface CameraChoice {
  readonly alerts: Alerts;
  /** By channel; anything that moves when it is not there. */
  readonly cares: Readonly<Record<string, CameraCares>>;
  /** Apps he wants no notice over, by their id. */
  readonly except: readonly string[];
  readonly hidden: Readonly<Record<string, boolean>>;
  /** What he calls them, by channel. */
  readonly names: Readonly<Record<string, string>>;
  /** The cameras are in use at all. */
  readonly on: boolean;
}

/** What the camera itself can be told, as far as it and the user allow; what is missing it does not have. */
export interface CameraTune {
  /** Percent. */
  readonly brightness?: number;
  readonly contrast?: number;
  /** Colour by day, the infrared light by night, or by itself. */
  readonly light?: "auto" | "day" | "night";
  readonly saturation?: number;
  readonly sharpness?: number;
  /** Turned upside down, for a camera that hangs from the ceiling. */
  readonly turned?: boolean;
}

/** The part of the picture that is shown: its middle (0 to 1 each way) and how many times larger. */
export interface CameraZoom {
  readonly times: number;
  readonly x: number;
  readonly y: number;
}

export interface TvCameras {
  /** What the recorder keeps and watches for; undefined when no answer came. */
  about(): Promise<RecorderAbout | undefined>;
  /** Back from a camera that a notice opened over another app. */
  back?(): void;
  /** The part he looks at as one clearer still, made of several real ones: the address of an image, or undefined. */
  clear(channel: number, zoom: CameraZoom): Promise<string | undefined>;
  /** What the recorder itself kept because something moved, the newest first (epoch ms). */
  clips(from: number, to: number): Promise<readonly CameraEvent[]>;
  /** What it should do while the page is not there. */
  configure(choice: CameraChoice): void;
  /** What was seen, the newest first. */
  events(): readonly CameraEvent[];
  /** Has the recorder keep a camera's picture better or worse; false when it is not so afterwards. */
  film(channel: number, quality: number, rate: number): Promise<boolean>;
  /** He typed it himself, here or on his phone; kept by the TV, never by the page. */
  link(recorder: { readonly address: string; readonly password: string; readonly user: string }): void;
  /** He looks at the live picture again: a clearer one that is still being made is no longer wanted. */
  live?(): void;
  /** The recorder's own still of what it saw at this moment (epoch ms): the address of an image, or undefined. */
  moment(channel: number, from: number): Promise<string | undefined>;
  /** Shows a camera inside this box of the page until the returned call. */
  mount(box: HTMLElement, look: CameraLook): () => void;
  /** The pictures are not in the page but behind it, so that nothing of the page may lie there. */
  readonly outside: boolean;
  /** What his phone has to be told to find the recorder from outside; undefined when it does not say. */
  pair(): Promise<PhonePair | undefined>;
  /** Opens the recorder to Hikvision's app, with a word of its own where it had none; false when it is not let. */
  pairOn(): Promise<boolean>;
  /** Opens or closes the way for his phone. */
  phone(on: boolean): void;
  read(): CameraState;
  /** Starts the TV anew, where the state asks for it. */
  restart?(): void;
  /** Shows a notice as if a camera had just seen somebody. */
  sample?(): void;
  subscribe(changed: () => void): () => void;
  /** Changes one thing in the camera; false when it or the user's rights do not allow it. */
  tune(channel: number, change: CameraTune): Promise<boolean>;
  /** What can be changed in it now; undefined when the recorder does not say. */
  tunes(channel: number): Promise<CameraTune | undefined>;
  unlink(): void;
  /** The camera a notice was answered for, once. */
  wanted?(): number;
  /** Has the recorder look for movement at a camera and tell of it; false when it does not let this user. */
  watch(channel: number): Promise<boolean>;
  /** Has a camera watch another part of its picture; false when it is not so afterwards. */
  zone(channel: number, zone: MotionZone): Promise<boolean>;
}

/** D3 until he gives it a name. */
export const cameraName = (camera: Pick<Camera, "channel">, names: Readonly<Record<string, string>>) =>
  names[String(camera.channel)]?.trim() || "D" + camera.channel;

/** In the order he gave them, from the right as he reads; what he has not placed follows as the recorder counts. */
export const orderedCameras = (cameras: readonly Camera[], order: readonly number[]): readonly Camera[] => {
  const place = ({ channel }: Camera) => (order.indexOf(channel) >= 0 ? order.indexOf(channel) : order.length);
  return cameras.slice().sort((one, other) => place(one) - place(other) || one.channel - other.channel);
};

/** The cameras to show: those that are there, without the ones he hid. */
export const shownCameras = (
  cameras: readonly Camera[],
  hidden: Readonly<Record<string, boolean>>,
  order: readonly number[] = [],
) =>
  orderedCameras(
    cameras.filter((camera) => camera.online && !hidden[String(camera.channel)]),
    order,
  ).slice(0, MOST_CAMERAS);
