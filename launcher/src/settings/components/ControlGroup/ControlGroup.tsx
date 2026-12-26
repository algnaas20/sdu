import type { ComponentChildren } from "preact";

import { rowKey } from "../../../shared/navigation/createNavigation";
import { useSettingsNavigationOwner } from "../../hooks/useSettingsNavigationOwner";
import { SettingsControl } from "../SettingsControl/SettingsControl";

import styles from "./ControlGroup.module.css";
import { pressRow, SettingsRow } from "./row";

interface Props {
  children: ComponentChildren;
  /** Which of the choices is on, for the light under it. */
  chosen?: number;
  /** A bar of choices, so many beside each other; without it the buttons stand for themselves. */
  columns?: number;
  id: string;
  label?: string;
  /** Not on a row of its own: each button is a stop. */
  loose?: boolean;
}

/**
 * The buttons or choices of one row. For the remote the whole row is one stop, as in the TV's own settings: up and down go
 * from row to row in a straight line, and only OK (or the arrow towards them) leads in among the choices.
 */
export const ControlGroup = ({ id, label, chosen = -1, columns, loose, children }: Props) => {
  const navigation = useSettingsNavigationOwner();
  const buttons = (
    <div
      id={id}
      class={columns ? styles.choices : styles.group}
      style={columns ? { "--columns": columns, "--chosen": Math.max(0, chosen) } : undefined}
      data-settings-control-group
      data-columns={columns}
      role={label ? "group" : undefined}
      aria-label={label}
      onClick={() => {
        if (columns) {
          // Chosen: he is through with this row.
          navigation.leave();
        }
      }}
    >
      {columns && chosen >= 0 ? <i class={styles.light} aria-hidden="true" /> : null}
      {children}
    </div>
  );
  if (loose) {
    return buttons;
  }
  return (
    <>
      <SettingsControl
        class={styles.row}
        focusKey={rowKey(id)}
        role="button"
        aria-label={label}
        data-row-of={id}
        onClick={() => pressRow(navigation, id, columns !== undefined)}
      />
      <SettingsRow.Provider value={id}>{buttons}</SettingsRow.Provider>
    </>
  );
};
