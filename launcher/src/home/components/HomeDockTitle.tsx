import type { InputSource, InstalledApp } from "../../contracts/launcher";
import { useStore, useStoreSelector } from "../../shared/hooks/useStore";
import { useTranslation } from "../../shared/i18n/useTranslation";
import { QURAN_TILE } from "../../shared/ownTiles/ownTiles";
import { quranRadio } from "../../shared/ownTiles/quranRadio";
import { inputKey } from "../saduApps";
import type { HomeEnvironment } from "../types";

import styles from "./SaduDashboard/SaduDashboard.module.css";

export const HomeDockTitle = ({
  env,
  apps,
  sources,
}: {
  apps: readonly InstalledApp[];
  env: HomeEnvironment;
  sources: readonly InputSource[];
}) => {
  const { t } = useTranslation();
  const radio = useStore(quranRadio);
  const selected = useStoreSelector(env.state, (state) => state.selected);
  const source = sources.find((entry) => inputKey(entry, true) === selected);
  const name = source ? env.runtime.inputs.label(source) : apps.find((app) => "app:" + app.id === selected)?.name;
  const tuned = selected === "app:" + QURAN_TILE && (radio === "on" || radio === "waiting");
  const title = name && tuned ? name + " · " + t(radio === "on" ? "quran.on" : "quran.waiting") : name;
  return (
    <div class={styles.dockTitle} aria-hidden={!title}>
      <bdi>{title}</bdi>
    </div>
  );
};
