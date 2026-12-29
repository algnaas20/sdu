import { expect, it } from "vitest";

import { DAY_SECONDS, dayMoment, hourAt, LANDS, SKIES } from "./dayTimeline";

const film = Array.from({ length: DAY_SECONDS * 20 + 1 }, (_step, index) => index / 20);

it("goes through one whole day and never back", () => {
  expect(hourAt(0)).toBeCloseTo(4.4);
  expect(hourAt(DAY_SECONDS)).toBeCloseTo(23.4);
  film.slice(1).forEach((second, index) => expect(hourAt(second)).toBeGreaterThan(hourAt(film[index])));
});

it("the sun rises on the right, stands high at noon and sets on the left behind Turaif; then the moon comes up", () => {
  const [rise, noon, set] = [6.8, 11.93, 17].map((hour) => dayMoment(hour).sun);
  expect(rise.x).toBeGreaterThan(1500);
  expect(set.x).toBeLessThan(400);
  expect(noon.y).toBeLessThan(200);
  expect(rise.low).toBeGreaterThan(0.8);
  expect(noon.low).toBe(0);
  expect(dayMoment(12).moon.light).toBe(0);
  expect(dayMoment(22).sun.light).toBe(0);
  const [early, late] = [19, 23].map((hour) => dayMoment(hour).moon);
  expect(early.x).toBeGreaterThan(late.x);
  expect(early.y).toBeGreaterThan(late.y);
  expect(late.light).toBe(1);
  // The night before is still there when it begins.
  expect(dayMoment(4.4).moon.light).toBeGreaterThan(0);
});

it("nothing jumps between two frames of the film", () => {
  film.slice(1).forEach((second, index) => {
    const [before, now] = [dayMoment(hourAt(film[index])), dayMoment(hourAt(second))];
    expect(Math.abs(now.sun.light - before.sun.light)).toBeLessThan(0.2);
    expect(Math.abs(now.moon.light - before.moon.light)).toBeLessThan(0.35);
    expect(Math.abs(now.sun.y - before.sun.y)).toBeLessThan(40);
  });
});

it("a picture of the sky and of the land is always whole, and the new one lies over the old one", () => {
  film.forEach((second) => {
    const { land, sky } = dayMoment(hourAt(second));
    [land, sky].forEach((all) => {
      const whole = all.indexOf(1);
      expect(whole).toBeGreaterThanOrEqual(0);
      expect(all.slice(0, whole).every((strength) => strength === 0)).toBe(true);
    });
  });
  expect(dayMoment(4.4).sky[0]).toBe(1);
  expect(dayMoment(23).sky[SKIES.length - 1]).toBe(1);
  expect(dayMoment(23).land[LANDS.length - 1]).toBe(1);
});
