import { describe, expect, test } from "vitest";

import { firstKey, formsOf, KEYBOARD_COLUMNS, keysOf, nameOf, rubOut, stepFrom } from "./keyboardModel";

const arabic = { language: "ar", signs: false, capital: false } as const;
const latin = { ...arabic, language: "en" } as const;
const signs = { ...arabic, signs: true } as const;

describe("the keyboard", () => {
  test("has the figures above the letters in every layer, and rows of one width", () => {
    for (const layer of [arabic, latin, signs]) {
      const keys = keysOf(layer);
      expect(
        keys
          .filter((key) => key.row === 0)
          .map((key) => key.says)
          .join(""),
      ).toBe("1234567890del");
      for (const row of [0, 1, 2, 3, 4]) {
        const width = keys.filter((key) => key.row === row).reduce((sum, key) => sum + key.wide, 0);
        expect(width).toBeCloseTo(KEYBOARD_COLUMNS);
      }
      expect(new Set(keys.map((key) => key.id)).size).toBe(keys.length);
    }
  });

  test("goes round the end of a row and to the nearest key above or below", () => {
    const keys = keysOf(arabic);
    const alef = firstKey(keys, arabic);
    expect(alef.says).toBe("ا");
    expect(stepFrom(keys, alef, "up").says).toBe("غ");
    expect(stepFrom(keys, alef, "left").says).toBe("ل");
    const last = keys.find((key) => key.says === "ط")!;
    expect(stepFrom(keys, last, "right").says).toBe("ش");
    const one = keys.find((key) => key.says === "1")!;
    expect(stepFrom(keys, one, "up")).toBe(one);
    expect(stepFrom(keys, one, "left").says).toBe("del");
    const done = keys.find((key) => key.says === "done")!;
    expect(stepFrom(keys, done, "down")).toBe(done);
  });

  test("offers the forms of a letter on a long press", () => {
    expect(formsOf("ا", false)).toEqual(["أ", "إ", "آ", "ء"]);
    expect(formsOf("b", false)).toEqual(["B"]);
    expect(formsOf("5", false)).toEqual([]);
    expect(formsOf("space", false)).toEqual([]);
  });

  test("names its keys in the language that is written", () => {
    expect(nameOf("done", arabic, "search")).toBe("ابحث");
    expect(nameOf("language", latin, "done")).toBe("عربي");
    expect(nameOf("a", { ...latin, capital: true }, "done")).toBe("A");
  });

  test("rubs out a letter, and a word when held", () => {
    expect(rubOut("قهوة")).toBe("قهو");
    expect(rubOut("شباب البومب ", true)).toBe("شباب ");
    expect(rubOut("")).toBe("");
  });
});
