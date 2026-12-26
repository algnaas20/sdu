import { useMemo } from "preact/hooks";

import { qrMatrix } from "./qrMatrix";

const EDGE = 4;

/** A code for a phone's camera: dark on light whatever lies around it. */
export const QrCode = ({ text, label }: { label: string; text: string }) => {
  const drawn = useMemo(() => {
    const code = qrMatrix(text);
    return (
      code && {
        size: code.length + 2 * EDGE,
        path: code
          .map((row, y) => row.map((on, x) => (on ? `M${x + EDGE} ${y + EDGE}h1v1h-1z` : "")).join(""))
          .join(""),
      }
    );
  }, [text]);
  return drawn ? (
    <svg viewBox={`0 0 ${drawn.size} ${drawn.size}`} role="img" aria-label={label} shape-rendering="crispEdges">
      <rect width={drawn.size} height={drawn.size} fill="#fff" />
      <path d={drawn.path} fill="#000" />
    </svg>
  ) : null;
};
