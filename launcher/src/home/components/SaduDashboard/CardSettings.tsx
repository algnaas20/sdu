import { Settings } from "lucide-preact";
import type { RefObject } from "preact";

import { useTranslation } from "../../../shared/i18n/useTranslation";
import { Icon } from "../../../shared/icons/Icon/Icon";

import styles from "./CardSettings.module.css";

/** The way into the settings of a card, at the same place in every sheet; lit while they are open in it. */
export const CardSettings = ({
  button,
  open,
  onPress,
}: {
  button: RefObject<HTMLButtonElement>;
  onPress(): void;
  open: boolean;
}) => {
  const { t } = useTranslation();
  return (
    <button ref={button} type="button" class={styles.choice} data-card-stop aria-expanded={open} onClick={onPress}>
      <Icon icon={Settings} />
      <span>{t("card.settings")}</span>
    </button>
  );
};
