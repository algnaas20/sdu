import { Users } from "lucide-preact";

import type { InstalledApp } from "../../contracts/launcher";
import { useTranslation } from "../../shared/i18n/useTranslation";
import { tvSystem } from "../../shared/tvSystem";
import { AlertsField } from "../components/AlertsField/AlertsField";
import { ChoiceGroup } from "../components/ChoiceGroup";
import { SettingsField } from "../components/SettingsField/SettingsField";
import { SettingsGroup } from "../components/SettingsGroup/SettingsGroup";
import { useSettingsEnvironment } from "../hooks/useSettingsEnvironment";
import type { SettingsSectionProps, SettingsServices } from "../types";

import { SaduTeamField } from "./home/SaduTeamField";
import { IdlePermission } from "./IdlePermission";

const TEAM_COUNTS = [
  { value: "1", labelKey: "sadu.teamsOne" },
  { value: "2", labelKey: "sadu.teamsTwo" },
  { value: "3", labelKey: "sadu.teamsThree" },
  { value: "4", labelKey: "sadu.teamsFour" },
] as const;

/** The matches card and whose games it shows. */
export const MatchSettings = ({
  settings,
  actions,
  active,
  apps,
  describeApp,
}: SettingsSectionProps & {
  active: boolean;
  apps: readonly InstalledApp[];
  describeApp: SettingsServices["describeApp"];
}) => {
  const { t } = useTranslation();
  const change = useSettingsEnvironment().settings.update;
  // Over other apps an Android TV lets SDU speak only after his yes.
  const barred = tvSystem().prayers?.everywhere() === false && !tvSystem().samsungFeatures;
  return (
    <>
      <SettingsGroup>
        <SettingsField title={t("sadu.teamCount")} description={t("sadu.teamCountHint")} icon={Users}>
          <ChoiceGroup
            id="sadu-team-count"
            label={t("sadu.teamCount")}
            value={String(settings.saduTeams.length)}
            options={TEAM_COUNTS}
            onSelect={(count) => actions.setSaduTeamCount(Number(count))}
          />
        </SettingsField>
      </SettingsGroup>
      <SettingsGroup>
        {settings.saduTeams.map((_, slot) => (
          <SaduTeamField key={slot} slot={slot} settings={settings} actions={actions} active={active} />
        ))}
      </SettingsGroup>
      {tvSystem().goals && (
        <AlertsField
          id="goal-alerts"
          title={t("goal.alerts")}
          description={t(barred ? "goal.alertsBarred" : "goal.alertsHint")}
          value={settings.saduGoalAlerts}
          quiet={settings.saduGoalExcept}
          apps={apps}
          active={active}
          describeApp={describeApp}
          onSelect={(saduGoalAlerts) => change({ saduGoalAlerts })}
          onQuiet={(saduGoalExcept) => change({ saduGoalExcept })}
        />
      )}
      {barred && settings.saduGoalAlerts !== "off" && <IdlePermission titleKey="sadu.keysAllow" />}
    </>
  );
};
