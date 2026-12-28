import { Grid2x2, History, Settings, SlidersHorizontal, ZoomIn } from "lucide-preact";

import { useTranslation } from "../../../shared/i18n/useTranslation";

import styles from "./CamerasPage.module.css";
import { type Button, BUTTONS } from "./turnCameras";

const ICONS = { all: Grid2x2, log: History, settings: Settings, tune: SlidersHorizontal, zoom: ZoomIn } as const;

/** The buttons of the large picture, round glass as in SDU's other menus. */
export const CameraBar = ({ at, times, several }: { at: Button; several: boolean; times: number }) => {
  const { t } = useTranslation();
  return (
    <div class={styles.bar} role="toolbar">
      {BUTTONS.filter((button) => button !== "all" || several).map((button) => {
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
