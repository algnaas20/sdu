import { Cctv } from "lucide-preact";

import { CameraPicture } from "../../../shared/cameras/CameraPicture/CameraPicture";
import { type Camera, cameraName, type CameraPlace, type CameraStatus } from "../../../shared/cameras/cameras";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { Icon } from "../../../shared/icons/Icon/Icon";
import { GlassSurface } from "../../../shared/turaif/GlassSurface/GlassSurface";
import type { HomeEnvironment } from "../../types";
import { HomeControl } from "../HomeControl/HomeControl";

import { CAMERA_SETUP_KEY, cameraKey } from "./cameraKeys";
import styles from "./CamerasCard.module.css";

/** What is missing, for the card that has no picture yet. */
const MISSING = {
  none: "cameras.cardLink",
  connecting: "cameras.statusConnecting",
  ready: "cameras.cardNone",
  refused: "cameras.cardRefused",
  locked: "cameras.cardRefused",
  unreachable: "cameras.cardAway",
  restart: "cameras.statusRestart",
} as const;

/** The cameras on Home, live side by side; OK on one fills the screen with it. Without any, the way to link them. */
export const CamerasCard = ({
  env,
  cameras,
  names,
  place,
  status,
  visible,
  active,
}: {
  /** False while anything lies over Home. */
  active: boolean;
  cameras: readonly Camera[];
  env: HomeEnvironment;
  names: Readonly<Record<string, string>>;
  place: CameraPlace;
  status: CameraStatus;
  visible: boolean;
}) => {
  const { t } = useTranslation();
  return (
    <div
      class={styles.card}
      data-place={place}
      data-count={cameras.length || 1}
      aria-label={t("cameras.title")}
    >
      <GlassSurface place={place + cameras.length} />
      {!cameras.length && (
        <HomeControl
          env={env}
          registered={visible}
          controlKey={CAMERA_SETUP_KEY}
          className={styles.camera + " " + styles.setup}
          title={t("cameras.title")}
        >
          <Icon icon={Cctv} />
          <strong>{t(MISSING[status])}</strong>
          {status !== "connecting" && <small>{t("cameras.cardPress")}</small>}
        </HomeControl>
      )}
      {cameras.map((camera) => (
        <HomeControl
          key={camera.channel}
          env={env}
          registered={visible}
          controlKey={cameraKey(camera.channel)}
          className={styles.camera}
          title={cameraName(camera, names)}
        >
          <CameraPicture channel={camera.channel} active={active} />
        </HomeControl>
      ))}
    </div>
  );
};
