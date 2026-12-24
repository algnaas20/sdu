import type { SaduTeam } from "../../../contracts/preferences";
import { type CatalogCountry, teamCatalog } from "../../../home/components/SaduDashboard/teamCatalog";
import { normalizeSearch } from "../../../shared/text/arabicText";

const collator = new Intl.Collator("ar");
const SUGGESTIONS = 6;

const matches = (query: string, ...names: string[]) => {
  const text = normalizeSearch(query);
  return !text || names.some((name) => normalizeSearch(name).includes(text));
};
// Names that start with the typed text come first, then names that contain it.
const startsFirst = (query: string, name: string) => (normalizeSearch(name).startsWith(normalizeSearch(query)) ? 0 : 1);

/** Countries suggested while the owner types (Arabic or English), best match first. */
const national = (country: CatalogCountry) => country.id.startsWith("nt-");
// A country typed by name also offers the group its national team is in.
export const findCountries = (query: string): CatalogCountry[] =>
  teamCatalog
    .filter(
      (country) =>
        matches(query, country.ar, country.en) ||
        (national(country) && country.teams.some((team) => startsFirst(query, team.ar) === 0)),
    )
    .sort((first, second) => startsFirst(query, first.ar) - startsFirst(query, second.ar));

/** The country list a team belongs to (first one when it is in two lists). */
export const countryOf = (teamId: number) =>
  teamCatalog.find((country) => country.teams.some((team) => team.id === teamId)) ?? teamCatalog[0];

/** Teams of one country suggested while the owner types, at most six, best match first then by Arabic name. */
export const findTeams = (countryId: string, query: string, limit = SUGGESTIONS): SaduTeam[] => {
  const country = teamCatalog.find((entry) => entry.id === countryId);
  if (!country) {
    return [];
  }
  return country.teams
    .filter((team) => matches(query, team.ar, team.en))
    .sort(
      (first, second) =>
        startsFirst(query, first.ar) - startsFirst(query, second.ar) || collator.compare(first.ar, second.ar),
    )
    .slice(0, limit)
    .map((team) => ({ id: team.id, ar: team.ar, en: team.en }));
};
