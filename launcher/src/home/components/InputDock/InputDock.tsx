import type { InputSource } from "../../../contracts/launcher";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { inputKey, inputOnHome } from "../../saduApps";
import type { HomeEnvironment } from "../../types";
import { HomeSectionHeading } from "../HomeSectionHeading/HomeSectionHeading";
import { InputCard } from "../InputCard/InputCard";

import styles from "./InputDock.module.css";

export const InputDock = ({
  env,
  inputs,
  showHeading,
  pins = {},
  pinnedKeys,
  visible,
  helpVisible = true,
}: {
  env: HomeEnvironment;
  inputs: readonly InputSource[];
  showHeading: boolean;
  pins?: Readonly<Record<string, boolean>>;
  pinnedKeys?: readonly string[];
  visible: boolean;
  helpVisible?: boolean;
}) => {
  const { t } = useTranslation();
  const title = t("common.inputs");
  const compact = inputs.length < 5;
  return (
    <section id="inputs-section" data-home-section="inputs" aria-label={title} hidden={!visible || !inputs.length}>
      <div data-input-help aria-hidden={!helpVisible} style={{ visibility: helpVisible ? "visible" : "hidden" }}>
        {showHeading && <HomeSectionHeading title={title} />}
        <small class={styles.pinHint}>{t("sadu.sourceHold")}</small>
      </div>
      <div id="inputs" class={styles.dock} data-input-dock data-compact={compact ? "true" : "false"}>
        {inputs.map((source) => (
          <InputCard
            key={env.runtime.inputs.portName(source)}
            env={env}
            source={source}
            compact={compact}
            onHome={pinnedKeys ? pinnedKeys.includes(inputKey(source, true)) : inputOnHome(source, pins)}
          />
        ))}
      </div>
    </section>
  );
};
