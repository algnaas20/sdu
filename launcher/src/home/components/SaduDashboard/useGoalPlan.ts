import { useEffect } from "preact/hooks";

import type { SettingsSnapshot } from "../../../contracts/preferences";
import { BOARD, type GoalPlan } from "../../../shared/goals/goals";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { tvSystem } from "../../../shared/tvSystem";

import { type Match, matchTeams } from "./dashboardData";
import { boardOf } from "./matchFeed";
import { teamName } from "./names";

const MOST_GAMES = 12;

/** The games of his teams to come, for a TV that tells of their goals itself. */
export const goalPlan = (
  matches: readonly Match[],
  { saduGoalAlerts: alerts, saduGoalExcept: except, saduTeams }: SettingsSnapshot,
  word: string,
): GoalPlan => {
  const side = ({ team }: ReturnType<typeof matchTeams>[number]) => ({
    id: String(team.id),
    mine: saduTeams.some(({ id }) => String(id) === String(team.id)),
    name: teamName(team.displayName),
  });
  return {
    alerts,
    except: Object.keys(except).filter((app) => except[app]),
    word,
    games:
      alerts === "off"
        ? []
        : matches
            .map((match) => ({ match, path: boardOf(match), teams: matchTeams(match) }))
            .filter(({ path, teams }) => teams.length === 2 && BOARD.test(path))
            .slice(0, MOST_GAMES)
            .map(({ match, path, teams: [home, away] }) => ({
              at: Date.parse(match.date),
              id: match.id,
              path,
              home: side(home),
              away: side(away),
            })),
  };
};

export const useGoalPlan = (preferences: SettingsSnapshot, matches: readonly Match[], known: boolean) => {
  const { t } = useTranslation();
  const plan = JSON.stringify(goalPlan(matches, preferences, t("goal.word")));
  const off = preferences.saduGoalAlerts === "off";
  useEffect(() => {
    // Until the games are known the TV keeps those it has.
    if (known || off) {
      tvSystem().goals?.configure(JSON.parse(plan) as GoalPlan);
    }
  }, [known, off, plan]);
};
