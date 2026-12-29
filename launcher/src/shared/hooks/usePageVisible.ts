import { useEffect, useState } from "preact/hooks";

/**
 * Whether the page is on the screen. A TV may load it hidden and bring it up a moment later, between the first drawing and
 * the listener: without another look then, Home counted as hidden for ever and asked for neither weather nor matches (seen
 * in LG's simulators of 2024 and 2026).
 */
export const usePageVisible = () => {
  const [visible, setVisible] = useState(!document.hidden);
  useEffect(() => {
    const update = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", update);
    update();
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return visible;
};
