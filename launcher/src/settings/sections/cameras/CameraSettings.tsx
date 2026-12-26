import { BellRing, Cctv, LayoutGrid } from "lucide-preact";

import type { InstalledApp } from "../../../contracts/launcher";
import { CAMERA_ALERTS, CAMERA_PLACES, type CameraAlerts, type CameraPlace } from "../../../shared/cameras/cameras";
import { useCameras } from "../../../shared/cameras/useCameras";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { ChoiceGroup } from "../../components/ChoiceGroup";
import { SettingsField } from "../../components/SettingsField/SettingsField";
import { SettingsGroup } from "../../components/SettingsGroup/SettingsGroup";
import { SettingsToggle } from "../../components/SettingsToggle/SettingsToggle";
import { useSettingsEnvironment } from "../../hooks/useSettingsEnvironment";
import type { SettingsSectionProps, SettingsServices } from "../../types";

import { CameraRow } from "./CameraRow";
import { QuietApps } from "./QuietApps";
import { RecorderField } from "./RecorderField";

const PLACE_NAMES = {
  sky: "cameras.placeSky",
  side: "cameras.placeSide",
  wide: "cameras.placeWide",
  pair: "cameras.placePair",
} as const;
const PLACES = CAMERA_PLACES.map((place) => ({ value: place, labelKey: PLACE_NAMES[place] }));

const ALERT_NAMES = {
  all: "cameras.alertsAll",
  except: "cameras.alertsExcept",
  home: "cameras.alertsHome",
  off: "cameras.alertsOff",
} as const;
const ALERTS = CAMERA_ALERTS.map((when) => ({ value: when, labelKey: ALERT_NAMES[when] }));

/** The owner's security cameras: off until he turns them on and links his own recorder. */
export const CameraSettings = ({
  settings,
  active,
  apps,
  describeApp,
}: Pick<SettingsSectionProps, "settings"> & {
  active: boolean;
  apps: readonly InstalledApp[];
  describeApp: SettingsServices["describeApp"];
}) => {
  const { t } = useTranslation();
  const store = useSettingsEnvironment().settings;
  const recorder = useCameras();
  const linked = recorder.cameras.length > 0;
  return (
    <>
      <SettingsGroup>
        <SettingsField
          title={t("cameras.onHome")}
          description={t("cameras.onHomeHint")}
          icon={Cctv}
          on={settings.saduCameras}
        >
          <SettingsToggle
            focusKey="cameras-on"
            label={t("cameras.onHome")}
            checked={settings.saduCameras}
            onChange={(saduCameras) => store.update({ saduCameras })}
          />
        </SettingsField>
        {settings.saduCameras && (
          <SettingsField title={t("cameras.place")} icon={LayoutGrid}>
            <ChoiceGroup<CameraPlace>
              id="cameras-place"
              label={t("cameras.place")}
              value={settings.saduCameraPlace}
              options={PLACES}
              onSelect={(saduCameraPlace) => store.update({ saduCameraPlace })}
            />
          </SettingsField>
        )}
      </SettingsGroup>
      <RecorderField recorder={recorder} active={active} />
      {linked && (
        <SettingsGroup>
          {recorder.cameras
            .filter((camera) => camera.online)
            .map((camera) => (
              <CameraRow
                key={camera.channel}
                camera={camera}
                hidden={settings.saduCameraHidden[String(camera.channel)] === true}
                name={settings.saduCameraNames[String(camera.channel)] ?? ""}
                onHide={(hidden) =>
                  store.update({
                    saduCameraHidden: { ...settings.saduCameraHidden, [String(camera.channel)]: hidden },
                  })
                }
                onName={(name) =>
                  store.update({
                    saduCameraNames: { ...settings.saduCameraNames, [String(camera.channel)]: name },
                  })
                }
              />
            ))}
        </SettingsGroup>
      )}
      <SettingsGroup>
        <SettingsField
          title={t("cameras.alerts")}
          description={t("cameras.alertsHint")}
          icon={BellRing}
          on={settings.saduCameraAlerts !== "off"}
        >
          <ChoiceGroup<CameraAlerts>
            id="cameras-alerts"
            label={t("cameras.alerts")}
            value={settings.saduCameraAlerts}
            options={ALERTS}
            onSelect={(saduCameraAlerts) => store.update({ saduCameraAlerts })}
          />
        </SettingsField>
        {settings.saduCameraAlerts === "except" && (
          <QuietApps
            apps={apps}
            active={active}
            describeApp={describeApp}
            quiet={settings.saduCameraExcept}
            onChange={(app, quiet) => store.update({ saduCameraExcept: { ...settings.saduCameraExcept, [app]: quiet } })}
          />
        )}
      </SettingsGroup>
    </>
  );
};
