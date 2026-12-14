import { memo } from "preact/compat";

import type { InputSource, InstalledApp } from "../../../contracts/launcher";
import type { SettingsSnapshot } from "../../../contracts/preferences";
import { getAppGridColumns } from "../../../shared/apps/appCardSizes";
import { useStoreSelector } from "../../../shared/hooks/useStore";
import { LIBRARY_COLUMNS } from "../../saduApps";
import type { HomeEnvironment, Page } from "../../types";
import { AppCard } from "../AppCard";
import { AppStoreCard } from "../AppStoreCard/AppStoreCard";
import { FireplaceCard } from "../FireplaceCard/FireplaceCard";
import { HorizontalScroller } from "../HorizontalScroller/HorizontalScroller";
import { InputCard } from "../InputCard/InputCard";

import styles from "./AppGrid.module.css";

export const AppGrid = memo(
  ({
    env,
    ids,
    apps,
    settings,
    page,
    shown,
    active,
    label,
    sources = [],
  }: {
    env: HomeEnvironment;
    ids: readonly string[];
    apps: readonly InstalledApp[];
    settings: SettingsSnapshot;
    page: Page;
    shown: boolean;
    active: boolean;
    label: string;
    sources?: readonly InputSource[];
  }) => {
    const appOffset = useStoreSelector(env.state, (state) => state.appOffset);
    const scroll = page === "home";
    return (
      <HorizontalScroller
        id={page + "-app-grid"}
        label={label}
        enabled={scroll}
        visible={shown}
        trackClass={styles.grid}
        trackData={{
          "data-app-grid": "",
          "data-columns": page === "apps" ? LIBRARY_COLUMNS : getAppGridColumns(settings.homeCardColumns, page),
          "data-page": page,
          "data-expanded": settings.clockLayout === "custom" ? "true" : "false",
          "data-scroll": scroll ? "true" : "false",
        }}
        trackRef={page === "home" ? env.appItems : undefined}
        viewportRef={page === "home" ? env.appViewport : undefined}
        offset={appOffset}
        onOffsetChange={(offset) => env.state.set({ ...env.state.getSnapshot(), appOffset: offset })}
      >
        {page === "apps" && <AppStoreCard env={env} registered={shown} />}
        {ids.map((id) => {
          if (id === env.runtime.config.FIREPLACE_ID) {
            return <FireplaceCard key={id} env={env} registered={shown} />;
          }
          const app = apps.find((app) => app.id === id) || { id, name: id, icon: "" };
          return <AppCard key={id} env={env} app={app} active={active && shown} library={page === "apps"} />;
        })}
        {sources.map((source) => (
          <InputCard key={env.runtime.inputs.portName(source)} env={env} source={source} compact dock />
        ))}
      </HorizontalScroller>
    );
  },
);
