import { act, render } from "@testing-library/preact";
import { useState } from "preact/hooks";
import { afterEach, expect, test, vi } from "vitest";

import { DetailSheet } from "./DetailSheet";

vi.mock("../../../shared/turaif/GlassSurface/GlassSurface", () => ({ GlassSurface: () => null }));
afterEach(() => vi.restoreAllMocks());

let update: (value: string) => void = () => undefined;
/** The content cannot be drawn. */
let odd = false;
const Content = () => {
  const [value, setValue] = useState("forecast");
  update = setValue;
  if (odd || value === "odd") {
    throw new Error("odd answer");
  }
  return <p>{value}</p>;
};
const sheet = (open: boolean, onBroken = () => undefined as void) => (
  <DetailSheet
    open={open}
    kind={open ? "sadu-weather" : undefined}
    label=""
    origin={undefined}
    onBroken={onBroken}
    onClosed={() => undefined}
  >
    <Content />
  </DetailSheet>
);

test("a sheet whose content fails while it is open asks to be closed; nothing else is touched", () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const onBroken = vi.fn();
  const view = render(sheet(true, onBroken));
  expect(document.querySelector("[role=dialog]")?.textContent).toBe("forecast");
  void act(() => update("odd"));
  expect(onBroken).toHaveBeenCalledTimes(1);
  view.unmount();
});

test("a closed sheet leaves nothing on the page but its dim layer, however often it was open", () => {
  const view = render(sheet(false));
  const before = document.body.querySelectorAll("*").length;
  for (let times = 0; times < 5; times++) {
    view.rerender(sheet(true));
    expect(document.querySelectorAll("[role=dialog]")).toHaveLength(1);
    view.rerender(sheet(false));
  }
  expect(document.querySelectorAll("[role=dialog]")).toHaveLength(0);
  expect(document.body.querySelectorAll("*")).toHaveLength(before);
  view.unmount();
});

test("another sheet opened while a failed one still closes shows its own content", () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const Odd = () => {
    throw new Error("odd answer");
  };
  const view = render(
    <DetailSheet
      open
      kind="sadu-weather"
      label=""
      origin={undefined}
      onBroken={() => undefined}
      onClosed={() => undefined}
    >
      <Odd />
    </DetailSheet>,
  );
  view.rerender(
    <DetailSheet
      open
      kind="sadu-prayer"
      label=""
      origin={undefined}
      onBroken={() => undefined}
      onClosed={() => undefined}
    >
      <p data-prayers />
    </DetailSheet>,
  );
  expect(document.querySelector("[data-prayers]")).not.toBeNull();
  view.unmount();
});

test("the same sheet opened again while its failed one still closes is a new try", () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const weather = (open: boolean) => (
    <DetailSheet
      open={open}
      kind="sadu-weather"
      label=""
      origin={undefined}
      onBroken={() => undefined}
      onClosed={() => undefined}
    >
      <Content />
    </DetailSheet>
  );
  odd = true;
  const view = render(weather(true));
  expect(document.querySelector("[role=dialog]")?.textContent).toBe("");
  view.rerender(weather(false));
  odd = false;
  view.rerender(weather(true));
  expect(document.querySelector("[role=dialog]")?.textContent).toBe("forecast");
  view.unmount();
});
