import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AppsPlatform } from "../../contracts/apps";
import type { InputsPlatform } from "../../contracts/inputs";
import type { NativeNavigation } from "../../contracts/nativeNavigation";

import { createWebosPlatforms, createWebosSystem } from "./createWebosPlatforms";
import { WEBOS_RELEASES, webosAssetName } from "./createWebosUpdates";
import { createLuna, type LunaBridge } from "./luna";
import { readWebosApps } from "./webosApps";
import { renameBack } from "./webosKeys";
import { startPointer } from "./webosPointer";

const EXIST = "luna://com.webos.applicationManager/getAppLoadStatus";
const LAUNCH = "luna://com.webos.applicationManager/launch";

/** A TV that has these and answers like one; `mute` never answers. */
const tv = (has: readonly string[], mute = false) => {
  const asked: { address: string; parameters: Record<string, unknown> }[] = [];
  class Bridge implements LunaBridge {
    onservicecallback: ((reply: string) => void) | null = null;
    cancel = vi.fn();
    call(address: string, text: string) {
      const parameters = JSON.parse(text) as Record<string, unknown>;
      asked.push({ address, parameters });
      if (mute) {
        return;
      }
      const id = String(parameters.appId ?? parameters.id);
      let reply: unknown = { returnValue: true, exist: has.includes(id) };
      if (address === LAUNCH) {
        reply = has.includes(id)
          ? { returnValue: true }
          : { returnValue: false, errorCode: -101, errorText: "not exist" };
      }
      queueMicrotask(() => this.onservicecallback?.(JSON.stringify(reply)));
    }
  }
  return { asked, luna: createLuna(Bridge, window) };
};
const say = (key: string, values?: Readonly<Record<string, unknown>>) => key + (values ? JSON.stringify(values) : "");

describe("luna", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("gives the TV's answer, and its own words when it refuses", async () => {
    const { luna } = tv(["netflix"]);
    await expect(luna.ask(EXIST, { appId: "netflix" })).resolves.toMatchObject({ exist: true });
    await expect(luna.ask(LAUNCH, { id: "gone" })).rejects.toThrow("not exist");
  });

  it("does not wait for ever", async () => {
    const answer = expect(tv([], true).luna.ask(EXIST)).rejects.toThrow("no answer");
    await vi.advanceTimersByTimeAsync(6000);
    await answer;
  });
});

describe("the LG platform", () => {
  const nothing = () => undefined;
  const make = (has: readonly string[]) => {
    const toast = vi.fn();
    const platformBack = vi.fn();
    const { asked, luna } = tv(has);
    const platforms = createWebosPlatforms(luna, { platformBack }, say, toast, () => "ar");
    return { asked, platformBack, platforms, toast };
  };

  it("shows only the apps the TV says it has, by their Arabic name where they have one", async () => {
    const { luna } = tv(["netflix", "com.webos.app.browser"]);
    expect((await readWebosApps(luna, true)).map(({ id, name }) => [id, name])).toEqual([
      ["netflix", "Netflix"],
      ["com.webos.app.browser", "المتصفح"],
    ]);
  });

  it("shows no input the TV will not open", async () => {
    const inputs = make(["com.webos.app.hdmi1", "com.webos.app.hdmi3"]).platforms.inputs!({} as InputsPlatform);
    const read = await new Promise((resolve) => inputs.read(resolve));
    expect(read).toEqual([
      { type: "HDMI", number: 1, connected: true },
      { type: "HDMI", number: 3, connected: true },
    ]);
    expect(await new Promise((resolve) => make([]).platforms.inputs!({} as InputsPlatform).read(resolve))).toEqual([]);
  });

  it("says so when an app does not open", async () => {
    const { asked, platforms, toast } = make(["netflix"]);
    const apps = platforms.apps!({} as AppsPlatform);
    apps.launch({ id: "netflix", name: "Netflix" }, nothing);
    apps.launch({ id: "amazon", name: "Prime Video" }, nothing);
    await vi.waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(toast).toHaveBeenCalledWith(expect.stringContaining("Prime Video"));
    expect(asked.map(({ parameters }) => parameters.id)).toEqual(["netflix", "amazon"]);
  });

  it("leads out to LG's own Home from the button and from Back", () => {
    const { platformBack, platforms } = make([]);
    platforms.nativeNavigation!({ commands: {} } as NativeNavigation).commands.openSamsungHome();
    createWebosSystem({ platformBack }).leave?.();
    expect(platformBack).toHaveBeenCalledTimes(2);
  });

  it("finds the newest release that carries the LG file", () => {
    const release = (tag: string, names: string[]) => ({
      tag_name: tag,
      draft: false,
      prerelease: false,
      assets: names.map((name) => ({ name, digest: "sha256:" + "a".repeat(64) })),
    });
    const found = WEBOS_RELEASES.read([
      release("v1.5.0", ["sdu-1.5.0.wgt"]),
      release("v1.4.1", [webosAssetName("1.4.1")]),
    ]);
    expect(found?.version).toBe("1.4.1");
  });
});

describe("the remote of an LG", () => {
  it("knows Back as Escape before anybody else hears it", () => {
    renameBack(window);
    const heard = vi.fn();
    document.addEventListener("keydown", ({ key, keyCode }) => void heard(keyCode, key), { once: true });
    const event = new KeyboardEvent("keydown", { bubbles: true, key: "GoBack" });
    Object.defineProperty(event, "keyCode", { configurable: true, value: 461 });
    document.body.dispatchEvent(event);
    expect(heard).toHaveBeenCalledWith(27, "Escape");
  });

  it("walks with the wheel, one step a notch, and stands where the pointer is", () => {
    const button = document.createElement("button");
    const face = document.createElement("i");
    button.append(face);
    document.body.append(button);
    let time = 0;
    startPointer(document, () => time);
    face.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    expect(document.activeElement).toBe(button);
    const keys: string[] = [];
    document.addEventListener("keydown", ({ key }) => keys.push(key));
    const wheel = (deltaY: number) => document.body.dispatchEvent(new WheelEvent("wheel", { bubbles: true, deltaY }));
    wheel(100);
    wheel(100);
    time = 500;
    wheel(-100);
    expect(keys).toEqual(["ArrowDown", "ArrowUp"]);
  });

  it("does not take the mark back to where the pointer was left when the page scrolls under it", () => {
    const [one, two] = ["one", "two"].map((name) => {
      const button = document.createElement("button");
      button.dataset.key = name;
      document.body.append(button);
      return button;
    });
    const over = vi.fn();
    two.addEventListener("mouseenter", over);
    startPointer(document);
    const at = { bubbles: true, screenX: 40, screenY: 60 };
    one.dispatchEvent(new MouseEvent("mouseover", at));
    one.dispatchEvent(new MouseEvent("mousemove", at));
    expect(document.activeElement).toBe(one);
    // The arrows scroll the page: the browser says that the pointer lies on something else now.
    two.dispatchEvent(new MouseEvent("mouseover", at));
    two.dispatchEvent(new MouseEvent("mouseenter", { ...at, bubbles: false }));
    expect(document.activeElement).toBe(one);
    expect(over).not.toHaveBeenCalled();
    two.dispatchEvent(new MouseEvent("mouseover", { ...at, screenY: 61 }));
    expect(document.activeElement).toBe(two);
  });

  it("leaves him in the field he writes in while the pointer goes to the keyboard", () => {
    const field = document.createElement("input");
    const button = document.createElement("button");
    document.body.append(field, button);
    startPointer(document);
    field.focus();
    button.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, screenX: 5, screenY: 5 }));
    expect(document.activeElement).toBe(field);
  });
});
