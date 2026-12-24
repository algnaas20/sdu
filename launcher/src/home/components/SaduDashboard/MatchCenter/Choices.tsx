import type { ComponentChildren } from "preact";

import styles from "./MatchCenter.module.css";

/** One row of buttons above a page: left and right turn it at once, down goes into what it shows. */
export const Choices = <T extends string>({
  options,
  value,
  onChoose,
}: {
  onChoose(value: T): void;
  options: readonly { readonly label: ComponentChildren; readonly value: T }[];
  value: T;
}) => (
  <div class={styles.choices} role="tablist">
    {options.map((option) => (
      <span
        key={option.value}
        role="tab"
        tabIndex={-1}
        aria-selected={option.value === value}
        data-choice={option.value}
        data-stop
        onClick={() => onChoose(option.value)}
      >
        {option.label}
      </span>
    ))}
  </div>
);
