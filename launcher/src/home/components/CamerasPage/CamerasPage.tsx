import { createPortal } from "preact/compat";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";

import { CameraPicture } from "../../../shared/cameras/CameraPicture/CameraPicture";
import { type Camera, type CameraEvent, cameraName } from "../../../shared/cameras/cameras";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { tvSystem } from "../../../shared/tvSystem";
import { formatTime } from "../SaduDashboard/dashboardData";

import { CameraLog } from "./CameraLog";
import styles from "./CamerasPage.module.css";
import { type CamerasView, turnCameras } from "./turnCameras";

/** The words over the picture go by themselves; any key brings them back. */
const WORDS_MS = 5000;
/** A recording begins a little before the recorder noticed anything, and ends a little after. */
const BEFORE_MS = 5000;
const AFTER_MS = 10_000;

/**
 * The cameras over the whole screen: one, or all of them beside each other, and what they saw. Everything with the arrows,
 * OK and Back.
 */
export const CamerasPage = ({
  cameras,
  names,
  first,
  now,
  onClose,
}: {
  cameras: readonly Camera[];
  first: number;
  names: Readonly<Record<string, string>>;
  now: number;
  onClose(): void;
}) => {
  const { t } = useTranslation();
  const page = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<CamerasView>(() => ({
    at: Math.max(
      0,
      cameras.findIndex((camera) => camera.channel === first),
    ),
    all: false,
  }));
  const [events, setEvents] = useState<readonly CameraEvent[]>([]);
  const [words, setWords] = useState(0);
  const outside = tvSystem().cameras?.outside === true;
  const latest = useRef({ view, events });
  latest.current = { view, events };

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-cameras", outside ? "outside" : "inside");
    page.current?.focus();
    return () => root.removeAttribute("data-cameras");
  }, [outside]);
  useEffect(() => {
    const read = () => {
      const seen = tvSystem().cameras?.events() ?? [];
      setEvents(seen.filter((event) => cameras.some((camera) => camera.channel === event.channel)));
    };
    read();
    return tvSystem().cameras?.subscribe(read);
  }, [cameras]);
  useEffect(() => {
    const timer = window.setTimeout(() => setWords(-1), WORDS_MS);
    return () => window.clearTimeout(timer);
  }, [words, view]);
  useLayoutEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (event.key === "Home") {
        onClose();
        return;
      }
      event.stopImmediatePropagation();
      event.preventDefault();
      setWords(Date.now());
      const next = turnCameras(latest.current.view, event, cameras.length, latest.current.events);
      if (next) {
        setView(next);
      } else {
        onClose();
      }
    };
    window.addEventListener("keydown", handle, true);
    return () => window.removeEventListener("keydown", handle, true);
  }, [cameras.length, onClose]);

  const played = view.play;
  const one = played ? cameras.find((camera) => camera.channel === played.channel) : cameras[view.at];
  const shown = view.all ? cameras : [one ?? cameras[0]];
  const saying = words >= 0 || view.log !== undefined;
  return createPortal(
    <div
      ref={page}
      class={styles.page}
      role="dialog"
      aria-label={t("cameras.title")}
      tabIndex={-1}
      data-no-mark
      data-outside={outside ? "" : undefined}
    >
      <div class={styles.pictures} data-count={shown.length}>
        {shown.map((camera, index) => (
          <div key={camera.channel} class={styles.frame} data-chosen={view.all && index === view.at ? "" : undefined}>
            <CameraPicture
              channel={camera.channel}
              behind
              sharp={shown.length === 1}
              clip={
                played && {
                  from: played.from - BEFORE_MS,
                  to: (played.to ?? played.from) + AFTER_MS,
                }
              }
              active
            />
            {(saying || view.all) && (
              <span class={styles.name}>
                <i class={styles.live} data-recorded={played ? "" : undefined} aria-hidden="true" />
                <bdi>{cameraName(camera, names)}</bdi>
                {played && <small>{t("cameras.recorded", { time: formatTime(played.from) })}</small>}
              </span>
            )}
          </div>
        ))}
      </div>
      {saying && <time class={styles.clock}>{formatTime(now)}</time>}
      {view.log !== undefined && <CameraLog events={events} names={names} at={view.log} now={now} />}
      {saying && (
        <p class={styles.hints}>
          {cameras.length > 1 && <span>‹ › {t("cameras.hintOther")}</span>}
          {cameras.length > 1 && !played && <span>{t(view.all ? "cameras.hintOne" : "cameras.hintAll")}</span>}
          {view.log === undefined && <span>▾ {t("cameras.hintLog")}</span>}
          <span>{t("cameras.hintBack")}</span>
        </p>
      )}
    </div>,
    document.body,
  );
};
