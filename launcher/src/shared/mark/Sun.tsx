import { useLayoutEffect, useRef } from "preact/hooks";

import { DotShape } from "./DotShape";
import { playScreenToSun } from "./screenToSun";
import { RAYS } from "./shapes";
import styles from "./Sun.module.css";
import { ToothShape } from "./ToothShape";

/**
 * The mark of «سمحان»: the teeth of its seen around the dot of its noon. It takes the letter size of where it stands.
 * `waiting` is the one sign of waiting in the whole launcher. The dot is a cam: it turns without a rest, and its corners
 * lift each tooth as they pass under it, the four large ones together and then the four small ones (the owner's wish,
 * D-134; he refused quarter turns with a rest, teeth that travel round, and teeth that keep a time of their own). It lives
 * only as long as the wait: nothing on Home may move for ever (tv-motion, the project's notes).
 * With `screen` it begins as one (screenToSun.ts): for a page that waits, not for the small sun in a button.
 */
export const Sun = ({ screen = false, waiting = false }: { screen?: boolean; waiting?: boolean }) => {
  const host = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (screen && host.current && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      playScreenToSun(host.current);
    }
  }, [screen]);
  return (
    <i
      class={styles.sun}
      data-sun={waiting ? "waiting" : "still"}
      data-from-screen={screen ? "true" : undefined}
      aria-hidden="true"
      ref={host}
    >
      {RAYS.map((colour, index) => (
        <b
          class={index % 2 ? styles.small : styles.large}
          key={index}
          style={{ transform: `rotate(${index * 45}deg)` }}
        >
          <i>
            <ToothShape colour={colour} />
          </i>
        </b>
      ))}
      <i class={styles.dot}>
        <DotShape />
      </i>
    </i>
  );
};
