import { SettingsControl } from "../SettingsControl/SettingsControl";

import styles from "./SettingsToggle.module.css";

interface Props {
  checked: boolean;
  disabled?: boolean;
  focusKey: string;
  label: string;
  onChange(checked: boolean): void;
}

/** The whole row turns it, as in the menu on the remote's Settings key: the control lies over its row. */
export const SettingsToggle = ({ checked, disabled, focusKey, label, onChange }: Props) => (
  <SettingsControl
    class={styles.control}
    focusKey={focusKey}
    role="switch"
    aria-checked={checked}
    aria-disabled={disabled}
    aria-label={label}
    onClick={() => {
      if (!disabled) {
        onChange(!checked);
      }
    }}
  >
    <span class={styles.track} aria-hidden="true" data-settings-toggle-part="track">
      <span class={styles.thumb} data-settings-toggle-part="thumb" />
    </span>
  </SettingsControl>
);
