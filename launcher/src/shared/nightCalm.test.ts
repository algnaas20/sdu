import { expect, test } from "vitest";

import { calmAt } from "./nightCalm";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const midnightOf = (at: number) => Math.floor(at / DAY) * DAY;
const fajrOf = (at: number) => midnightOf(at) + 5 * HOUR;
const look = (hour: number) => calmAt(100 * DAY + hour * HOUR, midnightOf, fajrOf);

test("quiet from ten in the evening until the dawn prayer, over midnight", () => {
  expect(look(3)).toEqual({ calm: true, until: 100 * DAY + 5 * HOUR });
  expect(look(5)).toEqual({ calm: false, until: 100 * DAY + 22 * HOUR });
  expect(look(21.9).calm).toBe(false);
  expect(look(22)).toEqual({ calm: true, until: 101 * DAY + 5 * HOUR });
});
