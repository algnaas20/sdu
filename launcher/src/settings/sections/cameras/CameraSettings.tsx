import { LayoutGrid, Play } from "lucide-preact";

import type { InstalledApp } from "../../../contracts/launcher";
import { CAMERA_PLACES, type CameraPlace } from "../../../shared/cameras/cameras";
import { useCameras } from "../../../shared/cameras/useCameras";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { tvSystem } from "../../../shared/tvSystem";
import { AlertsField } from "../../components/AlertsField/AlertsField";
import { ChoiceGroup } from "../../components/ChoiceGroup";
import { ChoiceOption } from "../../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../../components/ControlGroup/ControlGroup";
import { SettingsField } from "../../components/SettingsField/SettingsField";
import { SettingsGroup } from "../../components/SettingsGroup/SettingsGroup";
import { SettingsMore } from "../../components/SettingsMore/SettingsMore";
import { useSettingsEnvironment } from "../../hooks/useSettingsEnvironment";
import type { SettingsSectionProps, SettingsServices } from "../../types";

import { CameraRow } from "./CameraRow";
import { RecorderAboutRows } from "./RecorderAboutRows";
import { RecorderField } from "./RecorderField";

const PLACE_NAMES = {
  sky: "cameras.placeSky",
  side: "cameras.placeSide",
  wide: "cameras.placeWide",
  pair: "cameras.placePair",
} as const;
const PLACES = CAMERA_PLACES.map((place) => ({ value: place, labelKey: PLACE_NAMES[place] }));

/** What belongs to the cameras: the recorder, what they tell him, and which of them stand where on Home. */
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
  if (!linked) {
    return <RecorderField recorder={recorder} active={active} />;
  }
  return (
    <>
      <AlertsField
        id="cameras-alerts"
        title={t("cameras.alerts")}
        description={t("cameras.alertsHint")}
        value={settings.saduCameraAlerts}
        quiet={settings.saduCameraExcept}
        apps={apps}
        active={active}
        describeApp={describeApp}
        onSelect={(saduCameraAlerts) => store.update({ saduCameraAlerts })}
        onQuiet={(saduCameraExcept) => store.update({ saduCameraExcept })}
      >
        {settings.saduCameraAlerts !== "off" && (
          <SettingsField title={t("cameras.sample")} icon={Play}>
            <ControlGroup id="cameras-sample-actions">
              <ChoiceOption id="cameras:sample" inline onSelect={() => tvSystem().cameras?.sample?.()}>
                {t("prayer.try")}
              </ChoiceOption>
            </ControlGroup>
          </SettingsField>
        )}
      </AlertsField>
      {recorder.status === "ready" && (
        <RecorderAboutRows
          active={active}
          cameras={recorder.cameras.filter((camera) => camera.online)}
          names={settings.saduCameraNames}
        />
      )}
      <SettingsGroup>
        <SettingsField title={t("cameras.place")} icon={LayoutGrid}>
          <ChoiceGroup<CameraPlace>
            id="cameras-place"
            label={t("cameras.place")}
            value={settings.saduCameraPlace}
            options={PLACES}
            onSelect={(saduCameraPlace) => store.update({ saduCameraPlace })}
          />
        </SettingsField>
      </SettingsGroup>
      <SettingsMore id="cameras-each" title={t("cameras.eachTitle")} description={t("cameras.eachHint")}>
        <SettingsGroup>
          {recorder.cameras
            .filter((camera) => camera.online)
            .map((camera) => (
              <CameraRow
                key={camera.channel}
                camera={camera}
                hidden={settings.saduCameraHidden[String(camera.channel)] === true}
                name={settings.saduCameraNames[String(camera.channel)] ?? ""}
                cares={settings.saduCameraCares[String(camera.channel)] ?? "any"}
                onCares={(cares) =>
                  store.update({
                    saduCameraCares: { ...settings.saduCameraCares, [String(camera.channel)]: cares },
                  })
                }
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
      </SettingsMore>
      <RecorderField recorder={recorder} active={active} />
    </>
  );
};
