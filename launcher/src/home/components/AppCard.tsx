import { memo } from "preact/compat";
import { useMemo } from "preact/hooks";

import type { InstalledApp } from "../../contracts/launcher";
import { ANDROID_ICON_ORIGIN } from "../../platform/android/androidIconOrigin";
import { knownAppLogo } from "../saduApps";
import type { HomeEnvironment } from "../types";

import styles from "./AppGrid/AppGrid.module.css";
import { HomeAppCard } from "./HomeAppCard/HomeAppCard";

export const AppCard = memo(
  ({
    env,
    app,
    active,
    onHome,
    library,
  }: {
    env: HomeEnvironment;
    app: InstalledApp;
    active: boolean;
    onHome?: boolean;
    library?: boolean;
  }) => {
    // On Android TV every app has a 16:9 banner (served by the SDU shell); Samsung icons are too small for a tile.
    const logo = knownAppLogo(app.id) ?? (app.icon?.startsWith(ANDROID_ICON_ORIGIN) ? app.icon : undefined);
    const presentation = useMemo(() => env.describe(app), [env, app]);
    return (
      <HomeAppCard
        env={env}
        id={app.id}
        registered={active}
        title={app.name}
        presentation={logo ? undefined : presentation}
        selected={onHome}
        className={library ? styles.libraryTile : styles.dockTile}
      >
        {logo ? (
          <div class={styles.localLogo} data-pinned-logo aria-hidden="true">
            <img src={logo} alt="" />
          </div>
        ) : (
          <span class={styles.libraryMark} aria-hidden="true">
            {app.name.slice(0, 1)}
          </span>
        )}
        {library && (
          <span class={styles.libraryName} aria-hidden="true">
            {app.name}
          </span>
        )}
      </HomeAppCard>
    );
  },
);
