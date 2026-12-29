import { expect, test } from "vitest";

import type { SettingsSnapshot } from "../contracts/preferences";
import { QURAN_TILE } from "../shared/ownTiles/ownTiles";

import { rowWith, SADU_HOME_LIMIT } from "./saduApps";

const settings = (home: readonly string[] = ["a", "b"]) => ({ home, saduDockCustomized: true }) as SettingsSnapshot;

test("a button comes to the end of the row once, and leaves it", () => {
  expect(rowWith(settings(), QURAN_TILE, true, 2)).toEqual({ home: ["a", "b", QURAN_TILE], saduDockCustomized: true });
  expect(rowWith(settings([QURAN_TILE, "a"]), QURAN_TILE, true, 2)).toEqual({});
  expect(rowWith(settings([QURAN_TILE, "a"]), QURAN_TILE, false, 2)).toEqual({ home: ["a"], saduDockCustomized: true });
  expect(rowWith(settings(), QURAN_TILE, false, 2)).toEqual({});
});

test("a full row loses nothing to it", () => {
  expect(rowWith(settings(), QURAN_TILE, true, SADU_HOME_LIMIT)).toEqual({});
});
