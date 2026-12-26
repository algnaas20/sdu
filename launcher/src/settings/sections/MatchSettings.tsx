import { Trophy, Users } from "lucide-preact";

import { useTranslation } from "../../shared/i18n/useTranslation";
import { ChoiceGroup } from "../components/ChoiceGroup";
import { SettingsField } from "../components/SettingsField/SettingsField";
import { SettingsGroup } from "../components/SettingsGroup/SettingsGroup";
import { SettingsToggle } from "../components/SettingsToggle/SettingsToggle";
import type { SettingsSectionProps } from "../types";

import { SaduTeamField } from "./home/SaduTeamField";

const TEAM_COUNTS = [
  { value: "1", labelKey: "sadu.teamsOne" },
  { value: "2", labelKey: "sadu.teamsTwo" },
  { value: "3", labelKey: "sadu.teamsThree" },
  { value: "4", labelKey: "sadu.teamsFour" },
] as const;

/** The matches card and whose games it shows. */
export const MatchSettings = ({ settings, actions, active }: SettingsSectionProps & { active: boolean }) => {
  const { t } = useTranslation();
  return (
    <>
      <SettingsGroup>
        <SettingsField title={t("sadu.homeMatches")} icon={Trophy} on={settings.saduShowMatches}>
          <SettingsToggle
            focusKey="home-matches"
            label={t("sadu.homeMatches")}
            checked={settings.saduShowMatches}
            onChange={actions.setSaduShowMatches}
          />
        </SettingsField>
        <SettingsField
          title={t("sadu.teamCount")}
          description={t("sadu.teamCountHint")}
          icon={Users}
          hidden={!settings.saduShowMatches}
        >
          <ChoiceGroup
            id="sadu-team-count"
            label={t("sadu.teamCount")}
            value={String(settings.saduTeams.length)}
            options={TEAM_COUNTS}
            onSelect={(count) => actions.setSaduTeamCount(Number(count))}
          />
        </SettingsField>
      </SettingsGroup>
      <SettingsGroup hidden={!settings.saduShowMatches}>
        {settings.saduTeams.map((_, slot) => (
          <SaduTeamField key={slot} slot={slot} settings={settings} actions={actions} active={active} />
        ))}
      </SettingsGroup>
    </>
  );
};
