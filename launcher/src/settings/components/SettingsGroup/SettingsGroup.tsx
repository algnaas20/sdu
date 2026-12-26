import type { ComponentChildren } from "preact";

import styles from "./SettingsGroup.module.css";

interface Props {
  children: ComponentChildren;
  hidden?: boolean;
  id?: string;
  label?: string;
  /** Short rows, two beside each other. */
  pairs?: boolean;
}

/** Rows that belong together, on one card. */
export const SettingsGroup = ({ children, hidden, id, label, pairs }: Props) => (
  <section class={styles.group} hidden={hidden} aria-label={label}>
    {label && <h3 class={styles.label}>{label}</h3>}
    <div id={id} class={pairs ? styles.pairs : styles.card}>
      {children}
    </div>
  </section>
);
