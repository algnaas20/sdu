import type { LucideIcon } from "lucide-preact";

import { Icon } from "../../../shared/icons/Icon/Icon";
import { SettingsControl } from "../../components/SettingsControl/SettingsControl";

import styles from "./SettingsCategory.module.css";

interface Props {
  current: boolean;
  expanded: boolean;
  focusKey: string;
  icon: LucideIcon;
  /** What is in it, in a few words. */
  inside: string;
  label: string;
  onSelect(): void;
}

/** One section on the rail: a round piece of glass and its name. */
export const SettingsCategory = ({ current, expanded, focusKey, icon, inside, label, onSelect }: Props) => (
  <SettingsControl
    class={styles.item}
    data-current={current ? "true" : undefined}
    focusKey={focusKey}
    role="button"
    aria-label={label}
    aria-expanded={expanded}
    onClick={onSelect}
  >
    <span class={styles.icon}>
      <Icon icon={icon} />
    </span>
    <span class={styles.words}>
      <strong>{label}</strong>
      <small>{inside}</small>
    </span>
  </SettingsControl>
);
