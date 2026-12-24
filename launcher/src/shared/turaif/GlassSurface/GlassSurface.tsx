import { useLayoutEffect, useRef } from "preact/hooks";

import { type GlassPane, turaifScene } from "../turaifScene";

import styles from "./GlassSurface.module.css";

/** Where the glass rests on the page, without the transforms that move, grow or tilt it. */
const restingPlace = (node: HTMLElement) => {
  let x = 0;
  let y = 0;
  let current: HTMLElement | null = node;
  while (current && !current.hasAttribute("data-home")) {
    x += current.offsetLeft + (current === node ? 0 : current.clientLeft);
    y += current.offsetTop + (current === node ? 0 : current.clientTop);
    current = current.offsetParent as HTMLElement | null;
  }
  return { x, y };
};

/**
 * Liquid glass: put it first inside any positioned box that has its own stacking context.
 * `place` names a new position for a box that moves without changing size.
 */
export const GlassSurface = ({ depth = 0, place = "" }: { depth?: number; place?: string }) => {
  const surface = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const look = useRef({ depth });
  look.current = { depth };
  const pane = useRef<GlassPane>();
  useLayoutEffect(() => {
    const host = surface.current;
    const target = canvas.current;
    if (!host || !target) {
      return;
    }
    const own: GlassPane = {
      canvas: target,
      look: () => look.current,
      measure: () => ({
        ...restingPlace(host),
        width: host.offsetWidth,
        height: host.offsetHeight,
        radius: parseFloat(getComputedStyle(host).borderTopLeftRadius) || 0,
      }),
    };
    pane.current = own;
    const remove = turaifScene.addPane(own);
    // A card changes size when its content does (a longer team name, one more app in the row).
    let size = host.offsetWidth + "x" + host.offsetHeight;
    const observer =
      typeof ResizeObserver === "function"
        ? // eslint-disable-next-line compat/compat -- checked above
          new ResizeObserver(() => {
            const next = host.offsetWidth + "x" + host.offsetHeight;
            if (next !== size) {
              size = next;
              turaifScene.repaintPane(own);
            }
          })
        : undefined;
    observer?.observe(host);
    return () => {
      observer?.disconnect();
      remove();
    };
  }, []);
  const painted = useRef(place);
  useLayoutEffect(() => {
    if (pane.current && painted.current !== place) {
      painted.current = place;
      turaifScene.repaintPane(pane.current);
    }
  }, [place]);
  return (
    <span ref={surface} class={styles.surface} aria-hidden="true">
      <canvas ref={canvas} width={1} height={1} />
      <i class={styles.glint} />
    </span>
  );
};
