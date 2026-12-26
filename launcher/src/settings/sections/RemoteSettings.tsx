import { Grid2x2, Keyboard, PanelRight, Volume2 } from "lucide-preact";

import { useTranslation } from "../../shared/i18n/useTranslation";
import { tvSystem } from "../../shared/tvSystem";
import { SettingsField } from "../components/SettingsField/SettingsField";
import { SettingsGroup } from "../components/SettingsGroup/SettingsGroup";
import { SettingsToggle } from "../components/SettingsToggle/SettingsToggle";
import { useSettingsEnvironment } from "../hooks/useSettingsEnvironment";
import type { SettingsSectionProps } from "../types";

import { IdlePermission } from "./IdlePermission";

/** What the remote's keys bring up in SDU's look, over any app. */
export const RemoteSettings = ({ settings }: Pick<SettingsSectionProps, "settings">) => {
  const { t } = useTranslation();
  const environment = useSettingsEnvironment();
  const samsung = tvSystem().samsungFeatures;
  return (
    <>
      <SettingsGroup>
        {(samsung || tvSystem().configureRemote) && (
          <>
            <SettingsField
              title={t("sadu.settingsMenu")}
              description={t(samsung ? "sadu.settingsMenuHint" : "sadu.settingsMenuHintAndroid")}
              icon={PanelRight}
              on={settings.saduSettingsMenu}
            >
              <SettingsToggle
                focusKey="sadu-settings-menu"
                label={t("sadu.settingsMenu")}
                checked={settings.saduSettingsMenu}
                onChange={(saduSettingsMenu) => environment.settings.update({ saduSettingsMenu })}
              />
            </SettingsField>
            <SettingsField
              title={t("sadu.volumeBar")}
              description={t("sadu.volumeBarHint")}
              icon={Volume2}
              on={settings.saduVolumeBar}
            >
              <SettingsToggle
                focusKey="sadu-volume-bar"
                label={t("sadu.volumeBar")}
                checked={settings.saduVolumeBar}
                onChange={(saduVolumeBar) => environment.settings.update({ saduVolumeBar })}
              />
            </SettingsField>
          </>
        )}
        <SettingsField
          title={t("sadu.keyboard")}
          description={t(tvSystem().configureRemote ? "sadu.keyboardHintAndroid" : "sadu.keyboardHint")}
          icon={Keyboard}
          on={settings.saduKeyboard}
        >
          <SettingsToggle
            focusKey="sadu-keyboard"
            label={t("sadu.keyboard")}
            checked={settings.saduKeyboard}
            onChange={(saduKeyboard) => environment.settings.update({ saduKeyboard })}
          />
        </SettingsField>
        {/* The remote's app keys run in the Samsung watcher. */}
        {samsung && (
            <SettingsField
              title={t("sadu.remoteRemap")}
              description={t("sadu.remoteRemapHint")}
              icon={Grid2x2}
              on={settings.saduRemoteRemap}
            >
              <SettingsToggle
                focusKey="sadu-remote-remap"
                label={t("sadu.remoteRemap")}
                checked={settings.saduRemoteRemap}
                onChange={(saduRemoteRemap) => environment.settings.update({ saduRemoteRemap })}
              />
            </SettingsField>
        )}
      </SettingsGroup>
      {/* Android lets SDU hear these keys only once the owner has allowed it. */}
      {!samsung && tvSystem().configureRemote && <IdlePermission titleKey="sadu.keysAllow" />}
    </>
  );
};
