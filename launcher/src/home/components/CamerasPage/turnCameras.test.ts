import { expect, it } from "vitest";

import { buttonsOf, type CamerasView, turnCameras } from "./turnCameras";

const START: CamerasView = { all: false, at: 0, line: 0 };
const press = (view: CamerasView, ...keys: string[]) =>
  keys.reduce<CamerasView | undefined>(
    (now, key) => now && turnCameras(now, { key, keyCode: key === "Escape" ? 10009 : 0 }, 2, []),
    view,
  );

it("comes nearer step by step and back to the whole picture", () => {
  const steps = [2, 3, 4, 6, 8, undefined];
  let view = press(START, "Enter");
  steps.forEach((times) => {
    view = view && press(view, "Enter");
    expect(view?.zoom?.times).toBe(times);
  });
});

it("offers a clearer picture only of a part, and only live", () => {
  const near: CamerasView = { ...START, zoom: { times: 4, x: 0.5, y: 0.5 } };
  expect(buttonsOf(START, 2)).not.toContain("clear");
  expect(buttonsOf(near, 2)).toContain("clear");
  expect(buttonsOf({ ...near, play: { channel: 3, kind: "motion", from: 1 } }, 2)).not.toContain("clear");
  expect(buttonsOf(near, 1)).not.toContain("all");
});

it("leaves the clearer picture with any key, and an arrow goes on from there", () => {
  const near = press(START, "Enter", "Enter", "Enter", "Enter");
  const clear = near && press(near, "ArrowLeft", "Enter");
  expect(clear).toMatchObject({ clear: true, bar: undefined, zoom: { times: 4, x: 0.5 } });
  expect(clear && press(clear, "Escape")).toMatchObject({ clear: false, zoom: { times: 4 } });
  const moved = clear && press(clear, "ArrowRight");
  expect(moved?.clear).toBe(false);
  expect(moved?.zoom?.x).toBeGreaterThan(0.5);
});
