import { useEffect, useRef, useState } from "preact/hooks";

import { useTranslation } from "../../i18n/useTranslation";
import { tvSystem } from "../../tvSystem";
import type { CameraClip, PictureState } from "../cameras";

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
  active,
}: {
  active: boolean;
  behind?: boolean;
  channel: number;
  clip?: CameraClip;
  sharp?: boolean;
}) => {
  const { t } = useTranslation();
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
      <span ref={box} class={styles.box} />
    </span>
  );
};
