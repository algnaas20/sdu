import { describe, expect, it } from "vitest";

import { teamCatalog } from "../../../home/components/SaduDashboard/teamCatalog";
import { normalizeSearch } from "../../../shared/text/arabicText";

import { suggestCities } from "./saduCities";
import { countryOf, findCountries, findTeams } from "./teamSearch";

describe("team search", () => {
  it("has numeric ids, Arabic names and unique teams per country", () => {
    for (const country of teamCatalog) {
      const ids = country.teams.map((team) => team.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const team of country.teams) {
        expect(Number.isInteger(team.id) && team.id > 0).toBe(true);
        expect(/[\u0600-\u06ff]/.test(team.ar)).toBe(true);
      }
    }
  });

  it("suggests countries from the first letters, Arabic or English", () => {
    expect(findCountries("انج")[0].id).toBe("eng");
    expect(findCountries("اسب")[0].id).toBe("esp");
    expect(findCountries("Ital")[0].id).toBe("ita");
    expect(findCountries("").length).toBe(teamCatalog.length);
    expect(findCountries("زز")).toEqual([]);
  });

  it("suggests at most six teams of the chosen country, best match first", () => {
    expect(findTeams("eng", "").length).toBe(6);
    expect(findTeams("eng", "مان").map((team) => team.id)).toEqual(expect.arrayContaining([382, 360]));
    expect(findTeams("sa", "الاهلي")[0].id).toBe(8346);
    expect(findTeams("esp", "ريال م")[0].id).toBe(86);
    expect(findTeams("sa", "liverpool")).toEqual([]);
    expect(findTeams("eng", "liverpool")[0].id).toBe(364);
  });

  it("finds the country of a saved team", () => {
    expect(countryOf(929).id).toBe("sa");
    expect(countryOf(364).id).toBe("eng");
  });

  it("suggests known cities from the first letters", () => {
    expect(suggestCities("جد")[0]?.name).toBe("جدة");
    expect(suggestCities("الر")[0]).toBeNull();
    expect(suggestCities("dub")[0]?.name).toBe("دبي");
    expect(suggestCities("مكه")[0]?.name).toBe("مكة");
  });

  it("folds Arabic letter forms", () => {
    expect(normalizeSearch("الأهلي")).toBe(normalizeSearch("الاهلى"));
    expect(normalizeSearch("إنجلترا")).toBe(normalizeSearch("انجلترا"));
  });
});
