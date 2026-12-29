import { createPortal } from "preact/compat";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";

import { CameraPicture } from "../../../shared/cameras/CameraPicture/CameraPicture";
import { type Camera, type CameraEvent, cameraName } from "../../../shared/cameras/cameras";
import { mergeEvents } from "../../../shared/cameras/recorderText";
import { zoneShown } from "../../../shared/cameras/zoneShown";
import { inCardSettings } from "../../../shared/cardSettings";
import { useSoon } from "../../../shared/hooks/useSoon";
import { useStore } from "../../../shared/hooks/useStore";
import type { MessageKey } from "../../../shared/i18n/catalogues";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { tvSystem } from "../../../shared/tvSystem";
import { CardSettingsPlace } from "../SaduDashboard/CardSettingsPlace";
import { formatTime } from "../SaduDashboard/dashboardData";

import { CameraBar } from "./CameraBar";
import { CameraClear } from "./CameraClear";
import { CameraLog } from "./CameraLog";
import styles from "./CamerasPage.module.css";
import { CameraTuning } from "./CameraTuning";
import { buttonsOf, type CamerasView, turnCameras } from "./turnCameras";

/** The words over the picture go by themselves; any key brings them back. */
const WORDS_MS = 5000;
/** A recording begins a little before the recorder noticed anything, and ends a little after. */
const BEFORE_MS = 5000;
const AFTER_MS = 10_000;
/** The buttons are there, and the settings are one of them. */
const SETTINGS_SOON_MS = 250;
/** So far back the list of what happened reaches. */
const KEPT_MS = 3 * 86_400_000;

const hintsOf = (view: CamerasView, several: boolean): readonly MessageKey[] => {
  if (view.clear) {
    return ["cameras.hintLive"] as const;
  }
  if (view.side === "settings") {
    return [];
  }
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
  names,
  first,
  now,
  onClose,
  onSetting,
}: {
  cameras: readonly Camera[];
  first: number;
  /** What he calls them, by channel. */
  names: Readonly<Record<string, string>>;
  now: number;
  onClose(): void;
  /** Whether the settings of the cameras stand open beside the picture. */
  onSetting(open: boolean): void;
}) => {
  const { t } = useTranslation();
  const page = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<CamerasView>(() => ({
    at: Math.max(
      0,
      cameras.findIndex((camera) => camera.channel === first),
    ),
    all: false,
    line: 0,
  }));
  const [heard, setHeard] = useState<readonly CameraEvent[]>([]);
  const [kept, setKept] = useState<readonly CameraEvent[]>([]);
  const events = useMemo(() => mergeEvents(heard, kept), [heard, kept]);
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
  const setting = view.side === "settings";
  useEffect(() => onSetting(setting), [onSetting, setting]);
  const settingsSoon = useSoon(view.bar !== undefined, SETTINGS_SOON_MS);
  // Placed anew or hidden in the settings: the picture he looks at stays, wherever it stands now.
  const looksAt = useRef<number>();
  useLayoutEffect(() => {
    const at = channels.split(",").indexOf(String(looksAt.current));
    setView((before) => (at >= 0 && at !== before.at ? { ...before, at } : before));
  }, [channels]);
  useEffect(() => {
    const read = () =>
      setHeard(
        (tvSystem().cameras?.events() ?? []).filter((event) => channels.split(",").includes(String(event.channel))),
      );
    read();
    return tvSystem().cameras?.subscribe(read);
  }, [channels]);
  // While he chooses what a camera watches, that one is the large picture.
  const zone = useStore(zoneShown);
  const zoned = zone?.channel;
  useLayoutEffect(() => {
    const at = channels.split(",").indexOf(String(zoned));
    if (at >= 0) {
      setView((before) => (at === before.at ? before : { ...before, at, zoom: undefined }));
    }
  }, [channels, zoned]);
  const log = view.side === "log";
  useEffect(() => {
    if (!log) {
      return;
    }
    // The recorder is asked only when he looks: it knows of the hours this TV was asleep.
    let here = true;
    void tvSystem()
      .cameras?.clips(Date.now() - KEPT_MS, Date.now())
      .then((clips) => {
        if (here) {
          setKept(clips);
        }
      });
    return () => {
      here = false;
    };
  }, [log]);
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
      if (inCardSettings()) {
        // They stand beside the picture and take the keys themselves (settings/CardSettings).
        return;
      }
      event.stopImmediatePropagation();
      event.preventDefault();
      setWords(Date.now());
      const { view: before, events: seen } = latest.current;
      const next = turnCameras(before, event, cameras.length, seen);
      if (!next) {
        onClose();
      } else if (before.side === "tune" && next.side === "tune") {
        tuneKeys.current?.(event.key);
      } else {
        setView(next);
      }
    };
    window.addEventListener("keydown", handle, true);
    return () => window.removeEventListener("keydown", handle, true);
  }, [cameras, onClose]);

  const played = view.play;
  const one = (played ? cameras.find((camera) => camera.channel === played.channel) : cameras[view.at]) ?? cameras[0];
  looksAt.current = one?.channel;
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
            {setting && !view.zoom && zone?.street && zoned === camera.channel && (
              <span class={styles.far}>{t("cameras.zoneFar")}</span>
            )}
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
      {view.clear && view.zoom && <CameraClear channel={one.channel} zoom={view.zoom} />}
      {saying && !setting && <time class={styles.clock}>{formatTime(now)}</time>}
      {view.side === "log" && <CameraLog events={events} names={names} at={view.line} now={now} />}
      {view.side === "tune" && <CameraTuning camera={one} names={names} keys={tuneKeys} />}
      {(setting || settingsSoon) && (
        <CardSettingsPlace
          section="cameras"
          class={styles.settings}
          entered={setting}
          hidden={!setting}
          onLeave={(by) => {
            if (by === "back") {
              setView((before) => ({ ...before, side: undefined }));
              page.current?.focus();
            }
          }}
        />
      )}
      {view.bar && !view.side && (
        <CameraBar at={view.bar} times={view.zoom?.times ?? 1} buttons={buttonsOf(view, cameras.length)} />
      )}
      {saying && !setting && !(view.bar && !view.side) && (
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
