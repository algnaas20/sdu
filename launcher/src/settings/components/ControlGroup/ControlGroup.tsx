import type { ComponentChildren } from "preact";

import styles from "./ControlGroup.module.css";

interface Props {
  children: ComponentChildren;
  /** Which one is chosen, counted from the first: a light lies under it and slides there. */
  chosen?: number;
  columns?: number;
  id: string;
  label?: string;
}

export const ControlGroup = ({ id, label, chosen = -1, columns, children }: Props) => (
  <div
    id={id}
    class={columns ? styles.choices : styles.group}
    style={columns ? ({ "--columns": columns, "--chosen": Math.max(0, chosen) }) : undefined}
    data-settings-control-group
    data-columns={columns}
    role={label ? "group" : undefined}
    aria-label={label}
  >
    {columns && chosen >= 0 ? <i class={styles.light} aria-hidden="true" /> : null}
    {children}
  </div>
);
