import { useEffect, useRef, useState } from "preact/hooks";

import { useStore } from "../../hooks/useStore";
import { useTranslation } from "../../i18n/useTranslation";
import { greeting } from "../../mark/greeting";
import { tvSystem } from "../../tvSystem";
import type { CameraClip, CameraZoom, PictureState } from "../cameras";

import styles from "./CameraPicture.module.css";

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
  return (
    <span class={styles.picture} data-camera={channel} data-state={state} data-behind={behind ? "" : undefined}>
      <span class={styles.note} role="status">
        {active && state !== "live" && t(state === "lost" ? "cameras.lost" : "cameras.waiting")}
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
