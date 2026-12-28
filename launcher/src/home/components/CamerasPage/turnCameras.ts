import type { CameraEvent, CameraZoom } from "../../../shared/cameras/cameras";

export const BUTTONS = ["zoom", "clear", "all", "log", "tune", "settings"] as const;
export type Button = (typeof BUTTONS)[number];

export interface CamerasView {
  /** All of them beside each other. */
  readonly all: boolean;
  /** The one that is shown, or stood on among all; counted from the right, where Arabic begins. */
  readonly at: number;
  /** The button the remote stands on; undefined while the bar is closed. */
  readonly bar?: Button;
  /** The part he looks at stands still, made clearer. */
  readonly clear?: boolean;
  /** The line the remote stands on in what is open at the side. */
  readonly line: number;
  /** What is played out of the log. */
  readonly play?: CameraEvent;
  /** He asked for the settings of the cameras. */
  readonly settings?: boolean;
  /** What is open at the side; its own keys are its own business. */
  readonly side?: "log" | "tune";
  readonly zoom?: CameraZoom;
}

const BACK = 10009;
const TIMES = [2, 3, 4, 6, 8] as const;
const PAN = 0.12;

/** The middle stays where the picture still fills the screen. */
const inside = ({ times, x, y }: CameraZoom): CameraZoom => {
  const edge = 0.5 / times;
  return { times, x: Math.min(1 - edge, Math.max(edge, x)), y: Math.min(1 - edge, Math.max(edge, y)) };
};

/** What there is to press now: a clearer picture is made of the part he looks at, and only of what is live. */
export const buttonsOf = ({ play, zoom }: CamerasView, count: number) =>
  BUTTONS.filter((button) => (button !== "all" || count > 1) && (button !== "clear" || (zoom && !play)));

const pressed = (view: CamerasView, button: Button): CamerasView => {
  switch (button) {
    case "zoom": {
      const times = TIMES.find((step) => step > (view.zoom?.times ?? 1));
      return {
        ...view,
        all: false,
        zoom: times && inside({ x: view.zoom?.x ?? 0.5, y: view.zoom?.y ?? 0.5, times }),
      };
    }
    case "clear":
      return { ...view, bar: undefined, clear: true };
    case "all":
      return { ...view, all: !view.all, zoom: undefined, bar: undefined };
    case "settings":
      return { ...view, settings: true };
    default:
      return { ...view, side: button, line: 0 };
  }
};

/** What a key makes of the page; undefined closes it. */
export const turnCameras = (
  view: CamerasView,
  { key, keyCode }: Pick<KeyboardEvent, "key" | "keyCode">,
  count: number,
  events: readonly CameraEvent[],
): CamerasView | undefined => {
  const back = key === "Escape" || keyCode === BACK;
  if (view.clear) {
    // Any key leads back to the live picture; an arrow goes on from there.
    const live = { ...view, clear: false };
    return back || key === "Enter" ? live : turnCameras(live, { key, keyCode }, count, events);
  }
  if (back) {
    if (view.play) {
      return { ...view, play: undefined };
    }
    if (view.side) {
      return { ...view, side: undefined };
    }
    if (view.bar) {
      return { ...view, bar: undefined };
    }
    return view.zoom ? { ...view, zoom: undefined } : undefined;
  }
  if (view.side === "log") {
    switch (key) {
      case "ArrowUp":
        return { ...view, line: Math.max(0, view.line - 1) };
      case "ArrowDown":
        return { ...view, line: Math.min(Math.max(0, events.length - 1), view.line + 1) };
      case "Enter":
        return events[view.line] ? { ...view, all: false, zoom: undefined, play: events[view.line] } : view;
      default:
        return view;
    }
  }
  if (view.bar) {
    const buttons = buttonsOf(view, count);
    const at = buttons.indexOf(view.bar);
    switch (key) {
      case "ArrowLeft":
        return { ...view, bar: buttons[Math.min(buttons.length - 1, at + 1)] };
      case "ArrowRight":
        return { ...view, bar: buttons[Math.max(0, at - 1)] };
      case "Enter":
        return pressed(view, view.bar);
      default:
        return { ...view, bar: undefined };
    }
  }
  if (view.zoom) {
    const step = PAN / Math.sqrt(view.zoom.times);
    const { times, x, y } = view.zoom;
    switch (key) {
      case "ArrowLeft":
        return { ...view, zoom: inside({ times, x: x - step, y }) };
      case "ArrowRight":
        return { ...view, zoom: inside({ times, x: x + step, y }) };
      case "ArrowUp":
        return { ...view, zoom: inside({ times, x, y: y - step }) };
      case "ArrowDown":
        return { ...view, zoom: inside({ times, x, y: y + step }) };
      default:
        return { ...view, bar: "zoom" };
    }
  }
  switch (key) {
    case "ArrowLeft":
      return { ...view, at: (view.at + 1) % count };
    case "ArrowRight":
      return { ...view, at: (view.at + count - 1) % count };
    case "Enter":
      return view.all ? { ...view, all: false } : { ...view, bar: "zoom" };
    default:
      return { ...view, bar: "zoom" };
  }
};
