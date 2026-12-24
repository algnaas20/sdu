import { describe, expect, it } from "vitest";

import { addWear, newWear, readWear, saveWear, wearUnder } from "./idleWear";
import { IDLE_MIN_STEP, idleStep, pickFreshPlace, pickIdlePlace, type Point } from "./useIdleDrift";

const sequence = (values: number[]) => {
  let index = 0;
  return () => values[index++ % values.length];
};

describe("pickIdlePlace", () => {
  it("keeps the card inside the room it is given", () => {
    for (let i = 0; i < 200; i++) {
      const point = pickIdlePlace({ x: 0, y: 0 }, { x: 500, y: 300 });
      expect(Math.abs(point.x)).toBeLessThanOrEqual(500);
      expect(Math.abs(point.y)).toBeLessThanOrEqual(300);
    }
  });

  it("moves far enough from the last place", () => {
    let at = { x: 0, y: 0 };
    for (let i = 0; i < 200; i++) {
      const next = pickIdlePlace(at, { x: 500, y: 300 });
      expect(Math.hypot(next.x - at.x, next.y - at.y)).toBeGreaterThanOrEqual(IDLE_MIN_STEP);
      at = next;
    }
  });

  it("returns the farthest try when the room is too small for the step", () => {
    const point = pickIdlePlace({ x: 0, y: 0 }, { x: 10, y: 10 }, sequence([0.5, 0.5, 1, 1]));
    expect(point).toEqual({ x: 10, y: 10 });
  });
  it("moves one pixel a step, always toward its next place, and arrives exactly", () => {
    const to = { x: 30, y: 40 };
    let at = { x: 0, y: 0 };
    let steps = 0;
    while (at.x !== to.x || at.y !== to.y) {
      const next = idleStep(at, to);
      expect(Math.hypot(next.x - at.x, next.y - at.y)).toBeLessThanOrEqual(1.0001);
      at = next;
      steps += 1;
    }
    expect(steps).toBe(50);
  });
});

describe("wear of the panel", () => {
  const screen = { width: 1920, height: 1080 };
  const seeded = () => {
    let seed = 7;
    return () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
  };
  /** One night of eight hours; returns how the most used part compares with the average one. */
  const night = (card: { width: number; height: number }, fresh: boolean) => {
    const random = seeded();
    const wear = newWear();
    const room = { x: (1920 - card.width) / 2 - 24, y: (1080 - card.height) / 2 - 24 };
    const boxAt = (place: Point) => ({
      ...card,
      x: (1920 - card.width) / 2 + place.x,
      y: (1080 - card.height) / 2 + place.y,
    });
    const next = (from: Point) =>
      fresh
        ? pickFreshPlace(from, room, (place) => wearUnder(wear, boxAt(place), screen), random)
        : pickIdlePlace(from, room, random);
    let at = next({ x: 0, y: 0 });
    let to = next(at);
    for (let second = 0; second < 8 * 3600; second += 4) {
      const distance = Math.hypot(to.x - at.x, to.y - at.y);
      at =
        distance <= 20 ? to : { x: at.x + ((to.x - at.x) / distance) * 20, y: at.y + ((to.y - at.y) / distance) * 20 };
      if (at === to) {
        to = next(at);
      }
      addWear(wear, boxAt(at), screen, 4);
    }
    return Math.max(...wear) / (8 * 3600);
  };

  it("no part of the panel stays lit for more than a third of the night", () => {
    const before = night({ width: 820, height: 420 }, false);
    const now = night({ width: 624, height: 318 }, true);
    expect(before).toBeGreaterThan(0.75);
    expect(now).toBeLessThan(0.34);
  });

  it("is kept from night to night, and a damaged note starts an even map", () => {
    const wear = newWear();
    addWear(wear, { x: 0, y: 0, width: 100, height: 100 }, screen, 60);
    saveWear(wear);
    expect(readWear()).toEqual(wear);
    localStorage.setItem("sdu.idle.wear.v1", "[1,2]");
    expect(readWear()).toEqual(newWear());
  });
});
