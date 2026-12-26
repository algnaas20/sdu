import type { CameraEvent } from "../../../shared/cameras/cameras";

export interface CamerasView {
  /** All of them beside each other. */
  readonly all: boolean;
  /** The one that is shown, or stood on among all; counted from the right, where Arabic begins. */
  readonly at: number;
  /** The line of the log the remote stands on; undefined while the log is closed. */
  readonly log?: number;
  /** What is played out of the log. */
  readonly play?: CameraEvent;
}

const BACK = 10009;

/** What a key makes of the page; undefined closes it. */
export const turnCameras = (
  view: CamerasView,
  { key, keyCode }: Pick<KeyboardEvent, "key" | "keyCode">,
  count: number,
  events: readonly CameraEvent[],
): CamerasView | undefined => {
  if (key === "Escape" || keyCode === BACK) {
    if (view.play) {
      return { ...view, play: undefined };
    }
    if (view.log !== undefined) {
      return { ...view, log: undefined };
    }
    return undefined;
  }
  if (view.log !== undefined) {
    switch (key) {
      case "ArrowUp":
        return { ...view, log: Math.max(0, view.log - 1) };
      case "ArrowDown":
        return { ...view, log: Math.min(Math.max(0, events.length - 1), view.log + 1) };
      case "Enter":
        return events[view.log] ? { ...view, all: false, play: events[view.log] } : view;
      default:
        return view;
    }
  }
  switch (key) {
    case "ArrowLeft":
      return { ...view, at: (view.at + 1) % count };
    case "ArrowRight":
      return { ...view, at: (view.at + count - 1) % count };
    case "ArrowDown":
      return { ...view, log: 0 };
    case "Enter":
      return count > 1 ? { ...view, all: !view.all } : view;
    default:
      return view;
  }
};
