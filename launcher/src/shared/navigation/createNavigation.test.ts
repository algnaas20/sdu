import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { createNavigation, type Navigation, rowKey } from "./createNavigation";

const place = (key: string, top: number, left: number, inside?: string) => {
  const node = document.createElement("div");
  node.tabIndex = -1;
  if (inside !== undefined) {
    node.dataset.inside = inside;
  }
  Object.defineProperties(node, {
    offsetParent: { get: () => document.body },
    offsetTop: { get: () => top },
    offsetLeft: { get: () => left },
    offsetHeight: { get: () => 50 },
  });
  document.body.append(node);
  return [key, node] as const;
};
let navigation: Navigation;
beforeEach(() => {
  navigation = createNavigation(vi.fn());
  // A switch, a row with three choices, and one button at the other side.
  [
    place("switch", 0, 0),
    place(rowKey("where"), 100, 0),
    place("where:a", 100, 800, "where"),
    place("where:b", 100, 500, "where"),
    place("where:c", 100, 200, "where"),
    place("last", 200, 0),
  ].forEach(([key, node]) => navigation.register(key, node));
  navigation.reset("switch");
  navigation.focus();
});
afterEach(() => document.body.replaceChildren());

it("passes a row in one step, whichever of its choices is on", () => {
  navigation.move("down");
  expect(navigation.getSnapshot()).toBe(rowKey("where"));
  navigation.move("down");
  expect(navigation.getSnapshot()).toBe("last");
  navigation.move("up");
  navigation.move("up");
  expect(navigation.getSnapshot()).toBe("switch");
});

it("walks the choices only once he has gone in, and comes back onto the row", () => {
  navigation.enter("where", "where:b");
  navigation.move("left");
  expect(navigation.getSnapshot()).toBe("where:c");
  navigation.move("left");
  expect(navigation.getSnapshot()).toBe("where:c");
  expect(navigation.leave()).toBe(true);
  expect(navigation.getSnapshot()).toBe(rowKey("where"));
  expect(navigation.leave()).toBe(false);
});

it("takes a choice for its row when it is asked for from elsewhere", () => {
  navigation.select("where:a");
  expect(navigation.getSnapshot()).toBe(rowKey("where"));
  navigation.reset("where:c");
  navigation.focus();
  expect(navigation.getSnapshot()).toBe(rowKey("where"));
});
