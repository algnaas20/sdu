import type { SaduTeam, SettingsService, SettingsSnapshot, WeatherLocation } from "../../contracts/preferences";
import { cityIn } from "../../home/components/SaduDashboard/dashboardData";
import { teamCatalog } from "../../home/components/SaduDashboard/teamCatalog";
import { TEAM_KEYS } from "../../home/components/SaduDashboard/teamKeys";
import { DEFAULT_SETTINGS } from "../../services/preferences/defaults";
import { saduCities } from "../../settings/sections/home/saduCities";
import type { Translate } from "../../shared/i18n/createTranslations";
import { LIGHT, partsOff } from "../../shared/lighten/parts";
import { SOUND_KEY } from "../../shared/navigationSound/createNavigationSound";
import { SOUND_CHOICES } from "../../shared/navigationSound/tones";
import { openCard, openSettingsAt } from "../../shared/settingsAt";

import type { Answer } from "./Question";

type Change = Parameters<SettingsService["update"]>[0];

export interface FirstAnswer extends Answer {
  /** Done as soon as everything is asked. */
  readonly act?: () => void;
  readonly change: Change;
  /** What he wants is not on the list: where it is chosen, once everything is asked. */
  readonly then?: () => void;
}
export interface FirstQuestion {
  readonly about: string;
  readonly answers: readonly FirstAnswer[];
  readonly foot: string;
  readonly id: "city" | "ready" | "sound" | "team";
  readonly title: string;
}

const RIYADH = "Asia/Riyadh";
const NEAR = ["جدة", "مكة", "الدمام"];
/** The four that most of the country follows; every other one is a search away. */
const TEAMS = [929, 817, 2276, 8346];

const cityAnswers = (t: Translate, language: string, zone: string): FirstAnswer[] => {
  // Abroad the city of his own time stands first.
  const here = zone === RIYADH ? undefined : saduCities.find((city) => city.timezone === zone);
  const answer = (city: WeatherLocation | null, hint?: string): FirstAnswer => ({
    change: { saduCity: city },
    hint,
    key: "first-city:" + (city?.name ?? "riyadh"),
    name: city ? cityIn(language, city.name) : t("sadu.riyadh"),
  });
  const known = NEAR.map((name) => saduCities.find((city) => city.name === name)).filter((city) => city !== undefined);
  return [
    ...(here ? [answer(here, t("first.sameTime"))] : []),
    answer(null, zone === RIYADH ? t("first.sameTime") : undefined),
    ...known.map((city) => answer(city)),
    {
      change: {},
      hint: t("first.byName"),
      key: "first-city:other",
      name: t("first.otherCity"),
      then: () => openSettingsAt({ category: "home", key: "sadu-city:change" }),
    },
  ];
};

const teamAnswers = (t: Translate, language: string): FirstAnswer[] => {
  const teams = teamCatalog.find((country) => country.id === "sa")?.teams ?? [];
  const known = TEAMS.map((id) => teams.find((team) => team.id === id)).filter((team) => team !== undefined);
  const answer = (team: SaduTeam): FirstAnswer => ({
    change: { saduShowMatches: true, saduTeams: [team] },
    key: "first-team:" + team.id,
    name: language === "ar" ? team.ar : team.en,
  });
  return [
    ...known.map(({ ar, en, id }) => answer({ ar, en, id })),
    {
      change: {},
      hint: t("first.byName"),
      key: "first-team:other",
      name: t("first.otherTeam"),
      then: () => openCard(TEAM_KEYS[0]),
    },
    {
      change: { saduShowMatches: false },
      hint: t("first.noTeamHint"),
      key: "first-team:none",
      name: t("first.noTeam"),
    },
  ];
};

const cityQuestion = (t: Translate, language: string, zone: string, foot: string): FirstQuestion => ({
  about: t("first.about"),
  answers: cityAnswers(t, language, zone),
  foot,
  id: "city",
  title: t("first.title"),
});
const teamQuestion = (t: Translate, language: string, foot: string): FirstQuestion => ({
  about: t("first.teamHint"),
  answers: teamAnswers(t, language),
  foot,
  id: "team",
  title: t("first.team"),
});

const SOUNDS = {
  crystal: { name: "sadu.soundCrystal", about: "sadu.soundCrystalHint" },
  harp: { name: "sadu.soundHarp", about: "sadu.soundHarpHint" },
  off: { name: "sadu.soundOff", about: "sadu.soundOffHint" },
  pearl: { name: "sadu.soundPearl", about: "sadu.soundPearlHint" },
  star: { name: "sadu.soundStar", about: "sadu.soundStarHint" },
} as const;

