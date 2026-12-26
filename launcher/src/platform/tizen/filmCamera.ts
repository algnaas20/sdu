import { filmHead, filmPicture, headOf, lengthened, TICKS } from "../../shared/cameras/mp4";

import type { CameraScreen } from "./cameraFeed";

/** A live picture further behind than this jumps to the newest one. */
const BEHIND_SECONDS = 1.6;
const EDGE_SECONDS = 0.35;
const KEEP_SECONDS = 6;
const TIDY_SECONDS = 20;
const USUAL_US = 50_000;
const LONGEST_US = 1_000_000;

/** The large picture through the TV's own film decoder, 4K and without work for the processor. One at a time. */
export const filmCamera = (
  box: HTMLElement,
  { failed, live, paced }: { failed(reason: string): void; live(): void; paced: boolean },
): CameraScreen => {
  const video = document.createElement("video");
  const source = new MediaSource();
  const waiting: Uint8Array<ArrayBuffer>[] = [];
  const address = URL.createObjectURL(source);
  let buffer: SourceBuffer | undefined;
  let over = false;
  let done: (() => void) | undefined;
  let first = 0;
  let last = 0;
  let lasts = USUAL_US;
  let index = 0;

  const pump = () => {
    if (over || !buffer || buffer.updating || source.readyState !== "open") {
      return;
    }
    const next = waiting.shift();
    try {
      if (next) {
        buffer.appendBuffer(next);
        return;
      }
      if (done) {
        source.endOfStream();
        done();
        done = undefined;
        return;
      }
      const { buffered } = buffer;
      if (!paced && buffered.length && video.currentTime - buffered.start(0) > TIDY_SECONDS) {
        buffer.remove(0, video.currentTime - KEEP_SECONDS);
      }
    } catch (error) {
      failed(String(error));
    }
  };
  /** Stays at the newest picture, and steps over a hole in the film. */
  const follow = () => {
    const { buffered } = video;
    if (over || !buffered.length) {
      return;
    }
    const start = buffered.start(buffered.length - 1);
    const end = buffered.end(buffered.length - 1);
    if (video.currentTime < start || (!paced && end - video.currentTime > BEHIND_SECONDS)) {
      video.currentTime = Math.max(start, paced ? start : end - EDGE_SECONDS);
    }
    if (video.paused && !video.ended) {
      video.play().catch(() => undefined);
    }
  };
  let head: Uint8Array<ArrayBuffer> | undefined;
  let codec = "";
  const open = () => {
    if (over || buffer || !head || source.readyState !== "open") {
      return;
    }
    try {
      buffer = source.addSourceBuffer(`video/mp4; codecs="${codec}"`);
      buffer.addEventListener("updateend", () => {
        follow();
        pump();
      });
      waiting.unshift(head);
      pump();
    } catch (error) {
      failed(String(error));
    }
  };

  video.muted = true;
  video.autoplay = true;
  video.disableRemotePlayback = true;
  video.addEventListener("playing", live);
  video.addEventListener("error", () => {
    if (!over) {
      failed(video.error?.message || "film");
    }
  });
  source.addEventListener("sourceopen", open);
  video.src = address;
  box.append(video);

  return {
    end() {
      over = true;
      video.pause();
      video.removeAttribute("src");
      // Gives the one decoder back at once.
      video.load();
      video.remove();
      URL.revokeObjectURL(address);
      done?.();
    },
    finish: () =>
      new Promise((resolve) => {
        if (!buffer || over) {
          resolve();
          return;
        }
        done = resolve;
        pump();
      }),
    take({ data, hevc, timeUs, whole }) {
      if (over) {
        return;
      }
      if (!head) {
        const found = whole ? headOf(data, hevc) : undefined;
        if (!found) {
          return;
        }
        head = filmHead(found);
        ({ codec } = found);
        first = timeUs;
        last = timeUs - lasts;
        open();
      }
      lasts = timeUs > last && timeUs - last < LONGEST_US ? timeUs - last : lasts;
      last = timeUs;
      waiting.push(
        filmPicture(lengthened(data, hevc), {
          index: ++index,
          lasts: Math.round((lasts * TICKS) / 1e6),
          time: Math.max(0, Math.round(((timeUs - first) * TICKS) / 1e6)),
          whole,
        }),
      );
      pump();
    },
  };
};
