import { LayoutGrid, Play, RotateCw } from "lucide-preact";

import type { InstalledApp } from "../../../contracts/launcher";
import {
  type Camera,
  CAMERA_PLACES,
  cameraName,
  type CameraPlace,
  orderedCameras,
} from "../../../shared/cameras/cameras";
import { useCameras } from "../../../shared/cameras/useCameras";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { tvSystem } from "../../../shared/tvSystem";
import { AlertsField } from "../../components/AlertsField/AlertsField";
import { ChoiceGroup } from "../../components/ChoiceGroup";
import { ChoiceOption } from "../../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../../components/ControlGroup/ControlGroup";
import { SettingsField } from "../../components/SettingsField/SettingsField";
import { SettingsGroup } from "../../components/SettingsGroup/SettingsGroup";
import { useSettingsEnvironment } from "../../hooks/useSettingsEnvironment";
import { useStages } from "../../hooks/useStages";
import type { SettingsSectionProps, SettingsServices } from "../../types";

import { CameraRow } from "./CameraRow";
import { MotionRow } from "./MotionRow";
import { OrderRow } from "./OrderRow";
import { RecorderAboutRows } from "./RecorderAboutRows";
import { RecorderField } from "./RecorderField";
import { useRecorderAbout } from "./useRecorderAbout";
import { ZoneRow } from "./ZoneRow";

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
  const drawn = useStages(2 + recorder.cameras.length);
  const linked = recorder.cameras.length > 0;
  const asked = useRecorderAbout(active && linked && recorder.status === "ready" && !recorder.old);
  if (!linked) {
    return <RecorderField recorder={recorder} active={active} />;
  }
  const online = orderedCameras(
    recorder.cameras.filter((camera) => camera.online),
    settings.saduCameraOrder,
  );
  const whole = drawn > 1 + online.length;
  const change = <T,>(all: Readonly<Record<string, T>>, camera: Camera, value: T) => ({
    ...all,
    [String(camera.channel)]: value,
  });
  return (
    <>
      {recorder.old && (
        <SettingsGroup>
          <SettingsField title={t("cameras.oldTitle")} icon={RotateCw} status={t("cameras.old")}>
            <ControlGroup id="recorder-restart">
              <ChoiceOption id="recorder:restart" inline onSelect={() => tvSystem().cameras?.restart?.()}>
                {t("cameras.restart")}
              </ChoiceOption>
            </ControlGroup>
          </SettingsField>
        </SettingsGroup>
      )}
      <SettingsGroup label={t("cameras.groupHome")}>
        {online.length > 1 && (
          <OrderRow
            cameras={online}
            names={settings.saduCameraNames}
            onOrder={(saduCameraOrder) => store.update({ saduCameraOrder })}
          />
        )}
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
      {drawn > 1 && (
        <AlertsField
          id="cameras-alerts"
          label={t("cameras.groupAlerts")}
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
          {!recorder.old && <MotionRow recorder={asked} names={settings.saduCameraNames} />}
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
      )}
      {online.slice(0, Math.max(0, drawn - 2)).map((camera) => (
        <SettingsGroup key={camera.channel} label={cameraName(camera, settings.saduCameraNames)}>
          <CameraRow
            camera={camera}
            hidden={settings.saduCameraHidden[String(camera.channel)] === true}
            name={settings.saduCameraNames[String(camera.channel)] ?? ""}
            cares={settings.saduCameraCares[String(camera.channel)] ?? "any"}
            onCares={(cares) => store.update({ saduCameraCares: change(settings.saduCameraCares, camera, cares) })}
            onHide={(hidden) => store.update({ saduCameraHidden: change(settings.saduCameraHidden, camera, hidden) })}
            onName={(name) => store.update({ saduCameraNames: change(settings.saduCameraNames, camera, name) })}
          />
          <ZoneRow channel={camera.channel} recorder={asked} />
        </SettingsGroup>
      ))}
      {whole && recorder.status === "ready" && !recorder.old && (
        <RecorderAboutRows recorder={asked} seen={online.length} />
      )}
      {whole && <RecorderField recorder={recorder} active={active} />}
    </>
  );
};
