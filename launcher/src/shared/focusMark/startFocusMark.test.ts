import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { startFocusMark } from "./startFocusMark";

/** Home with a card, an app and its open menu, a field in Settings, and the match sheet. */
const PAGE = `
    <main data-home>
      <div id="card" tabindex="-1" data-box="100,200,400,300" style="border-top-left-radius: 40px"></div>
      <div id="tile" tabindex="-1" data-box="600,800,172,146"><i data-pinned-logo aria-hidden="true" data-box="600,800,172,98"></i></div>
      <div role="menu" id="menu" tabindex="-1" aria-activedescendant="move" data-focus-ground data-box="800,700,380,200">
        <b data-focus-drop></b><p id="move" data-box="812,712,356,60"></p><p id="remove" data-box="812,776,356,60"></p>
      </div>
    </main>
    <section data-settings-drawer="overlay"><div id="field" data-key="city" data-box="400,300,360,72"><input id="city" /></div></section>
    <div role="dialog"><div data-focus-ground="drop" data-box="200,250,1500,690"><i data-focus-drop></i>
      <div id="first" tabindex="-1" data-box="1400,260,288,72"></div><div id="second" tabindex="-1" data-box="1400,342,288,72"></div>
    </div></div>`;

let stop: () => void;
const own = Object.getOwnPropertyDescriptors(HTMLElement.prototype);
const box = (node: HTMLElement) => (node.dataset.box ?? "0,0,0,0").split(",").map(Number);

beforeEach(() => {
  vi.useFakeTimers();
  // jsdom has no layout: every control says in data-box where it lies.
  ["offsetLeft", "offsetTop", "offsetWidth", "offsetHeight"].forEach((name, side) =>
    Object.defineProperty(HTMLElement.prototype, name, {
      configurable: true,
      get(this: HTMLElement) {
        return box(this)[side];
      },
    }),
  );
  Object.defineProperty(HTMLElement.prototype, "offsetParent", { configurable: true, get: () => document.body });
  document.body.innerHTML = PAGE;
  stop = startFocusMark(document);
});
afterEach(() => {
  stop();
  vi.restoreAllMocks();
  vi.useRealTimers();
  ["offsetLeft", "offsetTop", "offsetWidth", "offsetHeight", "offsetParent"].forEach((name) =>
    Object.defineProperty(
      HTMLElement.prototype,
      name,
      own[name as keyof typeof own] ?? { configurable: true, value: 0 },
    ),
  );
  document.body.replaceChildren();
});

const mark = () => document.querySelector<HTMLElement>("[data-focus-mark]")!;
const corner = (side: string) => mark().querySelector<HTMLElement>(`[data-side="${side}"]`)!.style.transform;
const focus = (id: string) => {
  document.getElementById(id)!.focus();
  vi.advanceTimersByTime(20);
};

test("one mark goes from place to place, a little outside a card and around the icon of an app", () => {
  focus("card");
  expect(mark().dataset.on).toBe("");
  expect(corner("top left")).toContain("translate3d(95px,195px,0)");
  expect(corner("bottom right")).toContain("translate3d(505px,505px,0)");
  focus("tile");
  expect(document.querySelectorAll("[data-focus-mark]")).toHaveLength(1);
  expect(corner("bottom right")).toContain("translate3d(777px,903px,0)");
  expect(mark().dataset.pace).toBe("far");
});

