import { act, render } from "@testing-library/preact";
import { useEffect } from "preact/hooks";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { homeBroken, Safe } from "./Safe";

let fails: "" | "drawing" | "effect" = "";
const wait = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const Cards = () => {
  if (fails === "drawing") {
    throw new Error("odd answer");
  }
  useEffect(() => {
    if (fails === "effect") {
      throw new Error("odd answer");
    }
  }, []);
  return <p data-cards />;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  fails = "";
  vi.restoreAllMocks();
  vi.useRealTimers();
});

test("cards that cannot be drawn are reported as long as they fail, and come back by themselves", async () => {
  fails = "drawing";
  localStorage.setItem("sdu.matches.v1", "{}");
  const onBroken = vi.fn();
  const view = render(
    <Safe onBroken={onBroken}>
      <Cards />
    </Safe>,
  );
  expect(view.container.querySelector("[data-cards]")).toBeNull();
  expect(homeBroken()).toBe(true);
  expect(onBroken).toHaveBeenCalled();
  expect(localStorage.getItem("sdu.matches.v1")).toBeNull();
  // Tried at once, then a minute later: between them the start of a new release must not be confirmed.
  await wait(10);
  await wait(30000);
  expect(homeBroken()).toBe(true);
  fails = "";
  await wait(31000);
  expect(view.container.querySelector("[data-cards]")).not.toBeNull();
  // They might fail again in a moment: only cards that stand are well.
  expect(homeBroken()).toBe(true);
  await wait(15000);
  expect(homeBroken()).toBe(false);
  view.unmount();
});

test("one odd answer kept from before costs nothing: the second try stands", async () => {
  fails = "effect";
  const view = render(
    <Safe onBroken={() => (fails = "")}>
      <Cards />
    </Safe>,
  );
  await wait(100);
  expect(view.container.querySelector("[data-cards]")).not.toBeNull();
  await wait(15000);
  expect(homeBroken()).toBe(false);
  view.unmount();
});
