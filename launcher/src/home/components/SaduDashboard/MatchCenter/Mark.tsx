import styles from "./MatchCenter.module.css";
import { ratingLevel } from "./rating";

/** A mark out of ten, its colour saying how good it is. */
export const Mark = ({ value }: { value: number }) => (
  <i class={styles.rating} data-level={ratingLevel(value)}>
    {value.toFixed(1)}
  </i>
);
