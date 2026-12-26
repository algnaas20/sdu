/** Takes a key of the remote; false when it is for the page behind. */
type Taker = (event: KeyboardEvent) => boolean;

let taker: Taker | undefined;

/** While a prayer is called every key ends the call and does nothing else. */
export const takeCallKeys = (next: Taker) => {
  taker = next;
  return () => {
    if (taker === next) {
      taker = undefined;
    }
  };
};

// The first to hear the remote (launcher/src/index.ts loads this before everything that binds a key).
window.addEventListener(
  "keydown",
  (event) => {
    if (taker?.(event)) {
      event.stopImmediatePropagation();
      event.preventDefault();
    }
  },
  true,
);
