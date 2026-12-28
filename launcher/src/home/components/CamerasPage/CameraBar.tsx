import { Grid2x2, History, ScanSearch, Settings, SlidersHorizontal, ZoomIn } from "lucide-preact";

import { useTranslation } from "../../../shared/i18n/useTranslation";

import styles from "./CamerasPage.module.css";
import type { Button } from "./turnCameras";

const ICONS = {
  all: Grid2x2,
  clear: ScanSearch,
  log: History,
  settings: Settings,
  tune: SlidersHorizontal,
  zoom: ZoomIn,
} as const;

/** The buttons of the large picture, round glass as in SDU's other menus. */
export const CameraBar = ({ at, buttons, times }: { at: Button; buttons: readonly Button[]; times: number }) => {
  const { t } = useTranslation();
  return (
    <div class={styles.bar} role="toolbar">
      {buttons.map((button) => {
        const Icon = ICONS[button];
        return (
          <span key={button} class={styles.button} data-chosen={button === at ? "" : undefined}>
            <i>
              <Icon size={38} />
            </i>
            {button === "zoom" && times > 1 ? t("cameras.zoomed", { times }) : t(`cameras.${button}`)}
          </span>
        );
      })}
    </div>
  );
};
