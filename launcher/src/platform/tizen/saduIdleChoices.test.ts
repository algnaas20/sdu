import { describe, expect, it } from "vitest";

import { parseSaduIdleChoices, shellQuote } from "./saduIdleChoices";

describe("Sadu idle choices", () => {
  it("reads the teams, city and clock that Home wrote", () => {
    const choices = parseSaduIdleChoices(
      JSON.stringify({
        city: { name: "جدة", latitude: 21.5, longitude: 39.2, timezone: "Asia/Riyadh" },
        teams: [
          { id: 2365, ar: "الاتحاد", en: "Al Ittihad" },
          { id: 817, ar: "النصر", en: "Al Nassr" },
        ],
        timeFormat: "24",
        language: "en",
      }),
    );
    expect(choices?.language).toBe("en");
    expect(choices?.city?.name).toBe("جدة");
    expect(choices?.teams[0].ar).toBe("الاتحاد");
    expect(choices?.timeFormat).toBe("24");
  });

  it("falls back to the default teams and a 12-hour clock for a damaged file", () => {
    expect(parseSaduIdleChoices("")).toBeUndefined();
    expect(parseSaduIdleChoices("{not json")).toBeUndefined();
    const choices = parseSaduIdleChoices(JSON.stringify({ teams: [{ id: "x" }], timeFormat: "soon" }));
    expect(choices?.teams.map((team) => team.id)).toEqual([929, 817]);
    expect(choices?.city).toBeNull();
    expect(choices?.timeFormat).toBe("12");
    expect(choices?.language).toBe("ar");
  });

  it("keeps quotes inside a name as plain text for the shell", () => {
    expect(shellQuote("O'Neil $HOME")).toBe("'O'\\''Neil $HOME'");
  });
});
