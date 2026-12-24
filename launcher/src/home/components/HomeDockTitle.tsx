import type { InputSource, InstalledApp } from "../../contracts/launcher";
import { useStoreSelector } from "../../shared/hooks/useStore";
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
  const selected = useStoreSelector(env.state, (state) => state.selected);
  const source = sources.find((entry) => inputKey(entry, true) === selected);
  const title = source ? env.runtime.inputs.label(source) : apps.find((app) => "app:" + app.id === selected)?.name;
  return (
    <div class={styles.dockTitle} aria-hidden={!title}>
      <bdi>{title}</bdi>
    </div>
  );
};
