import { RotateCw } from "lucide-preact";

import { useCameras } from "../../shared/cameras/useCameras";
import { useTranslation } from "../../shared/i18n/useTranslation";
import { tvSystem } from "../../shared/tvSystem";
import { ChoiceOption } from "../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../components/ControlGroup/ControlGroup";
import { SettingsField } from "../components/SettingsField/SettingsField";
import { SettingsGroup } from "../components/SettingsGroup/SettingsGroup";

/**
 * A Samsung keeps the background service of before the update until it has started anew once: goals, settings from TV to
 * TV and the cameras' news wait for that, and he is told here rather than wondering.
 */
export const FinishUpdate = () => {
  const { t } = useTranslation();
  const { old, status } = useCameras();
  const { cameras, samsungFeatures } = tvSystem();
  if (!samsungFeatures || !cameras?.restart || !(old || status === "restart")) {
    return null;
  }
  return (
    <SettingsGroup>
      <SettingsField title={t("cameras.oldTitle")} icon={RotateCw} status={t("gear.finish")}>
        <ControlGroup id="finish-update">
          <ChoiceOption id="finish-update:restart" inline onSelect={() => cameras.restart?.()}>
            {t("cameras.restart")}
          </ChoiceOption>
        </ControlGroup>
      </SettingsField>
    </SettingsGroup>
  );
};
