import type { ComponentChildren } from "preact";

import styles from "./SettingsGroup.module.css";

interface Props {
  children: ComponentChildren;
  hidden?: boolean;
  id?: string;
  label?: string;
}

/** Rows that belong together, on one card. */
export const SettingsGroup = ({ children, hidden, id, label }: Props) => (
  <section class={styles.group} hidden={hidden} aria-label={label}>
    {label && <h3 class={styles.label}>{label}</h3>}
    <div id={id} class={styles.card}>
      {children}
    </div>
  </section>
);
