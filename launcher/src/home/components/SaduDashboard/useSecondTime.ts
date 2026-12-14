import { useEffect, useState } from "preact/hooks";

export const useSecondTime = (active: boolean) => {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) {
      return;
    }
    let timer = 0;
    const update = () => {
      clearTimeout(timer);
      if (document.hidden) {
        return;
      }
      const current = Date.now();
      setNow(current);
      timer = window.setTimeout(update, 1000 - (current % 1000) + 5);
    };
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [active]);
  return now;
};

export const remainingText = (target: number, now: number) => {
  const seconds = Math.max(0, Math.ceil((target - now) / 1000));
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
};
