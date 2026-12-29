import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { launcherConfig } from "../../launcherConfig";
import { createNavigation } from "../../shared/navigation/createNavigation";

import { walkRows } from "./walkRows";

const { KEY } = launcherConfig;
const HIGH = 60;

/** Three rows under each other, of which the second holds two choices. */
const rows = () => {
  const stops = createNavigation((node) => node.focus());
  const stand = (key: string, top: number, left: number, data: Record<string, string> = {}) => {
    const node = document.createElement("button");
    Object.assign(node.dataset, { key, ...data });
    Object.defineProperties(node, {
      offsetHeight: { get: () => HIGH },
      offsetLeft: { get: () => left },
      offsetParent: { get: () => document.body },
      offsetTop: { get: () => top },
    });
    document.body.append(node);
    stops.register(key, node);
    return node;
  };
  stand("first", 0, 0);
  stand("row:two", HIGH, 0, { rowOf: "two" });
  stand("two:right", HIGH, 100, { inside: "two" });
  stand("two:left", HIGH, 0, { inside: "two" });
  const last = stand("last", 2 * HIGH, 0);
  stops.reset("first");
  stops.focus();
  const leave = vi.fn();
  const press = (code: number) => walkRows(stops, KEY, code, { preventDefault: () => undefined }, leave);
  return { last, leave, press, stops };
};

beforeEach(() => {
  document.documentElement.dir = "rtl";
});
afterEach(() => {
  document.documentElement.dir = "";
  document.body.replaceChildren();
});

test("Up from the first row, a step out of a row and Back lead out, each by its name", () => {
  const { leave, press } = rows();
  press(KEY.UP);
  expect(leave).toHaveBeenLastCalledWith("up");
  press(KEY.RIGHT);
  expect(leave).toHaveBeenLastCalledWith("side");
  press(KEY.BACK);
  expect(leave).toHaveBeenLastCalledWith("back");
  expect(leave).toHaveBeenCalledTimes(3);
});

test("Back from among the choices of a row leads onto the row first", () => {
  const { leave, press, stops } = rows();
  press(KEY.DOWN);
  expect(stops.getSnapshot()).toBe("row:two");
  press(KEY.LEFT);
  expect(stops.getSnapshot()).toBe("two:right");
  press(KEY.BACK);
  expect(stops.getSnapshot()).toBe("row:two");
  expect(leave).not.toHaveBeenCalled();
});

test("OK presses the row, and the last one is the end of the way down", () => {
  const { last, leave, press, stops } = rows();
  const pressed = vi.fn();
  last.addEventListener("click", pressed);
  press(KEY.DOWN);
  press(KEY.DOWN);
  press(KEY.DOWN);
  expect(stops.getSnapshot()).toBe("last");
  press(KEY.ENTER);
  expect(pressed).toHaveBeenCalledOnce();
  expect(leave).not.toHaveBeenCalled();
});
