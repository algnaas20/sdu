import { expect, test, vi } from "vitest";

import type { AppsPlatform } from "../../contracts/apps";
import type { SettingsSnapshot } from "../../contracts/preferences";

import { GUESTS_TILE, QURAN_TILE, withOwnTiles } from "./ownTiles";
import { wifiCode } from "./wifiCode";

const settings = (more: Partial<SettingsSnapshot>) =>
  ({
    home: ["a", "b"],
    saduDockCustomized: true,
    saduGuestWifi: null,
    saduQuranRadio: false,
    ...more,
  }) as SettingsSnapshot;

test("the buttons he turned on stand among the apps, and open what is SDU's own", () => {
  const launch = vi.fn();
  const open = vi.fn();
  const refresh = vi.fn();
  let now = settings({});
  const platform = withOwnTiles(
    {
      launch,
      readInstalled: (done: (records: unknown) => void) => {
        done([{ id: "a" }]);
        return () => undefined;
      },
    } as unknown as AppsPlatform,
    { getSnapshot: () => now },
    { open, translate: (key: string) => key },
  );
  const ids = () => {
    let found: string[] = [];
    platform.readInstalled((records) => (found = (records as { id: string }[]).map(({ id }) => id)));
    return found;
  };
  expect(ids()).toEqual(["a"]);
  now = settings({ saduGuestWifi: { name: "Guests", password: "12345678" }, saduQuranRadio: true });
  expect(ids()).toEqual(["a", QURAN_TILE, GUESTS_TILE]);
  platform.launch({ icon: "", id: QURAN_TILE, name: "" }, refresh);
  expect(open).toHaveBeenCalledWith(QURAN_TILE);
  platform.launch({ icon: "", id: "a", name: "" }, refresh);
  expect(launch).toHaveBeenCalledOnce();
});

test("signs with a meaning of their own in the code are marked", () => {
  expect(wifiCode("بيتنا", 'a;b:c\\"')).toBe('WIFI:T:WPA;S:بيتنا;P:a\\;b\\:c\\\\\\";;');
  expect(wifiCode("Open", "")).toBe("WIFI:T:nopass;S:Open;;");
});
