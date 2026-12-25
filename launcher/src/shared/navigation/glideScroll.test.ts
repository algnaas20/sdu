import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { glideScroll } from "./glideScroll";

const cancel = vi.fn();
const animate = vi.fn((..._: unknown[]) => ({ playState: "running", cancel }));
let list: HTMLElement;
let lines: HTMLElement;

beforeEach(() => {
  list = document.createElement("div");
  lines = document.createElement("section");
  list.append(lines);
  document.body.append(list);
  Object.assign(lines, { animate });
  lines.style.setProperty("--motion-duration-sadu-focus", "0.2s");
  lines.style.setProperty("--motion-duration-scroll", "0.22s");
});
afterEach(() => {
  animate.mockClear();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

test("the list is scrolled at once and what is in it slides after", () => {
  glideScroll(list, 61.6, lines);
  expect(list.scrollTop).toBe(62);
  expect(animate).toHaveBeenCalledWith(
    [{ transform: "translate3d(0,62px,0)" }, { transform: "translate3d(0,0,0)" }],
    expect.objectContaining({ duration: 200 }),
  );
});

test("a second press goes on from where the lines are", () => {
  glideScroll(list, 60, lines);
  vi.stubGlobal(
    "DOMMatrixReadOnly",
    class {
      m42 = 25;
    },
  );
  glideScroll(list, 60, lines);
  expect(list.scrollTop).toBe(120);
  expect(cancel).toHaveBeenCalled();
  expect(animate.mock.lastCall?.[0]).toEqual([
    { transform: "translate3d(0,85px,0)" },
    { transform: "translate3d(0,0,0)" },
  ]);
});

test("nothing slides in performance mode, without a block to slide or when the list is at its end", () => {
  lines.style.setProperty("--motion-duration-scroll", "0s");
  glideScroll(list, 60, lines);
  glideScroll(list, 60, undefined);
  lines.style.setProperty("--motion-duration-scroll", "0.22s");
  glideScroll(list, 0, lines);
  expect(list.scrollTop).toBe(120);
  expect(animate).not.toHaveBeenCalled();
});
