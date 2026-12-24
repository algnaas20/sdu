import { Check } from "lucide-preact";

import { Icon } from "../../icons/Icon/Icon";

import styles from "./SelectionIndicator.module.css";

export const SelectionIndicator = () => (
  <div class={styles.indicator} data-selection-indicator aria-hidden="true">
    <Icon icon={Check} />
  </div>
);
