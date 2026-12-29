import { BellRing, Eye, Tag } from "lucide-preact";

import { type Camera, CAMERA_CARES, type CameraCares, cameraName } from "../../../shared/cameras/cameras";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { ChoiceGroup } from "../../components/ChoiceGroup";
import { SettingsField } from "../../components/SettingsField/SettingsField";
import { SettingsTextInput } from "../../components/SettingsTextInput/SettingsTextInput";
import { SettingsToggle } from "../../components/SettingsToggle/SettingsToggle";

import styles from "./CameraSettings.module.css";

const LONGEST = 24;
const CARES = CAMERA_CARES.map((cares) => ({ value: cares, labelKey: `cameras.cares.${cares}` as const }));

/** One camera: whether it is shown, what he calls it, and what it tells him of. */
export const CameraRow = ({
  camera,
  hidden,
  name,
  cares,
  onCares,
  onHide,
  onName,
}: {
  camera: Camera;
  cares: CameraCares;
  hidden: boolean;
  name: string;
  onCares(cares: CameraCares): void;
  onHide(hidden: boolean): void;
  onName(name: string): void;
}) => {
  const { t } = useTranslation();
  const shown = cameraName(camera, { [String(camera.channel)]: name });
  return (
    <>
      <SettingsField title={t("cameras.shown")} icon={Eye} on={!hidden}>
        <SettingsToggle
          focusKey={"camera-shown-" + camera.channel}
          label={t("cameras.showOne", { name: shown })}
          checked={!hidden}
          onChange={(on) => onHide(!on)}
        />
      </SettingsField>
      <SettingsField title={t("cameras.nameHint")} icon={Tag}>
        <div class={styles.name}>
          <SettingsTextInput
            focusKey={"camera-name-" + camera.channel}
            label={t("cameras.nameHint")}
            placeholder={cameraName(camera, {})}
            maxLength={LONGEST}
            value={name}
            onCommit={onName}
          />
        </div>
      </SettingsField>
      <SettingsField title={t("cameras.tuneCares")} description={t("cameras.caresHint")} icon={BellRing}>
        <ChoiceGroup<CameraCares>
          id={"camera-cares-" + camera.channel}
          label={t("cameras.tuneCares")}
          value={cares}
          options={CARES}
          onSelect={onCares}
        />
      </SettingsField>
    </>
  );
};
