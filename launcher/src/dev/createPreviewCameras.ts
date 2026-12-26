import type { Camera, CameraTune, TvCameras } from "../shared/cameras/cameras";

const CAMERAS: readonly Camera[] = [
  { channel: 3, name: "Camera 01", online: true },
  { channel: 4, name: "Camera 01", online: true },
];
const SEEN_AGO_MS = 9 * 60 * 1000;
const SEEN_FOR_MS = 14 * 1000;
const FIRST_PICTURE_MS = 400;

/** A recorder that is not there, for the preview on a PC: two painted yards, or pictures put in `window.cameraStills`. */
export const createPreviewCameras = (): TvCameras => {
  const stills = (window as { cameraStills?: Record<number, string> }).cameraStills ?? {};
  let tune: CameraTune = {
    brightness: 50,
    contrast: 50,
    light: "auto",
    saturation: 55,
    sharpness: 50,
    turned: false,
  };
  return {
    outside: false,
    configure: () => undefined,
    events: () => [
      { channel: 3, kind: "person", from: Date.now() - SEEN_AGO_MS, to: Date.now() - SEEN_AGO_MS + SEEN_FOR_MS },
      { channel: 4, kind: "car", from: Date.now() - 3 * SEEN_AGO_MS, to: Date.now() - 3 * SEEN_AGO_MS + SEEN_FOR_MS },
    ],
    link: () => undefined,
    mount(box, { channel, onState }) {
      const picture = document.createElement(stills[channel] ? "img" : "div");
      if (picture instanceof HTMLImageElement) {
        picture.src = stills[channel];
      } else {
        picture.style.background = channel % 2 ? "linear-gradient(#9fb6c4, #a99a86)" : "linear-gradient(#1a2027, #57534a)";
      }
      const timer = window.setTimeout(() => {
        box.append(picture);
        onState("live");
      }, FIRST_PICTURE_MS);
      return () => {
        window.clearTimeout(timer);
        picture.remove();
      };
    },
    phone: () => undefined,
    tune(_, change) {
      tune = { ...tune, ...change };
      return Promise.resolve(true);
    },
    tunes: () => Promise.resolve(tune),
    read: () => ({ status: "ready", address: "192.168.1.20", model: "DS-7608NXI", cameras: CAMERAS }),
    subscribe: () => () => undefined,
    unlink: () => undefined,
  };
};
