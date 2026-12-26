import { CarFront, UserRound, Waves } from "lucide-preact";

import { type CameraEvent, cameraName } from "../../../shared/cameras/cameras";
import { eventParts } from "../../../shared/cameras/eventText";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { formatFullDate, formatTime } from "../SaduDashboard/dashboardData";

import styles from "./CamerasPage.module.css";

const ICONS = { car: CarFront, motion: Waves, person: UserRound } as const;
const LINES = 8;

/** What the cameras saw, the newest on top; OK plays that moment from the recorder. */
export const CameraLog = ({
  events,
  names,
  at,
  now,
}: {
  at: number;
  events: readonly CameraEvent[];
  names: Readonly<Record<string, string>>;
  now: number;
}) => {
  const { t } = useTranslation();
  const from = Math.max(0, Math.min(at - LINES + 2, events.length - LINES));
  return (
    <aside class={styles.side} aria-label={t("cameras.log")}>
      <h2>{t("cameras.log")}</h2>
      {!events.length && <p>{t("cameras.logEmpty")}</p>}
      <ul>
        {events.slice(from, from + LINES).map((event, index) => {
          const { kind, lasted, today } = eventParts(event, now);
          const Icon = ICONS[event.kind];
          return (
            <li key={event.from + ":" + event.channel + event.kind} data-chosen={from + index === at ? "" : undefined}>
              <Icon size={34} />
              <span>
                <strong>
                  {t(kind)} · <bdi>{cameraName(event, names)}</bdi>
                </strong>
                <small>
                  {!today && formatFullDate(event.from) + " "}
                  {formatTime(event.from)} · {t(lasted.key, { count: lasted.count })}
                </small>
              </span>
            </li>
          );
        })}
      </ul>
    </aside>
  );
};
