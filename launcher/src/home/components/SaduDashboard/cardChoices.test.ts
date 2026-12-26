import { describe, expect, it } from "vitest";

import { matchChoices, prayerChoices, weatherChoices } from "./cardChoices";

const pressed = (choices: ReturnType<typeof prayerChoices>, id: string) =>
  choices.find((choice) => choice.id === id)?.press;

describe("the settings on a card", () => {
  it("turns the prayer notice on, to Home alone, and off again", () => {
    const step = (saduPrayerAlerts: "all" | "except" | "home" | "off") =>
      pressed(prayerChoices({ saduAdhan: "haram", saduPrayerAlerts }, "الرياض"), "alerts");
    expect(step("off")).toEqual({ change: { saduPrayerAlerts: "all" } });
    expect(step("all")).toEqual({ change: { saduPrayerAlerts: "home" } });
    expect(step("home")).toEqual({ change: { saduPrayerAlerts: "off" } });
    // Chosen in the settings with its list of apps; here it can only be left.
    expect(step("except")).toEqual({ change: { saduPrayerAlerts: "off" } });
  });
  it("offers a voice only where there is a notice", () => {
    expect(pressed(prayerChoices({ saduAdhan: "quba", saduPrayerAlerts: "off" }, "الرياض"), "adhan")).toBeUndefined();
    expect(pressed(prayerChoices({ saduAdhan: "quba", saduPrayerAlerts: "all" }, "الرياض"), "adhan")).toEqual({
      change: { saduAdhan: "najdi" },
    });
  });
  it("leads to the row of the settings where something has to be searched", () => {
    expect(weatherChoices("الرياض")[0]).toMatchObject({
      value: { text: "الرياض" },
      press: { open: { category: "prayer", key: "sadu-city:change" } },
    });
    const teams = matchChoices({ saduTeams: [{ id: 929, ar: "الهلال", en: "Al Hilal" }] }, true);
    expect(teams.map(({ id }) => id)).toEqual(["team0", "more"]);
    expect(teams[0]).toMatchObject({ press: { open: { key: "sadu-team0:change" } }, value: { text: "الهلال" } });
  });
});
