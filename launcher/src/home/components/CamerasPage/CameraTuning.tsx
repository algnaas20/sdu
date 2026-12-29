import type { MutableRef } from "preact/hooks";
import { useEffect, useImperativeHandle, useRef, useState } from "preact/hooks";

import { type Camera, cameraName, type CameraTune } from "../../../shared/cameras/cameras";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { tvSystem } from "../../../shared/tvSystem";

import styles from "./CamerasPage.module.css";
import { type TuneRow, tuneRows } from "./tuneRows";
import { TuneShare } from "./TuneShare";

/** Several presses on a slider are one word to the camera. */
const SEND_MS = 450;

/** The picture of the camera on the screen, as far as the camera itself can be told. */
export const CameraTuning = ({
  camera,
  names,
  keys,
}: {
  camera: Camera;
  /** Where the page hands on the keys while this is open. */
  keys: MutableRef<((key: string) => void) | null>;
  names: Readonly<Record<string, string>>;
}) => {
  const { t } = useTranslation();
  const [at, setAt] = useState(0);
  /** Null: it has nothing that can be changed from here, or did not answer. */
  const [tune, setTune] = useState<CameraTune | null>();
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
          setTune(now ?? null);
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
  const rows = tuneRows(tune ?? undefined);
  const silent = tune === undefined ? "cameras.asking" : "cameras.tuneNone";
  const press = (row: TuneRow, step: -1 | 1) => {
    send(row.change(step));
  };
  useImperativeHandle(keys, () => (key: string) => {
    if (key === "ArrowUp") {
      setAt(Math.max(0, at - 1));
    } else if (key === "ArrowDown") {
      setAt(Math.max(0, Math.min(rows.length - 1, at + 1)));
    } else if (rows.length) {
      // More lies to the left, as Arabic reads.
      press(rows[Math.min(at, rows.length - 1)], key === "ArrowRight" ? -1 : 1);
    }
  });
  return (
    <aside class={styles.side} aria-label={t("cameras.tune")}>
      <h2>{t("cameras.tuneOf", { name: cameraName(camera, names) })}</h2>
      <ul>
        {rows.map(({ id, title, value }, index) => (
          <li key={id} class={styles.setting} data-chosen={index === at ? "" : undefined}>
            <strong>{t(title)}</strong>
            <TuneShare value={value} />
          </li>
        ))}
      </ul>
      {(refused || !tune) && <p>{t(refused ? "cameras.tuneRefused" : silent)}</p>}
    </aside>
  );
};
