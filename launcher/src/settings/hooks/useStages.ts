import { useEffect, useState } from "preact/hooks";

/**
 * How many parts of a long section are drawn by now: the first at once, each other one a frame later. Drawn in one go the
 * cameras' settings kept a modest TV busy for a quarter of a second (TCL G05).
 */
export const useStages = (parts: number) => {
  const [drawn, setDrawn] = useState(1);
  useEffect(() => {
    if (drawn >= parts) {
      return;
    }
    let timer = 0;
    const frame = window.requestAnimationFrame(() => {
      timer = window.setTimeout(() => setDrawn(drawn + 1), 0);
    });
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [drawn, parts]);
  return drawn;
};
