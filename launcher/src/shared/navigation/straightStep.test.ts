import { describe, expect, it } from "vitest";

import { type Arrow, type Box, straightStep } from "./straightStep";

const box = (left: number, top: number, right: number, bottom: number): Box => ({ left, top, right, bottom });
/** Home on a TV with two cameras, as it was measured. */
const HOME = {
  gear: box(1772, 26, 1836, 90),
  maker: box(1583, 26, 1747, 90),
  weather: box(1457, 126, 1880, 282),
  match1: box(1465, 311, 1871, 431),
  match2: box(1465, 446, 1871, 566),
  camera1: box(935, 132, 1432, 411),
  camera2: box(432, 132, 929, 411),
  prayer: box(40, 126, 408, 572),
  app1: box(1361, 873, 1532, 969),
  app2: box(1167, 873, 1338, 969),
  app3: box(973, 873, 1145, 969),
  app4: box(780, 873, 951, 969),
  app5: box(586, 873, 757, 969),
  app6: box(392, 873, 563, 969),
};
type Place = keyof typeof HOME;
const NAMES = Object.keys(HOME) as Place[];
const to = (from: Place, arrow: Arrow, among: readonly Place[] = NAMES, aside = arrow === "down" || from.startsWith("app")) => {
  const others = among.filter((name) => name !== from);
  const found = straightStep(
    HOME[from],
    others.map((name) => HOME[name]),
    arrow,
    aside,
  );
  return found === undefined ? undefined : others[found];
};

describe("an arrow on Home", () => {
  it("goes straight down and up the column", () => {
    expect(["gear", "weather", "match1", "match2"].map((from) => to(from as Place, "down"))).toEqual([
      "weather",
      "match1",
      "match2",
      "app1",
    ]);
    expect(to("match2", "up")).toBe("match1");
    expect(to("match1", "up")).toBe("weather");
  });
  it("goes from a camera to the apps under it, and from an app to what stands above it", () => {
    expect(to("camera1", "down")).toBe("app2");
    expect(to("camera2", "down")).toBe("app5");
    expect(to("app2", "up")).toBe("camera1");
    expect(to("app5", "up")).toBe("camera2");
    expect(to("app1", "up")).toBe("match2");
  });
  it("stays on the line sideways", () => {
    expect(to("weather", "left")).toBe("camera1");
    expect(to("match1", "left")).toBe("camera1");
    expect(to("camera1", "left")).toBe("camera2");
    expect(to("camera2", "left")).toBe("prayer");
    expect(to("prayer", "right")).toBe("camera2");
    expect(to("camera1", "right")).toBe("weather");
    expect(to("app6", "left")).toBeUndefined();
    expect(to("app1", "right")).toBeUndefined();
    expect(to("maker", "left")).toBeUndefined();
  });
  it("does not leap across the screen where nothing stands above", () => {
    expect(to("prayer", "up")).toBeUndefined();
    expect(to("camera2", "up")).toBeUndefined();
  });
  it("finds the nearest card from the middle of the apps when the sky is empty", () => {
    const calm = NAMES.filter((name) => !name.startsWith("camera"));
    expect(to("app3", "up", calm)).toBe("match2");
    expect(to("app5", "up", calm)).toBe("prayer");
    expect(to("weather", "left", calm)).toBe("prayer");
    expect(to("prayer", "down", calm)).toBe("app6");
  });
});
