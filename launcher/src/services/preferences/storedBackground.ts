import type { CustomGradient } from "../../contracts/preferences";

// Older versions let the user paint the background. Nothing draws these values now, but saved ones stay valid.
export const DEFAULT_CUSTOM_COLOUR = "#7c5cff";

export const DEFAULT_CUSTOM_GRADIENT: CustomGradient = {
  start: "#7c5cff",
  end: "#00c4d4",
  angle: 135,
};

export const normalizeColour = (value: unknown, fallback = DEFAULT_CUSTOM_COLOUR): string =>
  typeof value === "string" && /^#[\da-f]{6}$/i.test(value) ? value.toLowerCase() : fallback;

export const normalizeGradient = (value: unknown, fallback = DEFAULT_CUSTOM_GRADIENT): CustomGradient => {
  const source = value && typeof value === "object" ? (value as Partial<CustomGradient>) : {};
  const angle =
    typeof source.angle === "number" && Number.isFinite(source.angle)
      ? ((Math.round(source.angle) % 360) + 360) % 360
      : fallback.angle;
  return {
    start: normalizeColour(source.start, fallback.start),
    end: normalizeColour(source.end, fallback.end),
    angle,
  };
};
