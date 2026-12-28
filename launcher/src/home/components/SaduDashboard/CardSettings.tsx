import { Settings } from "lucide-preact";

import { useTranslation } from "../../../shared/i18n/useTranslation";
import { Icon } from "../../../shared/icons/Icon/Icon";

import styles from "./CardSettings.module.css";

/** The way into the settings of a card, at the same place in every sheet. */
export const CardSettings = ({ label, onPress }: { label?: string; onPress(): void }) => {
  const { t } = useTranslation();
  return (
    <button type="button" class={styles.choice} data-card-stop onClick={onPress}>
      <Icon icon={Settings} />
      <span>{label ?? t("card.settings")}</span>
    </button>
  );
};
