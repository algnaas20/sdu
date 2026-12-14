import styles from "./FocusOutline.module.css";

const STROKE = 3;
export const FocusOutline = ({
  width,
  height,
  radius,
  motion,
}: {
  width: number;
  height: number;
  radius: number;
  motion: boolean;
}) => {
  if (width <= 0 || height <= 0) {
    return null;
  }
  const r = Math.min(Math.max(STROKE, radius), width / 2, height / 2);
  const corners = [
    { key: "tl", x: 0, y: 0, innerX: 0, innerY: 0 },
    { key: "tr", x: width - r, y: 0, innerX: -r, innerY: 0 },
    { key: "bl", x: 0, y: height - r, innerX: 0, innerY: -r },
    { key: "br", x: width - r, y: height - r, innerX: -r, innerY: -r },
  ];
  const edges = [
    { key: "top", x: r, y: 0, w: Math.max(0, width - 2 * r), h: STROKE },
    { key: "bottom", x: r, y: height - STROKE, w: Math.max(0, width - 2 * r), h: STROKE },
    { key: "left", x: 0, y: r, w: STROKE, h: Math.max(0, height - 2 * r) },
    { key: "right", x: width - STROKE, y: r, w: STROKE, h: Math.max(0, height - 2 * r) },
  ];
  return (
    <span class={styles.outline} data-focus-outline data-motion={motion ? "true" : "false"}>
      {edges.map((edge) => (
        <span
          key={edge.key}
          class={styles.edge}
          data-focus-piece
          style={{ transform: `translate3d(${edge.x}px,${edge.y}px,0) scale(${edge.w},${edge.h})` }}
        />
      ))}
      {corners.map((corner) => (
        <span
          key={corner.key}
          class={styles.corner}
          data-focus-piece
          style={{ width: r + "px", height: r + "px", transform: `translate3d(${corner.x}px,${corner.y}px,0)` }}
        >
          <span
            class={styles.curve}
            style={{
              width: 2 * r + "px",
              height: 2 * r + "px",
              transform: `translate3d(${corner.innerX}px,${corner.innerY}px,0)`,
            }}
          />
        </span>
      ))}
    </span>
  );
};
