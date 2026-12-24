import { Shield } from "lucide-preact";
import { useState } from "preact/hooks";

import { Icon } from "../../../shared/icons/Icon/Icon";

import { type Team, teamLogo } from "./dashboardData";
import styles from "./SaduDashboard.module.css";

export const TeamBadge = ({ team }: { team: Team }) => {
  const logo = teamLogo(team);
  // ESPN names an address for every team and has no picture at some of them.
  const [missing, setMissing] = useState<string>();
  return logo && logo !== missing ? (
    <img class={styles.teamBadge} src={logo} alt="" onError={() => setMissing(logo)} />
  ) : (
    <span class={styles.teamBadge}>
      <Icon icon={Shield} />
    </span>
  );
};
