import type { MutableRef } from "preact/hooks";
import { useEffect, useImperativeHandle, useRef, useState } from "preact/hooks";

import { type Camera, cameraName, type CameraTune } from "../../../shared/cameras/cameras";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { tvSystem } from "../../../shared/tvSystem";

import styles from "./CamerasPage.module.css";
import { type TunePreferences, type TuneRow, tuneRows } from "./tuneRows";
import { TuneShare } from "./TuneShare";

/** Several presses on a slider are one word to the camera. */
const SEND_MS = 450;

/** Everything that can be set for the camera on the screen: what SDU does with it, and what the camera itself offers. */
export const CameraTuning = ({
  camera,
  preferences,
  keys,
  onPreferences,
}: {
  camera: Camera;
  /** Where the page hands on the keys while this is open. */
  keys: MutableRef<((key: string) => void) | null>;
  onPreferences(change: Partial<TunePreferences>): void;
  preferences: TunePreferences;
}) => {
  const { t } = useTranslation();
  const [at, setAt] = useState(0);
  const [tune, setTune] = useState<CameraTune>();
  const [refused, setRefused] = useState(false);
  const waiting = useRef<{ change: CameraTune; timer: number }>();
  const { channel } = camera;
  useEffect(() => {
    let here = true;
    setTune(undefined);
    setRefused(false);
    void tvSystem()
      .cameras?.tunes(channel)
      .then((now) => {
        if (here) {
          setTune(now);
        }
      });
    return () => {
      here = false;
    };
  }, [channel]);
  const send = (change: CameraTune) => {
    window.clearTimeout(waiting.current?.timer);
    const all = { ...waiting.current?.change, ...change };
    const before = tune;
    setTune({ ...tune, ...change });
    waiting.current = {
      change: all,
      timer: window.setTimeout(() => {
        waiting.current = undefined;
        void tvSystem()
          .cameras?.tune(channel, all)
          .then((taken) => {
            setRefused(!taken);
            if (!taken) {
              setTune(before);
            }
          });
      }, SEND_MS),
    };
  };
  const rows = tuneRows(channel, preferences, tune, t);
  const press = (row: TuneRow, step: -1 | 1) => {
    const change = row.change(step);
    if ("own" in change) {
      onPreferences(change.own);
    } else {
      send(change.camera);
    }
  };
  useImperativeHandle(keys, () => (key: string) => {
    if (key === "ArrowUp") {
      setAt(Math.max(0, at - 1));
    } else if (key === "ArrowDown") {
      setAt(Math.min(rows.length - 1, at + 1));
    } else {
      // More lies to the left, as Arabic reads.
      press(rows[Math.min(at, rows.length - 1)], key === "ArrowRight" ? -1 : 1);
    }
  });
  return (
    <aside class={styles.side} aria-label={t("cameras.tune")}>
      <h2>{t("cameras.tuneOf", { name: cameraName(camera, preferences.saduCameraNames) })}</h2>
      <ul>
        {rows.map(({ id, title, value }, index) => (
          <li key={id} class={styles.setting} data-chosen={index === at ? "" : undefined}>
            <strong>{t(title)}</strong>
            <TuneShare value={value} />
          </li>
        ))}
      </ul>
      {(refused || !tune) && <p>{t(refused ? "cameras.tuneRefused" : "cameras.tuneLocked")}</p>}
    </aside>
  );
};
