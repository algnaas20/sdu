import { useLayoutEffect, useRef, useState } from "preact/hooks";

import { answerRemote } from "./answerRemote";
import { DotShape } from "./DotShape";
import styles from "./Name.module.css";
import {
  DOT_SIZE,
  LETTER_STROKE,
  LETTERS,
  LETTERS_LEFT,
  LETTERS_WIDTH,
  NAME_BOX,
  SAND,
  SEATS,
  SEEN,
  SMALL_TOOTH,
  TOOTH,
  type Tooth,
  TV_BOX,
  TV_PATH,
  TV_STROKE,
} from "./shapes";
import { ToothShape } from "./ToothShape";

let names = 0;

const em = (units: number) => `${(units / 100).toFixed(4)}em`;

const boxOf = ({ x, down }: Tooth) => {
  const { width, height } = down ? SMALL_TOOTH : TOOTH;
  return {
    left: em(x - width / 2 - NAME_BOX.left),
    top: em((down ? SMALL_TOOTH.top : TOOTH.foot - height) - NAME_BOX.top),
    width: em(width),
    height: em(height),
  };
};

/**
 * The name as it is drawn. 100 units of the drawing are one em, so the letter size of its place sets its size. With
 * `alive` the seen and the dot answer the arrows of the remote; the letters between them stand still, as he wanted it.
 */
export const Name = ({ alive = false, label }: { alive?: boolean; label?: string }) => {
  const host = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => (alive && host.current ? answerRemote(host.current) : undefined), [alive]);
  // Two names can be on the page, and one of them hidden: each has a colour of its own to point at. Not useId: that counts
  // anew in every tree of the page, and the letters of the greeting took the colour of the hidden name in Settings: none.
  const [ink] = useState(() => `samhan-ink-${(names += 1)}`);
  const [x, y] = SEATS[0];
  return (
    <span class={styles.name} ref={host} dir="ltr" role={label ? "img" : undefined} aria-label={label}>
      <span class={styles.window} data-name-part="window">
        <span class={styles.letters} data-name-part="letters">
          <svg
            viewBox={`${LETTERS_LEFT} ${NAME_BOX.top} ${LETTERS_WIDTH} ${NAME_BOX.height}`}
            fill="none"
            stroke={`url(#${ink})`}
            stroke-width={LETTER_STROKE}
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <linearGradient id={ink} gradientUnits="userSpaceOnUse" x1="260" x2="1030" y1="0" y2="0">
              <stop offset="0" stop-color="#fff6ea" />
              <stop offset="0.6" stop-color="#ffefd6" />
              <stop offset="1" stop-color="#ffd9a3" />
            </linearGradient>
            {LETTERS.map((path) => (
              <path d={path} key={path} />
            ))}
          </svg>
        </span>
      </span>
      <i
        class={styles.tv}
        data-name-part="tv"
        style={{
          left: em(TV_BOX.left - NAME_BOX.left),
          top: em(TV_BOX.top - NAME_BOX.top),
          width: em(TV_BOX.width),
          height: em(TV_BOX.height),
        }}
      >
        <svg viewBox={`${TV_BOX.left} ${TV_BOX.top} ${TV_BOX.width} ${TV_BOX.height}`} aria-hidden="true">
          <path
            d={TV_PATH}
            fill="none"
            stroke={SAND}
            stroke-width={TV_STROKE}
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </i>
      {SEEN.map((tooth) => (
        <i
          class={styles.tooth}
          key={tooth.x}
          data-name-part="tooth"
          data-down={tooth.down ? "true" : undefined}
          style={boxOf(tooth)}
        >
          <ToothShape colour={tooth.colour} down={tooth.down} />
        </i>
      ))}
      <i
        class={styles.dot}
        data-name-part="dot"
        style={{
          left: em(x - DOT_SIZE / 2 - NAME_BOX.left),
          top: em(y - DOT_SIZE / 2 - NAME_BOX.top),
          width: em(DOT_SIZE),
          height: em(DOT_SIZE),
        }}
      >
        <DotShape />
      </i>
    </span>
  );
};
