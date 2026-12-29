// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTizenCameras } from "./createTizenCameras";
import type { ReadonlyTizenFilesystem } from "./readonlyFilesystem";

const KEY = "the-key-of-the-service";

/** The TV's own files: the key lies where the service writes it. */
const files = {
  resolve: (path: string, found: (file: unknown) => void, failed: () => void) =>
    path === "wgt-private/sdu-cameras-key.txt"
      ? found({ readAsText: (read: (text: string) => void) => read(KEY + "\n") })
      : failed(),
} as unknown as ReadonlyTizenFilesystem;

const settle = () => vi.advanceTimersByTimeAsync(3000);

describe("the cameras of a Samsung", () => {
  let asked: URL[] = [];

  beforeEach(() => {
    vi.useFakeTimers();
    asked = [];
    vi.stubGlobal("MediaSource", class extends EventTarget {});
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:film");
    vi.spyOn(URL, "revokeObjectURL").mockReturnValue(undefined);
    vi.stubGlobal("ReadableStream", class {});
    vi.stubGlobal("VideoDecoder", class {});
    vi.stubGlobal("fetch", (address: string) => {
      const url = new URL(address);
      asked.push(url);
      return url.pathname.endsWith("/state") && !url.searchParams.has("since")
        ? Promise.resolve({
            ok: true,
            status: 200,
            json: () => Promise.resolve({ status: "ready", cameras: [], revision: 1 }),
          })
        : new Promise(() => undefined);
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("asks for a camera's picture with the key the service left on the TV", async () => {
    // Without a key of the preview, as on the TV: 2.0.0 asked for no picture at all there.
    const cameras = createTizenCameras({ files });
    const stop = cameras?.subscribe(() => undefined);
    const end = cameras?.mount(document.createElement("div"), { channel: 3, sharp: false, onState: () => undefined });
    await settle();
    end?.();
    stop?.();
    const live = asked.filter((url) => url.pathname === "/cameras/live");
    expect(live).toHaveLength(1);
    expect(live[0].searchParams.get("key")).toBe(KEY);
    expect(live[0].searchParams.get("channel")).toBe("3");
  });

  it("never asks for a recording with an end inside it", async () => {
    // His recorder says yes to that and sends nothing: every line of its log stayed at "connecting".
    const cameras = createTizenCameras({ files });
    const stop = cameras?.subscribe(() => undefined);
    const from = Date.now() - 600_000;
    const end = cameras?.mount(document.createElement("div"), {
      channel: 3,
      clip: { from, to: from + 30_000 },
      onState: () => undefined,
      sharp: false,
    });
    await settle();
    end?.();
    stop?.();
    const [clip] = asked.filter((url) => url.searchParams.has("from"));
    expect(Number(clip.searchParams.get("from"))).toBe(from);
    expect(Number(clip.searchParams.get("to"))).toBeGreaterThan(Date.now());
  });
});
