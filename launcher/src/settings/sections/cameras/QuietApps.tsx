import type { InstalledApp } from "../../../contracts/launcher";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import type { SettingsServices } from "../../types";
import { AppOption } from "../apps/AppOption/AppOption";

import styles from "./CameraSettings.module.css";

/** The apps over which he wants no notice; the marked ones are left in peace. */
export const QuietApps = ({
  apps,
  quiet,
  active,
  describeApp,
  onChange,
}: {
  active: boolean;
  apps: readonly InstalledApp[];
  describeApp: SettingsServices["describeApp"];
  onChange(app: string, quiet: boolean): void;
  quiet: Readonly<Record<string, boolean>>;
}) => {
  const { t } = useTranslation();
  return (
    <div class={styles.quiet}>
      <p>{t("cameras.alertsPick")}</p>
      <div class={styles.apps}>
        {apps.map((app) => (
          <AppOption
            key={app.id}
            app={app}
            active={active}
            describeApp={describeApp}
            focusKey={"cameras-except:" + app.id}
            selected={quiet[app.id]}
            onSelect={() => onChange(app.id, !quiet[app.id])}
          />
        ))}
      </div>
    </div>
  );
};
