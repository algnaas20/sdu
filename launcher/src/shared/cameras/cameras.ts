// The owner's security cameras: pictures live from his own recorder, over his own network and nowhere else. What
// talks to the recorder is the app around the page (Android: android/.../cam, Samsung: service/cameras); the page only
// says which cameras it wants to see and where.

/** Where the cameras stand on Home. */
export const CAMERA_PLACES = ["sky", "side", "wide", "pair"] as const;
export type CameraPlace = (typeof CAMERA_PLACES)[number];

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
  | "unreachable";

export interface CameraState {
  /** The recorder's address at home. */
  readonly address?: string;
  readonly cameras: readonly Camera[];
  readonly model?: string;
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

export type PictureState = "live" | "lost" | "waiting";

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
  /** A notice over any app when a person or a car is seen. */
  readonly alerts: boolean;
  readonly hidden: Readonly<Record<string, boolean>>;
  /** What he calls them, by channel. */
  readonly names: Readonly<Record<string, string>>;
  /** The cameras are in use at all. */
  readonly on: boolean;
}

export interface TvCameras {
  /** Back from a camera that a notice opened over another app. */
  back?(): void;
  /** What it should do while the page is not there. */
  configure(choice: CameraChoice): void;
  /** What was seen, the newest first. */
  events(): readonly CameraEvent[];
  /** He typed it himself, here or on his phone; kept by the TV, never by the page. */
  link(recorder: { readonly address: string; readonly password: string; readonly user: string }): void;
  /** Shows a camera inside this box of the page until the returned call. */
  mount(box: HTMLElement, look: CameraLook): () => void;
  /** The pictures are not in the page but behind it, so that nothing of the page may lie there. */
  readonly outside: boolean;
  /** Opens or closes the way for his phone. */
  phone(on: boolean): void;
  read(): CameraState;
  subscribe(changed: () => void): () => void;
  unlink(): void;
  /** The camera a notice was answered for, once. */
  wanted?(): number;
}

/** D3 until he gives it a name. */
export const cameraName = (camera: Pick<Camera, "channel">, names: Readonly<Record<string, string>>) =>
  names[String(camera.channel)]?.trim() || "D" + camera.channel;

/** The cameras to show: those that are there, without the ones he hid. */
export const shownCameras = (cameras: readonly Camera[], hidden: Readonly<Record<string, boolean>>) =>
  cameras.filter((camera) => camera.online && !hidden[String(camera.channel)]).slice(0, MOST_CAMERAS);