test("an edge ends where the other corner begins, and is no single pixel stretched", () => {
  focus("card");
  const [, x, long] = /translate3d\(([\d.]+)px,.*scale\(([\d.]+),1\)/.exec(corner("top")) ?? [];
  const edge = parseFloat(mark().style.getPropertyValue("--mark-edge"));
  expect(edge).toBeGreaterThan(20);
  expect(Number(x) + Number(long) * edge).toBeCloseTo(505 - (Number(x) - 95), 3);
});

test("a text field is marked as its control, on its own edge, and Settings bring the mark in as they grow", () => {
  focus("card");
  focus("city");
  expect(corner("top left")).toContain("translate3d(400px,300px,0)");
  expect(mark().dataset.pace).toBe("grow");
});

test("a menu is marked at the option it points at, with its light under it", async () => {
  focus("tile");
  focus("menu");
  const light = document.querySelector<HTMLElement>("#menu [data-focus-drop]")!;
  expect(corner("top left")).toContain("translate3d(812px,712px,0)");
  expect(light.style.transform).toContain("translate3d(12px,12px,0)");
  document.getElementById("menu")!.setAttribute("aria-activedescendant", "remove");
  await Promise.resolve();
  vi.advanceTimersByTime(20);
  expect(corner("top left")).toContain("translate3d(812px,776px,0)");
  expect(light.style.transform).toContain("translate3d(12px,76px,0)");
  focus("tile");
  expect(light.hasAttribute("data-on")).toBe(false);
});

test("in the match sheet the drop alone is the mark, and the writing on it turns dark", () => {
  focus("card");
  focus("first");
  vi.advanceTimersByTime(300);
  expect(mark().dataset.on).toBe("quiet");
  expect(document.getElementById("first")!.hasAttribute("data-inked")).toBe(true);
  focus("second");
  vi.advanceTimersByTime(300);
  expect(document.getElementById("first")!.hasAttribute("data-inked")).toBe(false);
  expect(document.getElementById("second")!.hasAttribute("data-inked")).toBe(true);
  focus("card");
  vi.advanceTimersByTime(300);
  expect(mark().dataset.on).toBe("");
  expect(document.getElementById("second")!.hasAttribute("data-inked")).toBe(false);
});

test("the rows of Home take the mark along, a menu over them does not", () => {
  const rows = document.querySelector("main")!;
  rows.setAttribute("data-home-content", "");
  focus("card");
  rows.style.transform = "translate3d(0px, -300px, 0px)";
  rows.dataset.leg = String(performance.now() + 640);
  focus("tile");
  expect(mark().dataset.pace).toBe("scroll");
  expect(parseInt(mark().style.getPropertyValue("--mark-leg"), 10)).toBeGreaterThan(600);
  expect(corner("top left")).toContain("translate3d(595px,495px,0)");
  // Pressed on while they are still on their way: it comes with them as well.
  focus("card");
  expect(mark().dataset.pace).toBe("scroll");
  vi.advanceTimersByTime(700);
  focus("tile");
  document.body.append(document.getElementById("menu")!);
  focus("menu");
  expect(mark().dataset.pace).toBe("step");
  focus("tile");
  expect(mark().dataset.pace).toBe("step");
});

test("a panel that takes its time still gets the mark on its way, not a new one", () => {
  focus("card");
  document.getElementById("card")!.blur();
  document.body.append(document.createElement("p"));
  vi.advanceTimersByTime(20);
  // The page was busy past the grace: the timer comes first, the frame after it.
  vi.spyOn(window, "requestAnimationFrame").mockReturnValueOnce(1);
  document.getElementById("city")!.focus();
  vi.advanceTimersByTime(400);
  expect(mark().dataset.on).toBe("");
});

test("while Home starts nothing can hold the focus: it stands where Home says", async () => {
  const card = document.getElementById("card")!;
  card.style.visibility = "hidden";
  card.setAttribute("data-focused", "true");
  vi.advanceTimersByTime(20);
  expect(mark().dataset.on).toBeUndefined();
  card.style.visibility = "visible";
  document.querySelector("main")!.setAttribute("data-dressed", "");
  document.querySelector("[role=dialog]")!.remove();
  await Promise.resolve();
  vi.advanceTimersByTime(20);
  expect(mark().dataset.on).toBe("");
  expect(corner("top left")).toContain("translate3d(95px,195px,0)");
});

test("it waits a moment without a focus, then goes out; left for an app it stays where it was", () => {
  focus("card");
  document.getElementById("card")!.blur();
  document.querySelector("main")!.setAttribute("aria-hidden", "true");
  focus("card");
  vi.advanceTimersByTime(100);
  expect(mark().dataset.on).toBe("");
  vi.advanceTimersByTime(200);
  expect(mark().dataset.on).toBeUndefined();
  document.querySelector("main")!.setAttribute("aria-hidden", "false");
  document.getElementById("card")!.blur();
  focus("card");
  expect(mark().dataset.on).toBe("");
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  document.getElementById("card")!.blur();
  document.querySelector("main")!.setAttribute("aria-hidden", "true");
  focus("card");
  vi.advanceTimersByTime(1000);
  expect(mark().dataset.on).toBe("");
});
