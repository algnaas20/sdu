import type { Camera, CameraTune, MotionZone, PhonePair, TvCameras } from "../shared/cameras/cameras";
import { clearPicture } from "../shared/cameras/clearPicture";

const CAMERAS: readonly Camera[] = [
  { channel: 3, name: "Camera 01", online: true },
  { channel: 4, name: "Camera 01", online: true },
];
const SEEN_AGO_MS = 9 * 60 * 1000;
const SEEN_FOR_MS = 14 * 1000;
const MINUTE_MS = 60 * 1000;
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
  let watched = [3];
  let zones: Readonly<Record<number, MotionZone>> = {};
  let phone: PhonePair = { model: "DS-0000NXI", on: false, online: false, serial: "A00000000" };
  let film = { quality: 60, rate: 6144 };
  return {
    about: () =>
      Promise.resolve({
        app: { on: false, online: false },
        disks: [{ capacity: 1_907_729, free: 214_000, good: true }],
        films: CAMERAS.map(({ channel }) => ({
          channel,
          mostRate: 16_384,
          qualities: [20, 30, 45, 60, 75, 90],
          ...film,
        })),
        motions: CAMERAS.map(({ channel }) => ({
          channel,
          detects: watched.includes(channel),
          tells: true,
          zone: zones[channel] ?? "whole",
        })),
        oldest: Date.now() - 19 * 24 * 60 * MINUTE_MS,
      }),
    clear: (channel, zoom) =>
      clearPicture(async (take) => {
        const image = stills[channel] && (await createImageBitmap(await (await fetch(stills[channel])).blob()));
        while (image && take({ height: image.height, image, width: image.width })) {
          // The same one again, until it is enough.
        }
      }, zoom),
    clips: () =>
      Promise.resolve([
        {
          channel: 4,
          kind: "motion",
          from: Date.now() - 5 * SEEN_AGO_MS,
          to: Date.now() - 5 * SEEN_AGO_MS + MINUTE_MS,
        },
      ]),
    outside: false,
    configure: () => undefined,
    events: () => [
      { channel: 3, kind: "person", from: Date.now() - SEEN_AGO_MS, to: Date.now() - SEEN_AGO_MS + SEEN_FOR_MS },
      { channel: 4, kind: "car", from: Date.now() - 3 * SEEN_AGO_MS, to: Date.now() - 3 * SEEN_AGO_MS + SEEN_FOR_MS },
    ],
    film(_, quality, rate) {
      film = { quality, rate };
      return Promise.resolve(true);
    },
    link: () => undefined,
    mount(box, { channel, onState }) {
      const picture = document.createElement(stills[channel] ? "img" : "div");
      if (picture instanceof HTMLImageElement) {
        picture.src = stills[channel];
      } else {
        picture.style.background =
          channel % 2 ? "linear-gradient(#9fb6c4, #a99a86)" : "linear-gradient(#1a2027, #57534a)";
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
    pair: () => Promise.resolve(phone),
    pairOn() {
      phone = { ...phone, code: "A2B3C4D5", on: true, online: true };
      return Promise.resolve(true);
    },
    moment: (channel) => Promise.resolve(stills[channel]),
    phone: () => undefined,
    tune(_, change) {
      tune = { ...tune, ...change };
      return Promise.resolve(true);
    },
    tunes: () => Promise.resolve(tune),
    read: () => ({ status: "ready", address: "192.168.1.20", model: "NVR", cameras: CAMERAS }),
    subscribe: () => () => undefined,
    unlink: () => undefined,
    watch(channel) {
      watched = [...watched, channel];
      return Promise.resolve(true);
    },
    zone(channel, zone) {
      zones = { ...zones, [channel]: zone };
      return Promise.resolve(true);
    },
  };
};
