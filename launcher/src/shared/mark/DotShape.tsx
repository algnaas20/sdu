import { DOT, DOT_CORE } from "./shapes";

/** The dot of the noon: a rhombus with a small one in it. */
export const DotShape = () => (
  <svg viewBox="-60 -60 120 120" aria-hidden="true">
    <path d="M0 -40L40 0L0 40L-40 0Z" fill="none" stroke={DOT} stroke-width="20" stroke-linejoin="round" />
    <path d="M0 -9L9 0L0 9L-9 0Z" fill={DOT_CORE} stroke={DOT_CORE} stroke-width="7" stroke-linejoin="round" />
  </svg>
);
