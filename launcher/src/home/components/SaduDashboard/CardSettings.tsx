import { ChevronRight } from "lucide-preact";

import { useTranslation } from "../../../shared/i18n/useTranslation";
import { Icon } from "../../../shared/icons/Icon/Icon";

import type { CardChoice } from "./cardChoices";
import styles from "./CardSettings.module.css";

/** The settings of a card at the foot of its own sheet: OK turns one to its next value, or leads to its row in Settings. */
export const CardSettings = ({
  beside = false,
  choices,
  onPress,
}: {
  /** In the head of the sheet and not at its foot. */
  beside?: boolean;
  choices: readonly CardChoice[];
  onPress(choice: CardChoice): void;
}) => {
  const { t } = useTranslation();
  return (
    <div class={styles.choices} data-beside={beside ? "" : undefined} role="group" aria-label={t("common.settings")}>
      {choices.map((choice) => (
        <button key={choice.id} type="button" class={styles.choice} data-card-stop onClick={() => onPress(choice)}>
          <span>{t(choice.title)}</span>
          {choice.value && <b>{"keys" in choice.value ? choice.value.keys.map((key) => t(key)).join(" · ") : <bdi>{choice.value.text}</bdi>}</b>}
          {!choice.value && <Icon icon={ChevronRight} mirrorInRtl />}
        </button>
      ))}
    </div>
  );
};
