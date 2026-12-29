import { expect, it } from "vitest";

import { createAbout } from "./about";
import { withZone, zoneOf } from "./zone";

const motion = (map: string) =>
  "<MotionDetection><enabled>true</enabled><Grid><rowGranularity>18</rowGranularity><columnGranularity>22</columnGranularity>" +
  `</Grid><MotionDetectionLayout><layout><gridMap>${map}</gridMap></layout></MotionDetectionLayout></MotionDetection>`;
const WHOLE = motion("fffffc".repeat(18));
const STREET = motion("000000".repeat(2) + "fffffc".repeat(16));

it("leaves out the far end at the top, keeps the street, and goes back", () => {
  expect(zoneOf(WHOLE)).toBe("whole");
  expect(withZone(WHOLE, "street")).toBe(STREET);
  expect(zoneOf(STREET)).toBe("street");
  expect(withZone(STREET, "whole")).toBe(WHOLE);
});

it("knows a part he drew himself, and a recorder without a grid", () => {
  expect(zoneOf(motion("0ff000".repeat(18)))).toBe("own");
  expect(zoneOf("<MotionDetection/>")).toBeUndefined();
  expect(withZone("<MotionDetection/>", "street")).toBe("<MotionDetection/>");
});

it("believes only what the recorder says afterwards", async () => {
  const recorder = (takes: boolean) => {
    let now = WHOLE;
    return createAbout((_path, method, body = "") => {
      now = method === "PUT" && takes ? body : now;
      return Promise.resolve({ status: 200, text: now });
    });
  };
  expect(await recorder(true).zone(3, "street")).toBe(true);
  expect(await recorder(false).zone(3, "street")).toBe(false);
  expect(await recorder(false).zone(3, "whole")).toBe(true);
});
