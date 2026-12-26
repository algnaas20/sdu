import { headOf } from "../../shared/cameras/mp4";

import type { CameraScreen } from "./cameraFeed";

/** More pictures than this on their way through the decoder, and it is behind: go on from the next whole one. */
const MOST_WAITING = 14;
const EARLY_MS = 4;
const LONG_MS = 20_000;

/**
 * A small picture, drawn the moment it is decoded. The processor does it first (two milliseconds a picture on an
 * S90C): the TV's own decoder refuses everything through this door though it says it can, and plays one film at a time.
 */
export const drawCamera = (
  box: HTMLElement,
  {
    failed,
    live,
    paced,
    processor,
  }: {
    failed(reason: string): void;
    live(): void;
    paced: boolean;
    /** Decoded by the processor, not by a chip of the TV. */
    processor: boolean;
  },
): CameraScreen => {
  const canvas = document.createElement("canvas");
  box.append(canvas);
  const context = canvas.getContext("2d", { alpha: false });
  let over = false;
  let decoder: VideoDecoder | undefined;
  let next: VideoFrame | undefined;
  let frame = 0;
  let clock = 0;
  let waiting = true;

  const draw = () => {
    frame = 0;
    if (!next || !context) {
      return;
    }
    if (canvas.width !== next.displayWidth) {
      canvas.width = next.displayWidth;
      canvas.height = next.displayHeight;
    }
    context.drawImage(next, 0, 0);
    next.close();
    next = undefined;
    live();
  };
  const put = (picture: VideoFrame) => {
    if (over) {
      picture.close();
      return;
    }
    next?.close();
    next = picture;
    frame = frame || window.requestAnimationFrame(draw);
  };
  /** A recording keeps its own pace; what is live waits for nothing. */
  const show = (picture: VideoFrame) => {
    if (paced) {
      const now = performance.now();
      const time = picture.timestamp / 1000;
      clock = clock || now - time;
      const early = clock + time - now;
      if (early > EARLY_MS && early < LONG_MS) {
        window.setTimeout(put, early, picture);
        return;
      }
    }
    put(picture);
  };

  return {
    end() {
      over = true;
      window.cancelAnimationFrame(frame);
      next?.close();
      next = undefined;
      if (decoder && decoder.state !== "closed") {
        decoder.close();
      }
      canvas.remove();
    },
    finish: () => (decoder?.state === "configured" ? decoder.flush() : Promise.resolve()),
    take({ data, hevc, timeUs, whole }) {
      if (over) {
        return;
      }
      if (!decoder) {
        const head = whole ? headOf(data, hevc) : undefined;
        if (!head) {
          return;
        }
        decoder = new VideoDecoder({ error: ({ message }) => failed(message), output: show });
        decoder.configure({
          // The name for pictures that bring their parameter sets along.
          codec: head.codec.replace("hvc1", "hev1"),
          hardwareAcceleration: processor ? "prefer-software" : "no-preference",
          optimizeForLatency: !paced,
        });
      }
      waiting = waiting || (!paced && decoder.decodeQueueSize > MOST_WAITING);
      if ((waiting && !whole) || decoder.state !== "configured") {
        return;
      }
      waiting = false;
      // eslint-disable-next-line compat/compat -- createTizenCameras looks for the decoder first
      decoder.decode(new EncodedVideoChunk({ type: whole ? "key" : "delta", timestamp: timeUs, data }));
    },
  };
};
