import type { LucideIcon } from "lucide-preact";
import type { ComponentChildren } from "preact";

import { Icon } from "../../../shared/icons/Icon/Icon";
import { SettingsHeading } from "../SettingsHeading/SettingsHeading";

import styles from "./SettingsField.module.css";

interface Props {
  children: ComponentChildren;
  /** What it does. It stands at the foot of the panel while the remote is on this row (SettingsHelp). */
  description?: ComponentChildren;
  details?: ComponentChildren;
  detailsHidden?: boolean;
  hidden?: boolean;
  icon?: LucideIcon;
  /** Switched on: its icon is lit. */
  on?: boolean;
  /** What it stands on now, always seen under its name. */
  status?: ComponentChildren;
  title: string;
}

/** One row of a settings card: icon, name, control. */
export const SettingsField = ({
  children,
  description,
  details,
  detailsHidden,
  hidden,
  icon,
  on,
  status,
  title,
}: Props) => (
  <section class={styles.field} hidden={hidden} data-settings-field data-on={on ? "true" : undefined}>
    <div class={styles.line}>
      {icon && (
        <span class={styles.icon}>
          <Icon icon={icon} />
        </span>
      )}
      <SettingsHeading class={styles.heading} title={title} description={description} variant="section">
        {status !== undefined && (
          <div class={styles.status} data-settings-field-status>
            {status}
          </div>
        )}
      </SettingsHeading>
      <div class={styles.controls} data-settings-field-controls>
        {children}
      </div>
    </div>
    {details !== undefined && (
      <div class={styles.details} hidden={detailsHidden} data-settings-field-details>
        {details}
      </div>
    )}
  </section>
);
