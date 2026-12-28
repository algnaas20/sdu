import { createPortal } from "preact/compat";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";

import { CameraPicture } from "../../../shared/cameras/CameraPicture/CameraPicture";
import { type Camera, type CameraEvent, cameraName } from "../../../shared/cameras/cameras";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { tvSystem } from "../../../shared/tvSystem";
import { formatTime } from "../SaduDashboard/dashboardData";

import { CameraBar } from "./CameraBar";
import { CameraLog } from "./CameraLog";
import styles from "./CamerasPage.module.css";
import { CameraTuning } from "./CameraTuning";
import type { TunePreferences } from "./tuneRows";
import { type CamerasView, turnCameras } from "./turnCameras";

/** The words over the picture go by themselves; any key brings them back. */
const WORDS_MS = 5000;
/** A recording begins a little before the recorder noticed anything, and ends a little after. */
const BEFORE_MS = 5000;
const AFTER_MS = 10_000;

const hintsOf = (view: CamerasView, several: boolean) => {
  if (view.side === "log") {
    return ["cameras.hintPlay", "cameras.hintBack"] as const;
  }
  if (view.side === "tune") {
    return ["cameras.hintChange", "cameras.hintBack"] as const;
  }
  if (view.zoom) {
    return ["cameras.hintPan", "cameras.hintButtons", "cameras.hintBack"] as const;
  }
  return several
    ? (["cameras.hintOther", "cameras.hintButtons", "cameras.hintBack"] as const)
    : (["cameras.hintButtons", "cameras.hintBack"] as const);
};

/**
 * The cameras over the whole screen: one, or all of them beside each other, what they saw, and what can be set. Everything
 * with the arrows, OK and Back.
 */
export const CamerasPage = ({
  cameras,
  preferences,
  first,
  now,
  onClose,
  onPreferences,
  onSettings,
}: {
  cameras: readonly Camera[];
  first: number;
  now: number;
  onClose(): void;
  onPreferences(change: Partial<TunePreferences>): void;
  /** To the settings of all cameras, from this one. */
  onSettings(channel: number): void;
  preferences: TunePreferences;
}) => {
  const { t } = useTranslation();
  const page = useRef<HTMLDivElement>(null);
  const names = preferences.saduCameraNames;
  const [view, setView] = useState<CamerasView>(() => ({
    at: Math.max(
      0,
      cameras.findIndex((camera) => camera.channel === first),
    ),
    all: false,
    line: 0,
  }));
  const [events, setEvents] = useState<readonly CameraEvent[]>([]);
  const [words, setWords] = useState(0);
  const tuneKeys = useRef<((key: string) => void) | null>(null);
  const outside = tvSystem().cameras?.outside === true;
  const latest = useRef({ view, events });
  latest.current = { view, events };

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-cameras", outside ? "outside" : "inside");
    page.current?.focus();
    return () => root.removeAttribute("data-cameras");
  }, [outside]);
  const channels = cameras.map((camera) => camera.channel).join();
  useEffect(() => {
    const read = () =>
      setEvents(
        (tvSystem().cameras?.events() ?? []).filter((event) => channels.split(",").includes(String(event.channel))),
      );
    read();
    return tvSystem().cameras?.subscribe(read);
  }, [channels]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setWords(-1);
      // Buttons nobody presses go as well; a list or a setting stays as long as he reads it.
      setView((before) => (before.bar && !before.side ? { ...before, bar: undefined } : before));
    }, WORDS_MS);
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
      const { view: before, events: seen } = latest.current;
      const next = turnCameras(before, event, cameras.length, seen);
      if (!next) {
        onClose();
      } else if (next.settings) {
        onSettings(cameras[next.at].channel);
      } else if (before.side === "tune" && next.side === "tune") {
        tuneKeys.current?.(event.key);
      } else {
        setView(next);
      }
    };
    window.addEventListener("keydown", handle, true);
    return () => window.removeEventListener("keydown", handle, true);
  }, [cameras, onClose, onSettings]);

  const played = view.play;
  const one =
    (played ? cameras.find((camera) => camera.channel === played.channel) : cameras[view.at]) ?? cameras[0];
  const shown = view.all ? cameras : [one];
  const saying = words >= 0 || view.side !== undefined;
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
              zoom={view.zoom}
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
      {view.side === "log" && <CameraLog events={events} names={names} at={view.line} now={now} />}
      {view.side === "tune" && (
        <CameraTuning camera={one} preferences={preferences} keys={tuneKeys} onPreferences={onPreferences} />
      )}
      {view.bar && !view.side && (
        <CameraBar at={view.bar} times={view.zoom?.times ?? 1} several={cameras.length > 1} />
      )}
      {saying && !(view.bar && !view.side) && (
        <p class={styles.hints}>
          {hintsOf(view, cameras.length > 1).map((hint) => (
            <span key={hint}>{t(hint)}</span>
          ))}
        </p>
      )}
    </div>,
    document.body,
  );
};
