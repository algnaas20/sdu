import styles from "./SaduDashboard.module.css";
import { remainingText, useSecondTime } from "./useSecondTime";

export const SecondCountdown = ({ active, target }: { active: boolean; target: number }) => {
  const now = useSecondTime(active);
  return (
    <b class={styles.matchTimer} data-match-countdown dir="ltr">
      {remainingText(target, now)}
    </b>
  );
};
