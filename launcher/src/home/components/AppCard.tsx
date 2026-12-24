import { memo } from "preact/compat";
import { useMemo } from "preact/hooks";

import type { InstalledApp } from "../../contracts/launcher";
import { knownAppLogo, knownAppTint } from "../saduApps";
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
    // A few apps bring their own drawing; every other app, on any TV, shows the icon or banner it was installed with.
    const logo = knownAppLogo(app.id);
    const tint = logo && knownAppTint(logo);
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
          <div
            class={styles.localLogo}
            data-pinned-logo
            data-mark={tint ? "true" : undefined}
            style={tint ? { "--app-tint": tint } : undefined}
            aria-hidden="true"
          >
            <img src={logo} alt="" />
          </div>
        ) : (
          <span class={styles.libraryMark} aria-hidden="true">
            {app.name.slice(0, 1)}
          </span>
        )}
        {library && (
          <span class={styles.libraryName} aria-hidden="true">
            <bdi>{app.name}</bdi>
          </span>
        )}
      </HomeAppCard>
    );
  },
);
