import { Eye, EyeOff, Heading, Pin, Tv } from "lucide-preact";

import type { InputOption } from "../../../contracts/launcher";
import { SADU_HOME_LIMIT } from "../../../home/saduApps";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { tvSystem } from "../../../shared/tvSystem";
import { LockedSettings } from "../../components/LockedSettings/LockedSettings";
import { SettingsField } from "../../components/SettingsField/SettingsField";
import { SettingsGroup } from "../../components/SettingsGroup/SettingsGroup";
import { SettingsToggle } from "../../components/SettingsToggle/SettingsToggle";
import type { SettingsSectionProps } from "../../types";

import { InputName } from "./InputName";
import { IpControlProbe } from "./IpControlProbe";

interface Props extends SettingsSectionProps {
  inputs: readonly InputOption[];
  selectedPorts?: readonly string[];
  slotsUsed?: number;
}

export const InputSettings = ({ settings, actions, inputs, selectedPorts, slotsUsed = 0 }: Props) => {
  const { t } = useTranslation();
  // The live TV card and IP Remote are Samsung's: an Android TV lists its own TV app among the apps.
  const samsung = tvSystem().samsungFeatures;
  return (
    <>
      <SettingsGroup pairs>
        {samsung && (
          <SettingsField
            title={t("inputs.liveTv")}
            description={t("inputs.liveTvHint")}
            icon={Tv}
            on={settings.showLiveTv}
          >
            <SettingsToggle
              focusKey="live-tv-visibility"
              label={t("inputs.liveTvVisibility")}
              checked={settings.showLiveTv}
              onChange={actions.setLiveTvVisible}
            />
          </SettingsField>
        )}
        <SettingsField title={t("inputs.showHeading")} icon={Heading} on={settings.showInputsHeading}>
          <SettingsToggle
            focusKey="inputs-heading-visibility"
            label={t("inputs.showHeading")}
            checked={settings.showInputsHeading}
            onChange={actions.setInputsHeadingVisible}
          />
        </SettingsField>
        <SettingsField
          title={t("inputs.hideDisconnected")}
          description={t("inputs.hdmiHint")}
          icon={EyeOff}
          on={settings.hideDisconnectedHdmi}
        >
          <SettingsToggle
            focusKey="input-visibility"
            label={t("inputs.hideDisconnected")}
            checked={settings.hideDisconnectedHdmi}
            onChange={actions.setHdmiVisibility}
          />
        </SettingsField>
      </SettingsGroup>
      <SettingsGroup
        id="hdmi-keep-visible"
        label={t("inputs.keepVisible")}
        hidden={!settings.hideDisconnectedHdmi}
        pairs
      >
        {inputs
          .filter((input) => /^HDMI \d+$/.test(input.port))
          .map((input) => {
            const number = input.port.slice(5);
            const keep = settings.hdmiKeepVisible[number] === true;
            return (
              <SettingsField
                key={input.port}
                title={t("inputs.alwaysShow", { port: input.port })}
                description={t("inputs.keepHint")}
                icon={Eye}
                on={keep}
              >
                <SettingsToggle
                  focusKey={"hdmi-keep:" + number}
                  label={t("inputs.alwaysShow", { port: input.port })}
                  checked={keep}
                  onChange={(next) => actions.setHdmiKeepVisible(number, next)}
                />
              </SettingsField>
            );
          })}
      </SettingsGroup>
      <SettingsGroup label={t("sadu.sourcePins")} pairs>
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
      <SettingsGroup id="input-names" label={t("inputs.names")}>
        {inputs.map((input) => (
          <InputName key={input.port} {...input} name={settings.inputNames[input.port]} actions={actions} />
        ))}
      </SettingsGroup>
      {samsung && (
        <LockedSettings>
          <IpControlProbe />
        </LockedSettings>
      )}
    </>
  );
};
