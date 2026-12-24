import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { hijriOn, monthsToAsk, refreshHijri, setHijriRule } from "./hijri";

const day = (text: string) => Date.parse(text + "T00:00:00Z") / 86400000;
const on = (text: string) => {
  const { day: number, month, year } = hijriOn(day(text));
  return [number, month, year].join("/");
};

beforeEach(() => {
  localStorage.clear();
  setHijriRule({ announced: {}, shift: 0 });
});
afterEach(() => {
  vi.unstubAllGlobals();
  setHijriRule({ announced: {}, shift: 0 });
});

describe("the Hijri date of Saudi Arabia", () => {
  it("is Umm al-Qura until the court says otherwise", () => {
    expect(on("2026-12-24")).toBe("15/7/1448");
    expect(on("2027-02-08")).toBe("1/9/1448");
  });
  it("follows a month announced a day later: the old month has its thirtieth day", () => {
    setHijriRule({ announced: { "1443-1": 1 } });
    expect(["2021-08-08", "2021-08-09", "2021-08-10", "2021-08-11"].map(on)).toEqual([
      "29/12/1442",
      "30/12/1442",
      "1/1/1443",
      "2/1/1443",
    ]);
    // The next month keeps its own start.
    expect(on("2021-09-08")).toBe("1/2/1443");
  });
  it("follows a month announced a day earlier", () => {
    setHijriRule({ announced: { "1448-9": -1 } });
    expect(["2027-02-06", "2027-02-07", "2027-02-08"].map(on)).toEqual(["29/8/1448", "1/9/1448", "2/9/1448"]);
  });
  it("gives way to the owner's own correction", () => {
    setHijriRule({ announced: { "1448-9": 1 }, shift: -1 });
    expect(on("2026-12-24")).toBe("14/7/1448");
  });
  it("asks only round the four announced months", () => {
    expect(monthsToAsk(Date.parse("2026-12-24T17:00:00Z"))).toHaveLength(0);
    expect(monthsToAsk(Date.parse("2027-02-07T17:00:00Z")).map(({ month }) => month)).toEqual([9]);
  });
  it("reads the announcement as AlAdhan writes it: only the announced day is changed", async () => {
    // Its real answers for Muharram 1443: the calendar said 9 August 2021, the court 10 August.
    const answers: Record<string, [string, number]> = { "10-08-2021": ["01", 1], "08-08-2021": ["29", 12] };
    const asked: string[] = [];
    vi.stubGlobal("fetch", (url: string) => {
      const date = url.split("/gToH/")[1].split("?")[0];
      asked.push(date);
      const [number, month] = answers[date];
      return Promise.resolve(
        new Response(JSON.stringify({ data: { hijri: { day: number, month: { number: month } } } })),
      );
    });
    const evening = Date.parse("2021-08-09T19:00:00Z");
    expect(await refreshHijri(evening)).toBe(true);
    expect(on("2021-08-10")).toBe("1/1/1443");
    expect(asked).toEqual(["10-08-2021"]);
    // Not again within the hour, and not at all once the month is under way.
    await refreshHijri(evening + 60000);
    expect(asked).toHaveLength(1);
  });
  it("keeps the calendar when nobody answers", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    await expect(refreshHijri(Date.parse("2027-02-07T19:00:00Z"))).rejects.toThrow();
    expect(on("2027-02-08")).toBe("1/9/1448");
  });
});
