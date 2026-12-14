// Rows camera retargeting: each key press continues from the visible position and speed instead of stopping the
// rows and restarting from rest. Position and speed are computed from the running leg, so no style is read.

export interface Bezier {
  x1: number;
  x2: number;
  y1: number;
  y2: number;
}

export interface CameraLeg {
  duration: number;
  easing: Bezier;
  from: number;
  start: number;
  to: number;
}

export const DEFAULT_EASING: Bezier = { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 };

export const parseBezier = (value: string): Bezier | undefined => {
  const match = /cubic-bezier\(\s*([^)]+)\)/.exec(value);
  const parts = match?.[1].split(",").map(Number);
  if (!parts || parts.length !== 4 || parts.some((part) => !Number.isFinite(part))) {
    return undefined;
  }
  const [x1, y1, x2, y2] = parts;
  return { x1, y1, x2, y2 };
};

export const bezierToCss = ({ x1, y1, x2, y2 }: Bezier) =>
  "cubic-bezier(" + [x1, y1, x2, y2].map((value) => Math.round(value * 10000) / 10000).join(",") + ")";

const coordinate = (t: number, a: number, b: number) =>
  3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t;
const derivative = (t: number, a: number, b: number) =>
  3 * a * (1 - t) * (1 - t) + 6 * (b - a) * t * (1 - t) + 3 * (1 - b) * t * t;

const solve = (x: number, { x1, x2 }: Bezier) => {
  let t = x;
  for (let i = 0; i < 8; i++) {
    const error = coordinate(t, x1, x2) - x;
    if (Math.abs(error) < 1e-6) {
      return t;
    }
    const slope = derivative(t, x1, x2);
    if (Math.abs(slope) < 1e-6) {
      break;
    }
    t -= error / slope;
  }
  let low = 0;
  let high = 1;
  t = x;
  for (let i = 0; i < 40; i++) {
    const value = coordinate(t, x1, x2);
    if (Math.abs(value - x) < 1e-6) {
      break;
    }
    if (value < x) {
      low = t;
    } else {
      high = t;
    }
    t = (low + high) / 2;
  }
  return t;
};

/** Progress and its rate of change for a time fraction x in [0, 1]. */
export const sampleBezier = (easing: Bezier, x: number) => {
  const t = solve(Math.min(1, Math.max(0, x)), easing);
  const dx = derivative(t, easing.x1, easing.x2);
  const dy = derivative(t, easing.y1, easing.y2);
  return { value: coordinate(t, easing.y1, easing.y2), rate: Math.abs(dx) < 1e-6 ? 0 : dy / dx };
};

/** Position (px) and velocity (px per ms) of a leg at a timeline time. */
export const legState = (leg: CameraLeg, now: number) => {
  const x = leg.duration > 0 ? (now - leg.start) / leg.duration : 1;
  if (x >= 1) {
    return { y: leg.to, v: 0 };
  }
  const { value, rate } = sampleBezier(leg.easing, Math.max(0, x));
  return { y: leg.from + (leg.to - leg.from) * value, v: ((leg.to - leg.from) * rate) / leg.duration };
};

/** The base easing with its starting slope matched to the current velocity, so speed does not jump. */
export const continueEasing = (base: Bezier, velocity: number, distance: number, duration: number): Bezier => {
  if (!velocity || !distance || !duration) {
    return base;
  }
  const slope = Math.min(3, Math.max(-1, (velocity * duration) / distance));
  return { ...base, y1: base.x1 * slope };
};
