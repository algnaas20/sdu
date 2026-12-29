import { TOOTH_BOX, TOOTH_PATH, TOOTH_STROKE } from "./shapes";

/** One tooth of the band. It fills the box it is given, wide or tall. */
export const ToothShape = ({ colour, down }: { colour: string; down?: boolean }) => (
  <svg viewBox={TOOTH_BOX} preserveAspectRatio="none" aria-hidden="true">
    <path
      d={TOOTH_PATH}
      fill={colour}
      stroke={colour}
      stroke-width={TOOTH_STROKE}
      stroke-linejoin="round"
      transform={down ? "rotate(180)" : undefined}
    />
  </svg>
);
