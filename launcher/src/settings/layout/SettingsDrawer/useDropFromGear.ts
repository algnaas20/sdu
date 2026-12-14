import { useLayoutEffect } from "preact/hooks";

// The focus rings measure their boxes on CSS animationend; WAAPI motion does not send one, so tell them.
const remeasure = (node: HTMLElement) =>
  node
    .querySelectorAll('[data-settings-drawer="menu"], [data-settings-drawer="scroll"]')
    .forEach((host) => host.dispatchEvent(new Event("animationend", { bubbles: true })));

const seconds = (node: Element, name: string) => parseFloat(getComputedStyle(node).getPropertyValue(name)) * 1000 || 0;

/**
 * Each time settings open, the gear lights up and the panel drops out of it: it starts small at the gear
 * and grows to its place (transform and opacity only). The gear keeps its glow while settings stay open.
 */
export const useDropFromGear = (root: { current: HTMLElement | null }, open: boolean, session: number) => {
  useLayoutEffect(() => {
    const gear = document.getElementById("gear");
    if (!open) {
      gear?.removeAttribute("data-settings-open");
      return;
    }
    // The glow waits two frames: the OK frame then holds only the panel's own motion, and the TV does not
    // repaint the header in the same commit.
    let glow = requestAnimationFrame(() => {
      glow = requestAnimationFrame(() => gear?.setAttribute("data-settings-open", "true"));
    });
    const node = root.current?.querySelector<HTMLElement>('[data-settings-drawer="frame"]');
    const duration = node ? seconds(node, "--motion-duration-sadu-grow") : 0;
    if (!node || !gear || !duration || typeof node.animate !== "function") {
      return () => cancelAnimationFrame(glow);
    }
    const from = gear.getBoundingClientRect();
    const to = node.getBoundingClientRect();
    if (!to.width || !from.width) {
      return () => cancelAnimationFrame(glow);
    }
    // Grow from the gear's centre: the panel's top edge starts at the gear, at a fifth of its size.
    const rtl = getComputedStyle(node).direction === "rtl";
    const originX = rtl ? to.right : to.left;
    const scale = 0.2;
    const dx = from.left + from.width / 2 - originX;
    const dy = from.top + from.height / 2 - to.top;
    node.style.transformOrigin = (rtl ? "100%" : "0") + " 0";
    const easing = getComputedStyle(node).getPropertyValue("--motion-easing-sadu-grow").trim() || "ease-out";
    const animation = node.animate(
      [
        { transform: "translate(" + dx + "px," + dy + "px) scale(" + scale + ")", opacity: 0 },
        { opacity: 1, offset: 0.35 },
        { transform: "none", opacity: 1 },
      ],
      { duration, easing },
    );
    animation.onfinish = () => remeasure(node);
    return () => {
      cancelAnimationFrame(glow);
      animation.cancel();
    };
  }, [root, open, session]);
};

/**
 * Opening a section widens the panel: the glass grows sideways out of the sidebar and the section slides out
 * from under it. Only the first widening after the sidebar alone is animated, not moves between sections.
 */
export const useWidenFromSidebar = (root: { current: HTMLElement | null }, expanded: boolean) => {
  useLayoutEffect(() => {
    const node = root.current?.querySelector<HTMLElement>('[data-settings-drawer="frame"]');
    const main = node?.querySelector<HTMLElement>('[data-settings-drawer="main"]');
    const surface = node?.querySelector<HTMLElement>("[data-expansion-surface]");
    const sidebar = node?.querySelector<HTMLElement>('[data-settings-drawer="sidebar"]');
    const duration = node ? seconds(node, "--motion-duration-sadu-grow") : 0;
    if (!expanded || !node || !main || !surface || !sidebar || !duration || typeof main.animate !== "function") {
      return;
    }
    const rtl = getComputedStyle(node).direction === "rtl";
    const full = node.getBoundingClientRect().width;
    const narrow = sidebar.getBoundingClientRect().width;
    if (!full || narrow >= full) {
      return;
    }
    const easing = getComputedStyle(node).getPropertyValue("--motion-easing-sadu-grow").trim() || "ease-out";
    surface.style.transformOrigin = (rtl ? "100%" : "0") + " 50%";
    const grow = surface.animate([{ transform: "scaleX(" + narrow / full + ")" }, { transform: "none" }], {
      duration,
      easing,
    });
    const shift = (rtl ? 1 : -1) * 90;
    const slide = main.animate(
      [
        { transform: "translate3d(" + shift + "px,0,0)", opacity: 0 },
        { transform: "none", opacity: 1 },
      ],
      { duration, delay: duration * 0.15, easing, fill: "backwards" },
    );
    slide.onfinish = () => remeasure(node);
    return () => {
      grow.cancel();
      slide.cancel();
    };
  }, [root, expanded]);
};
