import { CameraPicture } from "../../../shared/cameras/CameraPicture/CameraPicture";
import { type Camera, cameraName, type CameraPlace } from "../../../shared/cameras/cameras";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { GlassSurface } from "../../../shared/turaif/GlassSurface/GlassSurface";
import type { HomeEnvironment } from "../../types";
import { HomeControl } from "../HomeControl/HomeControl";

import { cameraKey } from "./cameraKeys";
import styles from "./CamerasCard.module.css";

/** The cameras on Home, live side by side; OK on one fills the screen with it. */
export const CamerasCard = ({
  env,
  cameras,
  names,
  place,
  visible,
  active,
}: {
  /** False while anything lies over Home. */
  active: boolean;
  cameras: readonly Camera[];
  env: HomeEnvironment;
  names: Readonly<Record<string, string>>;
  place: CameraPlace;
  visible: boolean;
}) => {
  const { t } = useTranslation();
  return (
    <div class={styles.card} data-place={place} data-count={cameras.length} aria-label={t("cameras.title")}>
      <GlassSurface place={place + cameras.length} />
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
          <span class={styles.caption}>
            <i class={styles.live} aria-hidden="true" />
            <bdi>{cameraName(camera, names)}</bdi>
          </span>
        </HomeControl>
      ))}
    </div>
  );
};
