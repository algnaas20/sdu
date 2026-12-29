import type { ComponentChildren } from "preact";

import { Sun } from "./Sun";
import styles from "./Wait.module.css";

/** A page that has nothing to show yet: the sun over the words that say what it waits for. */
export const Wait = ({ children, class: className }: { children: ComponentChildren; class?: string }) => (
  <p class={(className ? className + " " : "") + styles.wait} role="status">
    <Sun waiting screen />
    <span>{children}</span>
  </p>
);
