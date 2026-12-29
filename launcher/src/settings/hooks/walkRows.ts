import { flushSync } from "preact/compat";

import type { LauncherConfig } from "../../contracts/launcher";
import type { CardLeave } from "../../shared/cardSettings";
import type { Direction, Navigation as Stops } from "../../shared/navigation/createNavigation";
import { enterRow } from "../components/ControlGroup/row";

const SPACE_KEY = 32;

/** What a key of the remote does among the rows of a section, in the gear and inside a card alike. */
export const walkRows = (
  stops: Stops,
  K: LauncherConfig["KEY"],
  code: number,
  event: Pick<KeyboardEvent, "preventDefault">,
  /** Nothing further that way. */
  leave: (by: CardLeave) => void,
) => {
  if (code === K.BACK || code === K.ESC) {
    event.preventDefault();
    if (stops.leave()) {
      // From among the choices onto their row; from there out of the section.
      flushSync(() => stops.focus());
    } else {
      leave("back");
    }
    return;
  }
  const current = stops.current();
  const role = current?.getAttribute("role");
  if (code === K.ENTER || (code === SPACE_KEY && (role === "button" || role === "switch"))) {
    event.preventDefault();
    current?.click();
    return;
  }
  const directions: Partial<Record<number, Direction>> = {
    [K.LEFT]: "left",
    [K.RIGHT]: "right",
    [K.UP]: "up",
    [K.DOWN]: "down",
  };
  const direction = directions[code];
  if (!direction) {
    return;
  }
  event.preventDefault();
  // Rows are read from the right in right-to-left languages, so the keys that lead in and out swap sides.
  const rtl = document.documentElement.dir === "rtl";
  const into = rtl ? K.LEFT : K.RIGHT;
  const out = rtl ? K.RIGHT : K.LEFT;
  flushSync(() => {
    const row = current?.dataset.rowOf;
    if (code === into && row !== undefined && enterRow(stops, row)) {
      stops.focus();
      return;
    }
    if (current?.dataset.inside !== undefined && (direction === "up" || direction === "down")) {
      stops.leave();
    }
    stops.move(direction);
    if (stops.current() !== current) {
      return;
    }
    if (code === out) {
      // Out of the choices onto their row, or from the row out of the section.
      if (stops.leave()) {
        stops.focus();
      } else {
        leave("side");
      }
    } else if (direction === "up") {
      leave("up");
    }
  });
};
