import { focusControl } from "../../shared/navigation/focusControl";
import { glideScroll } from "../../shared/navigation/glideScroll";
import { restingPlace } from "../../shared/navigation/restingPlace";

/** Gives a stop the focus and brings it into sight, with a little room above and below. */
export const followRow = (element: HTMLElement, scroll: HTMLElement | null) => {
  // A command can restore browser focus without changing the selected key (IME Done).
  focusControl(element);
  if (!scroll?.contains(element)) {
    return;
  }
  // In the layout, not on the screen: the panel may still grow, or the pane slide.
  const item = restingPlace(element).place;
  const clip = restingPlace(scroll).place;
  const above = item.top - clip.top;
  const below = above + item.height - clip.height;
  const pane = scroll.querySelector("[data-section-pane]:not([hidden])");
  if (below > -30) {
    glideScroll(scroll, below + 30, pane);
  } else if (above < 10) {
    glideScroll(scroll, above - 10, pane);
  }
};
