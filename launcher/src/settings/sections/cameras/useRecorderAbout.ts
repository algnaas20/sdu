import { useCallback, useEffect, useState } from "preact/hooks";

import type { RecorderAbout } from "../../../shared/cameras/cameras";
import { tvSystem } from "../../../shared/tvSystem";

export interface AskedRecorder {
  /** What it said; null when no answer came, undefined while it is asked. */
  readonly about: RecorderAbout | null | undefined;
  ask(): Promise<void>;
  /** Asks once more and shows that it does. */
  askAgain(): void;
}

/** Asks the recorder about itself when its settings are opened, and again after something was changed in it. */
export const useRecorderAbout = (active: boolean): AskedRecorder => {
  const [about, setAbout] = useState<RecorderAbout | null>();
  const ask = useCallback(async () => {
    setAbout((await tvSystem().cameras?.about()) ?? null);
  }, []);
  useEffect(() => {
    if (active) {
      void ask();
    }
  }, [active, ask]);
  return {
    about,
    ask,
    askAgain() {
      setAbout(undefined);
      void ask();
    },
  };
};
