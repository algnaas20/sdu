import type { SettingsPreferences, SettingsSnapshot } from "../../../contracts/preferences";
import type { MessageKey } from "../../../shared/i18n/catalogues";
import { adhanKeys } from "../../../shared/prayer/adhanName";
import { type Adhan, ADHANS, adhanSound } from "../../../shared/prayer/prayerCall";
import type { SettingsPlace } from "../../../shared/settingsAt";

/** One setting on the card it belongs to: what it stands on, and what OK does. */
export interface CardChoice {
  readonly id: string;
  readonly press: { readonly change: Partial<SettingsPreferences> } | { readonly open: SettingsPlace };
  readonly title: MessageKey;
  /** Words of the catalogue, or a name of its own; nothing for a way to more. */
  readonly value?: { readonly keys: readonly MessageKey[] } | { readonly text: string };
}

const next = <T>(all: readonly T[], now: T) => all[(all.indexOf(now) + 1) % all.length];
// The apps he leaves out are chosen from a list, and that is in the settings.
const PLACES = ["off", "all", "home"] as const;
const voiceKeys = (adhan: Adhan): readonly MessageKey[] => {
  const sound = adhanSound(adhan, false);
  return sound ? adhanKeys(sound) : ["prayer.adhanNone"];
};

const cityChoice = (city: string): CardChoice => ({
  id: "city",
  title: "sadu.city",
  value: { text: city },
  press: { open: { category: "prayer", key: "sadu-city:change" } },
});

export const prayerChoices = (
  { saduAdhan, saduPrayerAlerts }: Pick<SettingsSnapshot, "saduAdhan" | "saduPrayerAlerts">,
  city: string,
): CardChoice[] => [
  {
    id: "alerts",
    title: "prayer.alerts",
    value: { keys: [`alerts.${saduPrayerAlerts}`] },
    press: { change: { saduPrayerAlerts: next(PLACES as readonly SettingsSnapshot["saduPrayerAlerts"][], saduPrayerAlerts) } },
  },
  ...(saduPrayerAlerts === "off"
    ? []
    : [
        {
          id: "adhan",
          title: "prayer.adhan" as const,
          value: { keys: voiceKeys(saduAdhan) },
          press: { change: { saduAdhan: next(ADHANS, saduAdhan) } },
        },
      ]),
  cityChoice(city),
  { id: "more", title: "card.more", press: { open: { category: "prayer", key: "prayer-alerts:" + saduPrayerAlerts } } },
];

export const weatherChoices = (city: string): CardChoice[] => [cityChoice(city)];

export const matchChoices = (
  { saduTeams }: Pick<SettingsSnapshot, "saduTeams">,
  arabic: boolean,
): CardChoice[] => [
  ...saduTeams.map((team, slot) => ({
    id: "team" + slot,
    title: (["sadu.team1", "sadu.team2", "sadu.team3", "sadu.team4"] as const)[slot],
    value: { text: arabic ? team.ar : team.en },
    press: { open: { category: "matches" as const, key: `sadu-team${slot}:change` } },
  })),
  { id: "more", title: "sadu.teamCount", press: { open: { category: "matches", key: "sadu-team-count:" + saduTeams.length } } },
];
