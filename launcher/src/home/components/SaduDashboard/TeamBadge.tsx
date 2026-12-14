import { Shield } from "lucide-preact";

import { Icon } from "../../../shared/icons/Icon/Icon";

import { type Team, teamLogo } from "./dashboardData";
import styles from "./SaduDashboard.module.css";

export const TeamBadge = ({ team }: { team: Team }) => {
  const logo = teamLogo(team);
  return logo ? (
    <img class={styles.teamBadge} src={logo} alt="" />
  ) : (
    <span class={styles.teamBadge}>
      <Icon icon={Shield} />
    </span>
  );
};
