import type { Picture } from "./frames";
import type { Recorder } from "./recorder";
import { livePath, openStream } from "./stream";

// The newest alerts lie in the file the recorder is still writing, and that one it plays for nobody: for up to an hour what
// has just happened could not be seen. So SDU keeps a few seconds of each alert itself, out of the small stream and in
// memory. Android does the same in CamKeep.java.

/** From the alert on: long enough for somebody to walk past a house. */
const LASTS_MS = 12_000;
/** With something new at the same camera meanwhile it goes on, but not without end. */
const LONGEST_MS = 30_000;
const MOST = 12;
/** A clip and a moment belong together when they are no further apart. */
const NEAR_MS = 15_000;

export interface OwnClip {
  readonly channel: number;
  /** Filmed to its end; before that nobody gets it. */
  done: boolean;
  readonly from: number;
  hevc: boolean;
  readonly pictures: Picture[];
}

export const createKeeper = (open: typeof openStream = openStream) => {
  let clips: OwnClip[] = [];
  const running: Partial<Record<number, { began: number; until: number }>> = {};
  const ends = new Set<() => void>();
  return {
    /** Somebody was seen at this camera at this moment of the recorder's clock. */
    keep(at: Recorder, channel: number, from: number) {
      const now = Date.now();
      const same = running[channel];
      if (same) {
        same.until = Math.min(now + LASTS_MS, same.began + LONGEST_MS);
        return;
      }
      const clip: OwnClip = { channel, done: false, from, hevc: false, pictures: [] };
      const run = { began: now, until: now + LASTS_MS };
      running[channel] = run;
      const end = open(at, livePath(channel, false), {
        opened(hevc) {
          clip.hevc = hevc;
          clips = [clip, ...clips].slice(0, MOST);
        },
        picture(picture) {
          clip.pictures.push(picture);
          if (Date.now() > run.until) {
            end();
          }
        },
        ended() {
          ends.delete(end);
          delete running[channel];
          clip.done = true;
          clips = clips.filter((one) => one !== clip || clip.pictures.length > 0);
        },
      });
      ends.add(end);
    },
    /** What was kept of this moment; undefined for one before the TV was on, or long ago. */
    find: (channel: number, moment: number): OwnClip | undefined =>
      clips
        .filter((clip) => {
          const lasted = (clip.pictures[clip.pictures.length - 1]?.timeUs ?? 0) / 1000;
          return (
            clip.done &&
            clip.channel === channel &&
            moment > clip.from - NEAR_MS &&
            moment < clip.from + Math.max(NEAR_MS, lasted)
          );
        })
        .sort((one, other) => Math.abs(one.from - moment) - Math.abs(other.from - moment))[0],
    stop() {
      [...ends].forEach((end) => end());
      clips = [];
    },
  };
};
