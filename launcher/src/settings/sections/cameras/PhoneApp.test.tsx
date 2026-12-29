import { fireEvent, screen, waitFor } from "@testing-library/preact";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { PhonePair } from "../../../shared/cameras/cameras";
import { phoneCode } from "../../../shared/cameras/phoneCode";
import { createNavigation } from "../../../shared/navigation/createNavigation";
import { setTvSystem, type TvSystem, tvSystem } from "../../../shared/tvSystem";
import { renderWithEnglish } from "../../../test/renderWithEnglish";

import { PhoneApp } from "./PhoneApp";

const navigation = createNavigation(() => undefined);
vi.mock("../../hooks/useSettingsEnvironment", () => ({
  useSettingsEnvironment: () => ({ navigation }),
}));

const before = tvSystem();
let pair: PhonePair | undefined;
const pairOn = vi.fn(() => {
  pair = { code: "A2B3C4D5", model: "NVR", on: true, online: true, serial: "A12345678" };
  return Promise.resolve(true);
});
beforeEach(() => {
  HTMLElement.prototype.scrollIntoView = () => undefined;
  setTvSystem({ ...before, cameras: { pair: () => Promise.resolve(pair), pairOn } as unknown as TvSystem["cameras"] });
});
afterEach(() => setTvSystem(before));

const button = (key: string) => document.querySelector<HTMLElement>(`[data-key="${key}"]`) as HTMLElement;
const press = (key: string) => fireEvent.click(button(key));

it("leads from the app to the cameras outside, and turns the service on where it is off", async () => {
  pair = { model: "NVR", on: false, online: false, serial: "A12345678" };
  const done = vi.fn();
  const turned = vi.fn();
  renderWithEnglish(<PhoneApp seen={2} onDone={done} onTurned={turned} />);
  expect(screen.getByRole("img")).toBeTruthy();
  press("phone:next");
  expect(screen.queryByRole("img")).toBeNull();
  press("phone:next");
  await waitFor(() => expect(button("phone:next").getAttribute("aria-disabled")).not.toBe("true"));
  expect(screen.queryByRole("img")).toBeNull();
  press("phone:next");
  await screen.findByText("A2B3C4D5");
  expect(pairOn).toHaveBeenCalledOnce();
  expect(turned).toHaveBeenCalledOnce();
  expect(screen.getByText("A12345678")).toBeTruthy();
  expect(screen.getByRole("img")).toBeTruthy();
  press("phone:next");
  // The word is gone with its step.
  expect(screen.queryByText("A2B3C4D5")).toBeNull();
  expect(done).not.toHaveBeenCalled();
  press("phone:next");
  expect(done).toHaveBeenCalledOnce();
});

it("writes the recorder's code as its sticker does", () => {
  expect(phoneCode({ code: "Word22", model: "NVR", on: true, online: true }, "A12345678")).toBe(
    "www.hik-connect.com\nA12345678\nWord22\nNVR",
  );
  expect(phoneCode({ model: "NVR", on: true, online: true }, "A12345678").split("\n")).toHaveLength(4);
});
