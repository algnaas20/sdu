import { type Camera, cameraName } from "../../../shared/cameras/cameras";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { SettingsField } from "../../components/SettingsField/SettingsField";
import { SettingsTextInput } from "../../components/SettingsTextInput/SettingsTextInput";
import { SettingsToggle } from "../../components/SettingsToggle/SettingsToggle";

import styles from "./CameraSettings.module.css";

const LONGEST = 24;

/** One camera: what he calls it, and whether it is shown. */
export const CameraRow = ({
  camera,
  hidden,
  name,
  onHide,
  onName,
}: {
  camera: Camera;
  hidden: boolean;
  name: string;
  onHide(hidden: boolean): void;
  onName(name: string): void;
}) => {
  const { t } = useTranslation();
  const shown = cameraName(camera, { [String(camera.channel)]: name });
  return (
    <>
      <SettingsField title={shown} on={!hidden}>
        <SettingsToggle
          focusKey={"camera-shown-" + camera.channel}
          label={t("cameras.showOne", { name: shown })}
          checked={!hidden}
          onChange={(on) => onHide(!on)}
        />
      </SettingsField>
      <div class={styles.name}>
        <SettingsTextInput
          focusKey={"camera-name-" + camera.channel}
          label={t("cameras.nameHint")}
          placeholder={t("cameras.nameHint")}
          maxLength={LONGEST}
          value={name}
          onCommit={onName}
        />
      </div>
    </>
  );
};
