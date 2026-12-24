import type { ComponentChildren, JSX } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";

import styles from "./ExpandingPanel.module.css";

export interface ExpansionBox {
  height: number;
  left: number;
  top: number;
  width: number;
}
interface Props extends Omit<JSX.HTMLAttributes<HTMLDivElement>, "ref"> {
  animateExit?: boolean;
  contentDuringExpansion?: boolean;
  /** Drawn inside the moving surface, under the content. */
  material?: ComponentChildren;
  motion?: "expand" | "panel";
  origin?: HTMLElement | null;
  progress?(amount: number, from: ExpansionBox, to: ExpansionBox): void;
  session?: number;
  transitionKey?: string;
}
const exits = new Set<HTMLElement>();
const returning = new Map<HTMLElement, HTMLElement>();
const interpolate = (from: number, to: number, amount: number) => from + (to - from) * amount;

// Clip with a moving layer and cancel its transform on the text; reading size stays fixed.
export const ExpandingPanel = ({
  animateExit = true,
  contentDuringExpansion = false,
  material,
  motion = "expand",
  origin,
  progress,
  transitionKey = "open",
  session = 0,
  children,
  ...props
}: Props) => {
  const panel = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const contentClip = useRef<HTMLDivElement>(null);
  const lastBox = useRef<ExpansionBox>();
  const previousSession = useRef<number>();
  const latestProgress = useRef(progress);
  latestProgress.current = progress;
  useLayoutEffect(() => {
    const node = panel.current;
    const shell = surface.current;
    const reading = content.current;
    const clip = contentClip.current;
    if (!node || !shell || !reading || !clip) {
      return;
    }
    let interrupted: ExpansionBox | undefined;
    exits.forEach((exit) => {
      if (returning.get(exit) === origin) {
        interrupted = exit.getBoundingClientRect();
      }
      returning.delete(exit);
      exit.remove();
    });
    exits.clear();
    const appearance = getComputedStyle(node);
    const previousOverflow = node.style.overflow;
    if (!shell.style.background) {
      shell.style.background = appearance.background;
      shell.style.border = appearance.border;
      shell.style.boxShadow = appearance.boxShadow;
      node.style.backdropFilter = "none";
      const border = parseFloat(appearance.borderLeftWidth) || 0;
      shell.style.left = shell.style.right = shell.style.top = shell.style.bottom = -border + "px";
      node.style.background = "transparent";
      node.style.borderColor = "transparent";
      node.style.boxShadow = "none";
    }
    let to = node.getBoundingClientRect();
    if (!to.width || !to.height) {
      reading.style.opacity = "1";
      node.dataset.expansion = "settled";
      return;
    }
    if (motion === "panel") {
      // One cached layer fades in; large translated glass surfaces repaint heavily on this TV.
      reading.style.opacity = "1";
      shell.style.borderRadius = appearance.borderRadius;
      node.dataset.expansion = "moving";
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const finish = () => {
        node.dataset.expansion = "settled";
        node.style.willChange = "auto";
      };
      if (reduced || typeof node.animate !== "function") {
        finish();
        return;
      }
      node.style.willChange = "opacity";
      const animation = node.animate([{ opacity: 0.88 }, { opacity: 1 }], {
        duration: parseFloat(appearance.getPropertyValue("--motion-duration-sadu-panel")) * 1000 || 0,
        easing: appearance.getPropertyValue("--motion-easing-sadu").trim() || "ease-out",
      });
      animation.onfinish = finish;
      return () => {
        animation.cancel();
        node.style.willChange = "auto";
      };
    }
    shell.style.willChange = "transform";
    reading.style.opacity = "1";
    clip.style.willChange = reading.style.willChange = "transform";
    const source = origin?.querySelector<HTMLElement>("[data-pinned-logo], [data-app-artwork-kind]") ?? origin;
    const resumed = previousSession.current === session ? lastBox.current : undefined;
    let from = interrupted ?? resumed ?? source?.getBoundingClientRect() ?? to;
    previousSession.current = session;
    // Keep the rasterized material stable: changing corner geometry every frame repaints on Tizen.
    shell.style.borderRadius = appearance.borderRadius;
    const duration = parseFloat(appearance.getPropertyValue("--motion-duration-sadu-expansion")) * 1000 || 0;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let started = performance.now();
    const draw = (time: number) => {
      // Data may change the dialog's height during its opening (for example a match report).
      const target = node.getBoundingClientRect();
      if (
        Math.abs(target.left - to.left) > 0.5 ||
        Math.abs(target.top - to.top) > 0.5 ||
        Math.abs(target.width - to.width) > 0.5 ||
        Math.abs(target.height - to.height) > 0.5
      ) {
        from = lastBox.current ?? from;
        to = target;
        started = time;
      }
      const elapsed = reduced.matches || !duration ? 1 : Math.min(1, (time - started) / duration);
      const amount = 1 - Math.pow(1 - elapsed, 3);
      const box = {
        left: interpolate(from.left, to.left, amount),
        top: interpolate(from.top, to.top, amount),
        width: interpolate(from.width, to.width, amount),
        height: interpolate(from.height, to.height, amount),
      };
      lastBox.current = box;
      const x = Math.max(0.001, box.width / to.width);
      const y = Math.max(0.001, box.height / to.height);
      shell.style.transform =
        "translate3d(" + (box.left - to.left) + "px," + (box.top - to.top) + "px,0) scale(" + x + "," + y + ")";
      if (!contentDuringExpansion) {
        clip.style.transform = shell.style.transform;
        reading.style.transform =
          "scale(" +
          1 / x +
          "," +
          1 / y +
          ") translate3d(" +
          (to.left - box.left) +
          "px," +
          (to.top - box.top) +
          "px,0)";
      }
      latestProgress.current?.(amount, from, to);
      if (elapsed < 1) {
        frame = requestAnimationFrame(draw);
      } else {
        node.dataset.expansion = "settled";
        shell.style.transform = "none";
        shell.style.willChange = "auto";
        node.style.overflow = previousOverflow;
        reading.style.opacity = "1";
        clip.style.transform = reading.style.transform = "none";
        clip.style.willChange = reading.style.willChange = "auto";
      }
    };
    node.dataset.expansion = "moving";
    node.style.overflow = "visible";
    draw(started);
    const resize = () => {
      cancelAnimationFrame(frame);
      from = lastBox.current ?? to;
      to = node.getBoundingClientRect();
      started = performance.now();
      draw(started);
    };
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      node.style.overflow = previousOverflow;
    };
  }, [origin, transitionKey, session, contentDuringExpansion, motion]);
  useLayoutEffect(
    () => () => {
      const shell = surface.current;
      const source = origin;
      if (
        !animateExit ||
        !shell ||
        document.hidden ||
        !source?.isConnected ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        return;
      }
      const from = shell.getBoundingClientRect();
      const to = source.getBoundingClientRect();
      if (!from.width || !to.width || to.bottom < 0 || to.top > window.innerHeight) {
        return;
      }
      const clone = shell.cloneNode(false) as HTMLElement;
      clone.removeAttribute("id");
      clone.setAttribute("aria-hidden", "true");
      clone.setAttribute("data-expansion-exit", "");
      Object.assign(clone.style, {
        position: "fixed",
        left: from.left + "px",
        top: from.top + "px",
        right: "auto",
        bottom: "auto",
        width: from.width + "px",
        height: from.height + "px",
        transform: "none",
        zIndex: "220",
        pointerEvents: "none",
      });
      document.body.append(clone);
      exits.add(clone);
      returning.set(clone, source);
      if (typeof clone.animate !== "function") {
        clone.remove();
        exits.delete(clone);
        returning.delete(clone);
        return;
      }
      const animation = clone.animate(
        [
          { transform: "none", opacity: 1 },
          {
            transform:
              motion === "panel"
                ? "translateY(8px)"
                : "translate(" +
                  (to.left - from.left) +
                  "px," +
                  (to.top - from.top) +
                  "px) scale(" +
                  to.width / from.width +
                  "," +
                  to.height / from.height +
                  ")",
            opacity: 0,
          },
        ],
        { duration: motion === "panel" ? 140 : 280, easing: "cubic-bezier(.22,1,.36,1)", fill: "forwards" },
      );
      const remove = () => {
        clone.remove();
        exits.delete(clone);
        returning.delete(clone);
      };
      animation.onfinish = remove;
      window.setTimeout(remove, 400);
    },
    [origin, animateExit, motion],
  );
  return (
    <div {...props} ref={panel} data-expanding-panel data-motion-kind={motion}>
      <div class={styles.surface} ref={surface} aria-hidden="true" data-expansion-surface>
        {material}
      </div>
      <div class={styles.contentClip} ref={contentClip} data-expansion-clip>
        <div class={styles.content} ref={content} data-expansion-content>
          {children}
        </div>
      </div>
    </div>
  );
};
