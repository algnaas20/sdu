import { useEffect, useRef } from "preact/hooks";

import { paintMoonFace } from "../../../../shared/turaif/turaifPainter";

import styles from "./SaduIdleCard.module.css";

const MOON = "assets/turaif/moon.webp";
const MOON_PX = 92;

/** Tonight's moon, drawn once a day. */
export const IdleMoon = ({ day }: { day: number }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const image = new Image();
    image.onload = () => canvas.current && paintMoonFace(canvas.current, image, day);
    image.src = MOON;
    return () => {
      image.onload = null;
    };
  }, [day]);
  return <canvas ref={canvas} class={styles.moon} width={MOON_PX * 2} height={MOON_PX * 2} aria-hidden="true" />;
};
