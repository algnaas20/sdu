import type { ComponentChildren } from "preact";

import styles from "./ControlGroup.module.css";

export const ControlGroup = ({
  id,
  label,
  columns,
  children,
}: {
  id: string;
  label?: string;
  columns?: number;
  children: ComponentChildren;
}) => (
  <div
    id={id}
    class={styles.group}
    data-settings-control-group
    data-columns={columns}
    role={label ? "group" : undefined}
    aria-label={label}
  >
    {children}
  </div>
);
