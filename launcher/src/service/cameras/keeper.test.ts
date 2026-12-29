import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { createKeeper } from "./keeper";
import type { Recorder } from "./recorder";
import type { StreamTaker } from "./stream";

const AT: Recorder = { host: "10.0.0.9", password: "", port: 554, realm: "", user: "", web: 80 };
const streams: { ended: boolean; path: string; taker: StreamTaker }[] = [];
const keeper = () =>
  createKeeper((_at, path, taker) => {
    const stream = { ended: false, path, taker };
    streams.push(stream);
    taker.opened(true);
    return () => {
      if (!stream.ended) {
        stream.ended = true;
        taker.ended(new Error("closed"));
      }
    };
  });
const film = (index: number, ms: number) => {
  for (let at = 0; at <= ms && !streams[index].ended; at += 100) {
    streams[index].taker.picture({ data: Buffer.from([at & 255]), key: at === 0, timeUs: at * 1000 });
    vi.advanceTimersByTime(100);
  }
};

beforeEach(() => {
  streams.length = 0;
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

it("keeps some seconds of the small stream, and finds them by the moment", () => {
  const kept = keeper();
  kept.keep(AT, 3, 100_000);
  film(0, 3000);
  expect(kept.find(3, 101_000)).toBeUndefined();
  film(0, 60_000);
  expect(streams[0]).toMatchObject({ ended: true, path: "/Streaming/Channels/302" });
  const clip = kept.find(3, 101_000);
  expect(clip?.hevc).toBe(true);
  expect(clip?.pictures.length).toBeGreaterThan(110);
  expect(clip?.pictures.length).toBeLessThan(130);
  expect(kept.find(4, 101_000)).toBeUndefined();
  expect(kept.find(3, 160_000)).toBeUndefined();
});

it("goes on while there is more to see, not without end, and forgets the oldest", () => {
  const kept = keeper();
  kept.keep(AT, 3, 0);
  for (let more = 0; more < 6; more++) {
    film(0, 8000);
    kept.keep(AT, 3, 0);
  }
  expect(streams[0].taker && streams.filter((stream) => stream.path.endsWith("302")).length).toBeGreaterThan(1);
  for (let one = 1; one <= 12; one++) {
    kept.keep(AT, 4, one * 1_000_000);
    film(streams.length - 1, 20_000);
  }
  expect(kept.find(3, 0)).toBeUndefined();
  expect(kept.find(4, 12_000_000)).toBeDefined();
});

it("leaves no clip of a stream that never came", () => {
  const kept = keeper();
  kept.keep(AT, 3, 5000);
  streams[0].taker.ended(new Error("gone"));
  expect(kept.find(3, 5000)).toBeUndefined();
});

it("ends a stream that talks and never shows a picture", () => {
  const kept = keeper();
  kept.keep(AT, 3, 5000);
  vi.advanceTimersByTime(30_000);
  expect(streams[0].ended).toBe(false);
  vi.advanceTimersByTime(6000);
  expect(streams[0].ended).toBe(true);
  expect(kept.find(3, 5000)).toBeUndefined();
  // The next alert is filmed again.
  kept.keep(AT, 3, 90_000);
  expect(streams).toHaveLength(2);
});

it("ends a clip that grows too large", () => {
  const kept = keeper();
  kept.keep(AT, 3, 5000);
  for (let at = 0; at < 9; at++) {
    streams[0].taker.picture({ data: Buffer.alloc(1024 * 1024), key: true, timeUs: at * 1000 });
  }
  expect(streams[0].ended).toBe(true);
  expect(kept.find(3, 5000)?.pictures).toHaveLength(9);
});

it("says why a clip ended, and stops all that run", () => {
  const kept = keeper();
  const why = vi.fn();
  kept.keep(AT, 3, 5000, why);
  streams[0].taker.ended(new Error("refused"));
  expect(why).toHaveBeenCalledWith(expect.objectContaining({ message: "refused" }));
  kept.keep(AT, 3, 5000);
  kept.keep(AT, 4, 5000);
  kept.stop();
  expect(streams.map((stream) => stream.ended)).toEqual([false, true, true]);
  expect(vi.getTimerCount()).toBe(0);
});
