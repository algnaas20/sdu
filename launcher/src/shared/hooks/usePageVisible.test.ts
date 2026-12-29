import { act, renderHook } from "@testing-library/preact";
import { afterEach, expect, it, vi } from "vitest";

import { usePageVisible } from "./usePageVisible";

afterEach(() => vi.restoreAllMocks());

it("notices a page that came up before anybody listened, and follows it afterwards", () => {
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValueOnce(true).mockReturnValue(false);
  const { result } = renderHook(() => usePageVisible());
  expect(result.current).toBe(true);
  hidden.mockReturnValue(true);
  void act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(result.current).toBe(false);
});
