import { useEffect, useState } from "preact/hooks";

/** True a while after `wanted`, once nothing else is being worked on: for what he will probably open next. */
export const useSoon = (wanted: boolean, after: number) => {
  const [soon, setSoon] = useState(false);
  useEffect(() => {
    if (!wanted) {
      setSoon(false);
      return;
    }
    let idle = 0;
    const timer = window.setTimeout(() => {
      if (typeof window.requestIdleCallback === "function") {
        idle = window.requestIdleCallback(() => setSoon(true), { timeout: 1500 });
      } else {
        setSoon(true);
      }
    }, after);
    return () => {
      window.clearTimeout(timer);
      if (idle) {
        window.cancelIdleCallback(idle);
      }
    };
  }, [after, wanted]);
  return soon;
};
