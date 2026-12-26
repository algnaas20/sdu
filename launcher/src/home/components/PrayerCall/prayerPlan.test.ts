import { describe, expect, it } from "vitest";

import type { Alerts } from "../../../shared/alerts";
import { ADHANS, adhanSound, dueMoment, LATE_MS, PLAN_DAYS, prayerPlan } from "../../../shared/prayer/prayerCall";
import { createPrayer, RIYADH } from "../SaduDashboard/prayer";

const prayer = createPrayer(RIYADH);
const WORDS = { stop: "s", title: ["t"].join("") };
const NOON = Date.UTC(2026, 11, 26, 9);
const plan = (alerts: Alerts, now = NOON) =>
  prayerPlan(now, {
    adhan: "haram" as const,
    alerts,
    except: { emby: true, youtube: false },
    nameOf: ({ mosque, muezzin }) => muezzin + " " + mosque,
    formatTime: (at) => new Date(at).toISOString().slice(11, 16),
    prayersOf: (day) => prayer.day(...prayer.today(day)),
    words: WORDS,
  });

describe("the plan of the prayer calls", () => {
  it("holds two weeks of prayers, no sunrise and nothing that is past", () => {
    const { moments } = plan("all");
    expect(moments.length).toBeGreaterThan(PLAN_DAYS * 5 - 5);
    expect(moments.every(({ at }, index) => at > NOON - LATE_MS && (!index || at > moments[index - 1].at))).toBe(true);
    expect(moments.filter(({ fajr }) => fajr)).toHaveLength(PLAN_DAYS - 1);
    expect(moments.some(({ name }) => name === "الشروق")).toBe(false);
  });
  it("names the apps he left out", () => {
    expect(plan("except").except).toEqual(["emby"]);
  });
  it("has no sound where he wants none", () => {
    expect([adhanSound("none", false), adhanSound("none", true)]).toEqual([undefined, undefined]);
  });
  it("says who calls, at dawn as well", () => {
    expect([plan("all").usual?.by, plan("all").fajr?.by]).toEqual(["mulla haram", "mulla haram"]);
  });
  it("holds nothing while it is switched off", () => {
    expect(plan("off").moments).toEqual([]);
  });
  it("calls once, at its minute, and not after the TV slept through it", () => {
    const { moments } = plan("home");
    const [first] = moments;
    expect(dueMoment(moments, first.at - 1, 0)).toBeUndefined();
    expect(dueMoment(moments, first.at + 500, 0)).toBe(first);
    expect(dueMoment(moments, first.at + 800, first.at)).toBeUndefined();
    expect(dueMoment(moments, first.at + LATE_MS, 0)).toBeUndefined();
  });
  it("has a file for every voice and another one for its dawn", () => {
    ADHANS.filter((adhan) => adhan !== "none").forEach((adhan) => {
      expect(adhanSound(adhan, false)?.url).toMatch(/^https:\/\/archive\.org\/download\/[^ ]+\.mp3$/);
      expect(adhanSound(adhan, true)?.url).toMatch(/Fajr/);
    });
  });
});
