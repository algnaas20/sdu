import { Pin } from "lucide-preact";

import type { InputOption } from "../../../contracts/launcher";
import { SADU_HOME_LIMIT } from "../../../home/saduApps";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { SettingsField } from "../../components/SettingsField/SettingsField";
import { SettingsGroup } from "../../components/SettingsGroup/SettingsGroup";
import { SettingsToggle } from "../../components/SettingsToggle/SettingsToggle";
import type { SettingsSectionProps } from "../../types";

/** The plugs that stand in the row under the cards, among the apps. */
export const DockInputs = ({
  settings,
  actions,
  inputs,
  selectedPorts,
  slotsUsed = 0,
}: SettingsSectionProps & {
  inputs: readonly InputOption[];
  selectedPorts?: readonly string[];
  slotsUsed?: number;
}) => {
  const { t } = useTranslation();
  return (
    <SettingsGroup label={t("sadu.sourcePins")}>
      {inputs.map((input) => {
        const pinned = selectedPorts
          ? selectedPorts.includes(input.port)
          : (settings.saduSourcePins[input.port] ?? input.connected ?? false);
        return (
          <SettingsField
            key={input.port}
            title={settings.inputNames[input.port] || input.placeholder || input.port}
            description={t("sadu.sourcePinsHint")}
            icon={Pin}
            on={pinned}
          >
            <SettingsToggle
              focusKey={"sadu-pin:" + input.port}
              label={t("sadu.pinSource", { port: input.port })}
              checked={pinned}
              disabled={Boolean(selectedPorts && !pinned && slotsUsed >= SADU_HOME_LIMIT)}
              onChange={(value) => actions.setSaduSourcePin(input.port, value)}
            />
          </SettingsField>
        );
      })}
    </SettingsGroup>
  );
};
