import { afterEach, expect, test, vi } from "vitest";

import { createNavigation } from "./createNavigation";

afterEach(() => document.body.replaceChildren());

test("only measures controls inside the active navigation scope", () => {
  const scope = document.createElement("div");
  const visible = document.createElement("div");
  const inactive = document.createElement("div");
  scope.append(visible);
  document.body.append(scope, inactive);
  Object.defineProperty(visible, "offsetParent", { get: () => scope });
  Object.defineProperty(visible, "offsetHeight", { get: () => 40 });
  const inactiveLayout = vi.fn(() => {
    throw new Error("Inactive pane forced layout");
  });
  Object.defineProperty(inactive, "offsetParent", { get: inactiveLayout });
  const focus = vi.fn();
  const navigation = createNavigation(focus);
  navigation.register("visible", visible);
  navigation.register("inactive", inactive);
  navigation.setScope?.(scope);
  navigation.reset("visible");
  navigation.focus();
  expect(navigation.getSnapshot()).toBe("visible");
  expect(focus).toHaveBeenCalledWith(visible);
  expect(inactiveLayout).not.toHaveBeenCalled();
});

test("keeps rows apart while the scoped panel is still scaled in", () => {
  // Settings drop out of the gear at a fifth of their size: screen boxes are small but offsetHeight is not.
  const scope = document.createElement("div");
  const items = [0, 1, 2].map(() => document.createElement("div"));
  scope.append(...items);
  document.body.append(scope);
  items.forEach((item, index) => {
    Object.defineProperty(item, "offsetParent", { get: () => scope });
    Object.defineProperty(item, "offsetHeight", { get: () => 89 });
    const top = 100 + index * 19;
    vi.spyOn(item, "getBoundingClientRect").mockReturnValue({ top, bottom: top + 18, left: 0, right: 77 } as DOMRect);
  });
  const navigation = createNavigation(vi.fn());
  items.forEach((item, index) => navigation.register("item" + index, item));
  navigation.setScope?.(scope);
  navigation.reset("item0");
  navigation.move("down");
  expect(navigation.getSnapshot()).toBe("item1");
});