/** Each sound is heard as soon as the remote stands on it. */
const soundQuestion = (t: Translate): FirstQuestion => ({
  about: t("sadu.soundAskHint"),
  answers: SOUND_CHOICES.map((sound) => ({
    change: { saduSound: sound },
    hint: t(SOUNDS[sound].about),
    key: SOUND_KEY + ":" + sound,
    name: t(SOUNDS[sound].name),
  })),
  foot: t("sadu.soundAskLater"),
  id: "sound",
  title: t("sadu.soundAsk"),
});

const NEW = "samhan.new-tv";
/**
 * True on a TV that had kept nothing of him when it first started, until he has answered: Back or a restart asks him again.
 * Whoever comes with an update is never new, for his city and his teams are his own.
 */
export const isNewTv = (storage: Pick<Storage, "getItem" | "setItem">, settingsKey: string) => {
  try {
    if (storage.getItem(settingsKey) === null) {
      storage.setItem(NEW, "1");
      return true;
    }
    return storage.getItem(NEW) === "1";
  } catch {
    return false;
  }
};

/** SDU sets the TV up itself, so that whoever installed it need not (shared/lighten). */
export interface Ready {
  /** The TV shows a question of its own first. */
  readonly asks: boolean;
  /** Does what he chose. */
  go(): void;
  /** SDU is not yet what the TV starts with: that comes with his yes. */
  readonly home: boolean;
  /** He will do it from the gear. */
  later(): void;
  /** What the first answer turns off beside ads, as he knows it. */
  readonly names: readonly string[];
}
/** The same at the first start and from the gear. What he turned on by name stays on whatever he answers. */
export const readyQuestion = (
  t: Translate,
  { asks, go, home, later, names }: Ready,
  saduParts: SettingsSnapshot["saduParts"],
): FirstQuestion => ({
  about: [
    ...(home ? [t("first.readyHint")] : []),
    ...(names.length ? [t("first.readyNames", { names: names.join(t("first.readyAnd")) })] : []),
    ...(asks ? [t("first.readyAllow")] : []),
  ].join(" "),
  answers: [
    ...(names.length
      ? [
          {
            act: go,
            change: { saduParts: { ...partsOff(LIGHT), ...saduParts, ads: false } },
            hint: t("first.readyAllHint"),
            key: "first-ready:all",
            name: t("first.readyAll"),
          },
        ]
      : []),
    {
      act: go,
      change: { saduParts: { ...saduParts, ads: false } },
      hint: t("first.readySomeHint"),
      key: "first-ready:some",
      name: t("first.readySome"),
    },
    {
      act: later,
      // Asked, and nothing decided: he is not asked at every start.
      change: { saduParts: saduParts ?? {} },
      hint: t("first.readyLaterHint"),
      key: "first-ready:later",
      name: t("first.readyLater"),
    },
  ],
  foot: t("first.readyFoot"),
  id: "ready",
  title: t(home ? "first.ready" : "parts.ask"),
});

/** Nobody has chosen a team on this TV, nor taken teams from another one: the two it begins with stand there. */
const teamsAsGiven = ({ saduTeams }: SettingsSnapshot) =>
  saduTeams.map(({ id }) => id).join() === DEFAULT_SETTINGS.saduTeams.map(({ id }) => id).join();

/**
 * What is asked at the first start, once: nothing where he has answered already, the sound alone where he came to it with an
 * update, and on a new TV where he lives and whom he follows as well, instead of taking Riyadh and two teams for granted.
 * What he has chosen by himself meanwhile, or taken from another TV, is never asked.
 */
export const firstQuestions = (
  settings: SettingsSnapshot,
  {
    fresh,
    language,
    ready,
    translate: t,
    zone,
  }: { fresh: boolean; language: string; ready?: Ready; translate: Translate; zone: string },
): FirstQuestion[] => {
  // Also for one who answered the others before SDU could do this.
  const last = fresh && ready && settings.saduParts === null ? [readyQuestion(t, ready, settings.saduParts)] : [];
  if (settings.saduSound !== null) {
    return last;
  }
  const city = fresh && settings.saduCity === null;
  const team = fresh && teamsAsGiven(settings);
  if (!city || !team) {
    return [
      ...(city ? [cityQuestion(t, language, zone, t("first.later"))] : []),
      ...(team ? [teamQuestion(t, language, t("first.later"))] : []),
      soundQuestion(t),
      ...last,
    ];
  }
  const all = 3 + last.length;
  return [
    cityQuestion(t, language, zone, t("first.step1", { all })),
    teamQuestion(t, language, t("first.step2", { all })),
    { ...soundQuestion(t), foot: t("first.step3", { all, step: 3 }) },
    ...last,
  ];
};
