import type { InstalledApp } from "../../../../contracts/launcher";
import { SADU_HOME_LIMIT } from "../../../../home/saduApps";
import { useTranslation } from "../../../../shared/i18n/useTranslation";
import { SettingsSection } from "../../../components/SettingsSection/SettingsSection";
import type { SettingsActions, SettingsServices } from "../../../types";
import { AppOption } from "../AppOption/AppOption";
import { AppStoreOption } from "../AppStoreOption/AppStoreOption";
import { FireplaceOption } from "../FireplaceOption/FireplaceOption";

import styles from "./HomeAppsSettings.module.css";

interface Props {
  actions: SettingsActions;
  active: boolean;
  apps: readonly InstalledApp[];
  describeApp: SettingsServices["describeApp"];
  fireplaceId: string;
  home: readonly string[];
  slotsUsed?: number;
}

export const HomeAppsSettings = ({
  home,
  apps,
  actions,
  describeApp,
  fireplaceId,
  active,
  slotsUsed = home.length,
}: Props) => {
  const { t } = useTranslation();
  return (
    <SettingsSection title={t("apps.show")} description={t("sadu.homeLimitHint")}>
      <div id="all-apps" class={styles.grid}>
        <AppStoreOption onSelect={actions.openStore} />
        <FireplaceOption
          id={fireplaceId}
          selected={home.includes(fireplaceId)}
          disabled={!home.includes(fireplaceId) && slotsUsed >= SADU_HOME_LIMIT}
          onSelect={() => actions.toggleApp(fireplaceId)}
        />
        {apps.map((app) => (
          <AppOption
            key={app.id}
            app={app}
            selected={home.includes(app.id)}
            disabled={!home.includes(app.id) && slotsUsed >= SADU_HOME_LIMIT}
            active={active}
            onSelect={() => actions.toggleApp(app.id)}
            describeApp={describeApp}
          />
        ))}
      </div>
    </SettingsSection>
  );
};
