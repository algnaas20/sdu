import { useEffect, useState } from "preact/hooks";

import type { CameraZoom } from "../../../shared/cameras/cameras";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { tvSystem } from "../../../shared/tvSystem";

import styles from "./CamerasPage.module.css";

/** The part he looks at as one clearer still over the live picture, with a word on what it is doing until it is there. */
export const CameraClear = ({ channel, zoom }: { channel: number; zoom: CameraZoom }) => {
  const { t } = useTranslation();
  const [picture, setPicture] = useState<string | null>();
  useEffect(() => {
    let here = true;
    const got = tvSystem().cameras?.clear(channel, zoom) ?? Promise.resolve(undefined);
    void got.then((made) => {
      if (here) {
        setPicture(made ?? null);
      }
    });
    return () => {
      here = false;
      tvSystem().cameras?.live?.();
    };
  }, [channel, zoom]);
  const word = picture ? "cameras.cleared" : "cameras.clearing";
  return (
    <>
      {picture && <img class={styles.clear} src={picture} alt="" />}
      <p class={styles.word} role="status">
        {t(picture === null ? "cameras.clearNone" : word)}
      </p>
    </>
  );
};
