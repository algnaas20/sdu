import type { ComponentChildren } from "preact";
import { createPortal } from "preact/compat";
import { useLayoutEffect, useRef } from "preact/hooks";

import { GlassSurface } from "../../../shared/turaif/GlassSurface/GlassSurface";

import styles from "./SaduDashboard.module.css";
import { saduLanguage } from "./saduLanguage";
import { SafeSheet } from "./SafeSheet";

const REVEAL_MS = 260;
const REVEAL_STEP_MS = 55;
const FADE_OUT_MS = 110;

const seconds = (node: Element, name: string) => parseFloat(getComputedStyle(node).getPropertyValue(name)) * 1000 || 0;

// The card's box as a transform of the sheet's box: the surface starts there and grows to its own size.
const fromCard = (card: DOMRect, sheet: DOMRect) =>
  "translate(" +
  (card.left - sheet.left) +
  "px," +
  (card.top - sheet.top) +
  "px) scale(" +
  Math.max(0.05, card.width / sheet.width) +
  "," +
  Math.max(0.05, card.height / sheet.height) +
  ")";

/**
 * The details of a Home card. Opening grows the glass surface out of the card (transform only),
 * then the blocks fade up one after another; closing shrinks it back into the card.
 * The dim layer behind stays mounted: creating and fading a full-screen layer freezes this TV.
 */
export const DetailSheet = ({
  open,
  origin,
  kind,
  label,
  onBroken,
  onClosed,
  beside = false,
  children,
}: {
  /** Its settings stand beside what it shows: it is larger, and grows and shrinks to that. */
  beside?: boolean;
  children: ComponentChildren;
  kind: string | undefined;
  label: string;
  /** What it shows cannot be drawn. */
  onBroken(): void;
  onClosed(): void;
  open: boolean;
  origin: HTMLElement | null | undefined;
}) => {
  const sheet = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const latestClosed = useRef(onClosed);
  latestClosed.current = onClosed;
  useLayoutEffect(() => {
    const node = sheet.current;
    const glass = surface.current;
    const content = body.current;
    if (!kind || !node || !glass || !content) {
      return;
    }
    const duration = seconds(node, "--motion-duration-sadu-grow");
    const easing = getComputedStyle(node).getPropertyValue("--motion-easing-sadu-grow").trim() || "ease-out";
    const blocks = Array.from(content.children) as HTMLElement[];
    const card = origin?.isConnected ? origin.getBoundingClientRect() : undefined;
    const animations: Animation[] = [];
    const still = !duration || !card || !card.width || typeof glass.animate !== "function";
    if (open) {
      if (still) {
        return;
      }
      const start = fromCard(card, node.getBoundingClientRect());
      animations.push(
        glass.animate(
          [
            { transform: start, opacity: 0.7 },
            { transform: "none", opacity: 1 },
          ],
          { duration, easing },
        ),
      );
      blocks.forEach((block, index) =>
        animations.push(
          block.animate(
            [
              { opacity: 0, transform: "translate3d(0,16px,0)" },
              { opacity: 1, transform: "none" },
            ],
            {
              duration: REVEAL_MS,
              delay: duration * 0.3 + index * REVEAL_STEP_MS,
              easing: "cubic-bezier(0.2, 0.8, 0.3, 1)",
              fill: "backwards",
            },
          ),
        ),
      );
      // The card hands its place to the surface while it grows.
      const hide = origin?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 90, fill: "forwards" });
      if (hide) {
        animations.push(hide);
      }
      return () => animations.forEach((animation) => animation.cancel());
    }
    if (still) {
      latestClosed.current();
      return;
    }
    const end = fromCard(card, node.getBoundingClientRect());
    blocks.forEach((block) =>
      animations.push(block.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_OUT_MS, fill: "forwards" })),
    );
    const hide = origin?.animate([{ opacity: 0 }, { opacity: 0 }], { duration: duration * 0.8, fill: "forwards" });
    const hidden = hide ? [hide] : [];
    const shrink = glass.animate(
      [
        { transform: "none", opacity: 1 },
        { transform: end, opacity: 0.85 },
      ],
      {
        duration: duration * 0.8,
        easing: "cubic-bezier(0.4, 0, 0.2, 1)",
        fill: "forwards",
      },
    );
    animations.push(shrink);
    let done = false;
    const finish = () => {
      if (!done) {
        done = true;
        hidden.forEach((animation) => animation.cancel());
        latestClosed.current();
      }
    };
    shrink.onfinish = finish;
    // A hidden page pauses animations; never leave the sheet on screen waiting for one.
    const timer = window.setTimeout(finish, duration + 200);
    return () => {
      window.clearTimeout(timer);
      // eslint-disable-next-line compat/compat -- Only reached when animate() exists (checked above); the TV runs Chromium 120.
      hidden.forEach((animation) => animation.cancel());
      // eslint-disable-next-line compat/compat -- Same: these animations came from animate().
      animations.forEach((animation) => animation.cancel());
    };
  }, [open, kind, origin]);
  const box = useRef<DOMRect>();
  useLayoutEffect(() => {
    const node = sheet.current;
    const glass = surface.current;
    const before = box.current;
    const now = open && node ? node.getBoundingClientRect() : undefined;
    box.current = now;
    const duration = node ? seconds(node, "--motion-duration-sadu-grow") * 0.7 : 0;
    if (!before || !now || !glass || !duration || before.width === now.width || typeof glass.animate !== "function") {
      return;
    }
    const easing = getComputedStyle(glass).getPropertyValue("--motion-easing-sadu-grow").trim() || "ease-out";
    const motions = [
      glass.animate([{ transform: fromCard(before, now) }, { transform: "none" }], { duration, easing }),
      ...(body.current
        ? [
            body.current.animate([{ opacity: 0 }, { opacity: 1 }], {
              duration: REVEAL_MS,
              delay: duration * 0.35,
              fill: "backwards",
            }),
          ]
        : []),
    ];
    return () => motions.forEach((motion) => motion.cancel());
  }, [beside, kind, open]);
  return (
    <>
      {createPortal(
        <div class={styles.scrim} data-open={open ? "true" : undefined} aria-hidden="true" />,
        document.body,
      )}
      {/* A portal of its own, gone with the sheet: preact's portals (10.29) keep what a standing one has closed, and each
          opening left its glass behind, about 2 MB of graphics memory on the TV. */}
      {kind &&
        createPortal(
          <div class={styles.sheetFrame}>
            <div
              ref={sheet}
              class={styles.detail}
              data-kind={kind}
              data-beside={beside ? "" : undefined}
              data-closing={open ? undefined : "true"}
              role="dialog"
              aria-modal="true"
              aria-label={label}
              dir={saduLanguage() === "ar" ? "rtl" : "ltr"}
            >
              <div ref={surface} class={styles.sheetSurface} aria-hidden="true">
                <GlassSurface depth={0.16} />
              </div>
              <div ref={body} class={styles.sheetBody}>
                <SafeSheet key={kind} open={open} onBroken={onBroken}>
                  {children}
                </SafeSheet>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};
