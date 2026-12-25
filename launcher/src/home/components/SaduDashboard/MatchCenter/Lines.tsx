import type { ComponentChildren, Ref } from "preact";

import styles from "./MatchCenter.module.css";

/** Lines under one another. More than fit are scrolled one by one, and the block inside slides after (stops.ts). */
export const Lines = ({ children, list }: { children: ComponentChildren; list?: Ref<HTMLDivElement> }) => (
  <div ref={list} class={styles.list} data-scroll>
    <div class={styles.lines}>{children}</div>
  </div>
);
