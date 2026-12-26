import { act, renderHook } from "@testing-library/preact";
import { expect, it, vi } from "vitest";

import { createStore } from "../../../shared/state/createStore";

import { usePickerEditor } from "./usePickerEditor";

const drawer = createStore({ category: "prayer", expanded: true });
const navigation = { focus: vi.fn(), select: vi.fn() };
vi.mock("../../hooks/useSettingsEnvironment", () => ({ useSettingsEnvironment: () => ({ drawer, navigation }) }));
vi.mock("../../../shared/input/useInputScope", () => ({ useInputScope: () => null }));

it("opens in whichever section its field stands", () => {
  for (const category of ["prayer", "matches"]) {
    drawer.set({ category, expanded: true });
    const { result, unmount } = renderHook(() => usePickerEditor("sadu-city", true));
    void act(() => result.current.toggle("sadu-city:query"));
    expect(result.current.editing).toBe(true);
    expect(navigation.select).toHaveBeenLastCalledWith("sadu-city:query");
    unmount();
  }
});

it("closes with the drawer, and never opens in a section that is not shown", () => {
  drawer.set({ category: "prayer", expanded: true });
  const { result, rerender } = renderHook(({ active }) => usePickerEditor("sadu-city", active), {
    initialProps: { active: true },
  });
  void act(() => result.current.toggle("sadu-city:query"));
  rerender({ active: false });
  expect(result.current.editing).toBe(false);
});
