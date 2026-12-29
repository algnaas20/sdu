// LG's remote is also a pointer. A click already presses what it hits; here the one focus mark goes where the pointer
// goes, and the wheel walks up and down like the arrows do.
const ARROWS = { ArrowDown: 40, ArrowUp: 38 } as const;
/** One notch of the wheel is one step, however many events the TV makes of it. */
const NOTCH_MS = 120;
/** What the remote can stand on outside Home, which hears the pointer itself (HomeControl). */
const STOPS = '[data-key], [data-card-stop], [data-choice], button, [role="button"], [role="switch"], [role="option"]';

const press = (target: EventTarget, name: keyof typeof ARROWS) => {
  for (const phase of ["keydown", "keyup"]) {
    const event = new KeyboardEvent(phase, { bubbles: true, cancelable: true, key: name });
    Object.defineProperty(event, "keyCode", { value: ARROWS[name] });
    target.dispatchEvent(event);
  }
};

const placeOf = ({ screenX, screenY }: MouseEvent) => screenX + "," + screenY;

export const startPointer = (document: Document, now: () => number = () => Date.now()) => {
  let last = -Infinity;
  document.documentElement.setAttribute("data-pointer", "");
  /** Where the pointer was left. What the arrows scroll under it there is not what he points at. */
  let left: string | undefined;
  const still = (event: MouseEvent) => {
    if (placeOf(event) === left) {
      event.stopImmediatePropagation();
    }
  };
  document.addEventListener("mousemove", (event) => (left = placeOf(event)), true);
  document.addEventListener("mouseover", still, true);
  document.addEventListener("mouseenter", still, true);
  document.addEventListener("mouseover", ({ target }) => {
    if (document.activeElement instanceof HTMLInputElement) {
      // On the way from the field to the keyboard he passes other rows: he is still writing.
      return;
    }
    const stop = target instanceof Element ? target.closest<HTMLElement>(STOPS) : null;
    if (stop && !stop.closest("[data-home]") && stop !== document.activeElement) {
      stop.focus({ preventScroll: true });
    }
  });
  document.addEventListener("wheel", ({ deltaY }) => {
    if (!deltaY || now() - last < NOTCH_MS) {
      return;
    }
    last = now();
    press(document.activeElement ?? document.body, deltaY > 0 ? "ArrowDown" : "ArrowUp");
  });
};
