const glides = new WeakMap<Element, Animation>();

const milliseconds = (style: CSSStyleDeclaration, name: string) =>
  (parseFloat(style.getPropertyValue(name)) || 0) * (style.getPropertyValue(name).trim().endsWith("ms") ? 1 : 1000);

/**
 * Scrolls a list by whole pixels at once and lets what is in it slide after, as long as the focus mark takes for one
 * step (shared/focusMark): the mark stays at the edge and the lines pass under it, instead of jumping there. Only a
 * transform moves; the list itself never scrolls in steps, which the TVs draw badly.
 */
export const glideScroll = (list: HTMLElement, by: number, content: Element | null | undefined) => {
  const view = list;
  const before = view.scrollTop;
  view.scrollTop = Math.round(before + by);
  const moved = view.scrollTop - before;
  if (!moved || !content || typeof content.animate !== "function") {
    return;
  }
  const style = getComputedStyle(content);
  const duration = milliseconds(style, "--motion-duration-sadu-focus");
  // Performance mode scrolls without motion.
  if (!duration || !milliseconds(style, "--motion-duration-scroll")) {
    return;
  }
  const last = glides.get(content);
  // Still sliding from the last press: go on from where it is seen.
  const late = last?.playState === "running" ? new DOMMatrixReadOnly(style.transform).m42 : 0;
  last?.cancel();
  glides.set(
    content,
    content.animate([{ transform: `translate3d(0,${moved + late}px,0)` }, { transform: "translate3d(0,0,0)" }], {
      duration,
      easing: style.getPropertyValue("--motion-easing-sadu").trim() || "ease-out",
    }),
  );
};
