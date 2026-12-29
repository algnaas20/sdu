import { Eye, EyeOff, Heading, Tv } from "lucide-preact";

import type { InputOption } from "../../../contracts/launcher";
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
}

/** What few change about the sources. */
export const InputSettings = ({ settings, actions, inputs }: Props) => {
  const { t } = useTranslation();
  // IP Remote is Samsung's. An Android TV lists its own TV app among the apps, the others have a card for it.
  const samsung = tvSystem().samsungFeatures;
  /** The TV does not say what hangs on a plug (LG): nothing can be hidden by that. */
  const unseen = tvSystem().ordinaryApp === true;
  return (
    <>
      <SettingsGroup label={t("common.inputs")}>
        {(samsung || unseen) && (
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
        {!unseen && (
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
        )}
      </SettingsGroup>
      {!unseen && (
        <SettingsGroup
          id="hdmi-keep-visible"
          label={t("inputs.keepVisible")}
          hidden={!settings.hideDisconnectedHdmi}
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
      )}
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
