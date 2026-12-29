import type { ClearFrames } from "../../shared/cameras/clearPicture";
import { headOf } from "../../shared/cameras/mp4";

import { createCutter } from "./cameraFeed";

const LONGEST_MS = 9000;
/** Pictures that follow each other at once are nearly the same picture, noise and all. */
const EVERY = 2;

/**
 * Pictures of a camera's own stream as large as the camera makes them, decoded by the processor beside the film that is on the
 * screen: what the TV's film decoder shows cannot be read back, and the recorder's stills are small (704 x 576).
 */
export const grabCamera =
  (address: string, signal: AbortSignal): ClearFrames =>
  async (take) => {
    if (typeof VideoDecoder !== "function") {
      return;
    }
    // eslint-disable-next-line compat/compat -- as old as reading an answer piece by piece, which createTizenCameras asks for
    const own = new AbortController();
    const end = () => own.abort();
    signal.addEventListener("abort", end);
    const late = window.setTimeout(end, LONGEST_MS);
    let decoder: VideoDecoder | undefined;
    let count = 0;
    const output = (frame: VideoFrame) => {
      try {
        if (
          !own.signal.aborted &&
          count++ % EVERY === 0 &&
          !take({ height: frame.displayHeight, image: frame, width: frame.displayWidth })
        ) {
          end();
        }
      } finally {
        frame.close();
      }
    };
    const cut = createCutter(({ data, hevc, timeUs, whole }) => {
      if (own.signal.aborted) {
        return;
      }
      if (!decoder) {
        const head = whole ? headOf(data, hevc) : undefined;
        if (!head) {
          return;
        }
        decoder = new VideoDecoder({
          error(error) {
            console.warn("Clearer picture", error);
            end();
          },
          output,
        });
        decoder.configure({
          // The name for pictures that bring their parameter sets along.
          codec: head.codec.replace("hvc1", "hev1"),
          hardwareAcceleration: "prefer-software",
          optimizeForLatency: true,
        });
      }
      if (decoder.state === "configured") {
        decoder.decode(new EncodedVideoChunk({ type: whole ? "key" : "delta", timestamp: timeUs, data }));
      }
    });
    try {
      const reply = await fetch(address, { signal: own.signal });
      const reader = reply.ok ? reply.body?.getReader() : undefined;
      for (let part = await reader?.read(); part && !part.done; part = await reader?.read()) {
        cut(part.value);
      }
    } catch (error) {
      if (!own.signal.aborted) {
        throw error;
      }
    } finally {
      window.clearTimeout(late);
      signal.removeEventListener("abort", end);
      if (decoder && decoder.state !== "closed") {
        decoder.close();
      }
    }
  };
