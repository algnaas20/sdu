import { useEffect, useState } from "preact/hooks";

import { tvSystem } from "../tvSystem";

import type { CameraState } from "./cameras";

const NOTHING: CameraState = { status: "none", cameras: [] };

/** What the recorder says now; empty on a TV whose SDU cannot reach one. */
export const useCameras = (): CameraState => {
  const cameras = tvSystem().cameras;
  const [state, setState] = useState(() => cameras?.read() ?? NOTHING);
  useEffect(() => {
    if (!cameras) {
      return;
    }
    const update = () => setState(cameras.read());
    update();
    return cameras.subscribe(update);
  }, [cameras]);
  return state;
};
