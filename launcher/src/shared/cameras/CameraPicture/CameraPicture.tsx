import { useEffect, useRef, useState } from "preact/hooks";

import { useStore } from "../../hooks/useStore";
import { useTranslation } from "../../i18n/useTranslation";
import { greeting } from "../../mark/greeting";
import { tvSystem } from "../../tvSystem";
import type { CameraClip, CameraZoom, PictureState } from "../cameras";

import styles from "./CameraPicture.module.css";

const NOTES = { lost: "cameras.lost", soon: "cameras.soon", waiting: "cameras.waiting" } as const;

/**
 * One camera, live. On Android the app draws it over this box, so nothing of the page may lie on it: whatever covers the
 * box takes `active` away first.
 */
export const CameraPicture = ({
  channel,
  sharp = false,
  behind = false,
  clip,
  zoom,
  active: wanted,
}: {
  active: boolean;
  behind?: boolean;
  channel: number;
  clip?: CameraClip;
  sharp?: boolean;
  zoom?: CameraZoom;
}) => {
  const { t } = useTranslation();
  const active = !useStore(greeting) && wanted;
  const box = useRef<HTMLSpanElement>(null);
  const [state, setState] = useState<PictureState>("waiting");
  const from = clip?.from;
  const to = clip?.to;
  useEffect(() => {
    const node = box.current;
    const cameras = tvSystem().cameras;
    if (!active || !node || !cameras) {
      return;
    }
    setState("waiting");
    return cameras.mount(node, {
      channel,
      sharp,
      behind,
      clip: from && to ? { from, to } : undefined,
      onState: setState,
    });
  }, [active, behind, channel, from, sharp, to]);
  // While the recording cannot be played yet: the still the recorder took when it saw something.
  const [still, setStill] = useState<string>();
  const waits = active && state === "soon" && from !== undefined;
  useEffect(() => {
    if (!waits) {
      return;
    }
    let here = true;
    void tvSystem()
      .cameras?.moment(channel, from)
      .then((address) => {
        if (here) {
          setStill(address);
        }
      });
    return () => {
      here = false;
      setStill(undefined);
    };
  }, [channel, from, waits]);
  return (
    <span class={styles.picture} data-camera={channel} data-state={state} data-behind={behind ? "" : undefined}>
      {still && <img class={styles.still} src={still} alt="" onError={() => setStill(undefined)} />}
      <span class={styles.note} role="status">
        {active && state !== "live" && t(NOTES[state])}
      </span>
      <span
        ref={box}
        class={styles.box}
        style={
          zoom && {
            transform: `scale(${zoom.times}) translate(${(0.5 - zoom.x) * 100}%, ${(0.5 - zoom.y) * 100}%)`,
          }
        }
      />
    </span>
  );
};
