import type { InstalledApp } from "../../../contracts/launcher";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { AppOption } from "../../sections/apps/AppOption/AppOption";
import type { SettingsServices } from "../../types";

import styles from "./QuietApps.module.css";

/** The apps over which he wants no notice; the marked ones are left in peace. */
export const QuietApps = ({
  id,
  apps,
  quiet,
  active,
  describeApp,
  onChange,
}: {
  active: boolean;
  apps: readonly InstalledApp[];
  describeApp: SettingsServices["describeApp"];
  id: string;
  onChange(app: string, quiet: boolean): void;
  quiet: Readonly<Record<string, boolean>>;
}) => {
  const { t } = useTranslation();
  return (
    <div class={styles.quiet}>
      <p>{t("alerts.pick")}</p>
      <div class={styles.apps}>
        {apps.map((app) => (
          <AppOption
            key={app.id}
            app={app}
            active={active}
            describeApp={describeApp}
            focusKey={id + ":" + app.id}
            selected={quiet[app.id]}
            onSelect={() => onChange(app.id, !quiet[app.id])}
          />
        ))}
      </div>
    </div>
  );
};
