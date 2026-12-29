import { expect, test } from "vitest";

import type { SettingsSnapshot } from "../../contracts/preferences";
import { DEFAULT_SETTINGS } from "../../services/preferences/defaults";

import { COPIED, FAMILY_ONLY, keepSettings, packSettings, readCode, showCode, unpackSettings } from "./copySettings";

const settings = (more: object) =>
  ({
    ...DEFAULT_SETTINGS,
    home: ["app"],
    homeInitialized: true,
    inputNames: { "HDMI 1": "Xbox" },
    ...more,
  }) as unknown as SettingsSnapshot;

test("a TV of the same family takes the row as well, another one only the choices", () => {
  const said = packSettings(settings({ saduGlassClarity: 80, saduShowMatches: false }), "android");
  expect(unpackSettings(said, "android")).toMatchObject({
    home: ["app"],
    saduGlassClarity: 80,
    saduShowMatches: false,
  });
  const other = unpackSettings(said, "samsung");
  expect(other).toMatchObject({ saduGlassClarity: 80 });
  expect(other).not.toHaveProperty("home");
});

test("what belongs to one TV stays with it", () => {
  const taken = unpackSettings(packSettings(settings({}), "android"), "android");
  ["inputNames", "hdmiKeepVisible", "saduSourcePins", "saduSleep", "performanceMode", "saduCameras"].forEach((key) =>
    expect(taken).not.toHaveProperty(key),
  );
});

test("every setting is either copied or left on purpose", () => {
  const left = [
    "aeroClockStyle",
    "background",
    "clockLayout",
    "clockPosition",
    "continueWatching",
    "continueWatchingApps",
    "continueWatchingCoverArt",
    "customColour",
    "customGradient",
    "hdmiKeepVisible",
    "hideDisconnectedHdmi",
    "homeAppLayout",
    "homeCardColumns",
    "homeLayout",
    "inputNames",
    "performanceMode",
    "saduAppProfilesEnabled",
    "saduParts",
    "saduBackgroundCloseHours",
    "saduCameras",
    "saduIdleOverHdmi",
    "saduRemoteRemap",
    "saduSleep",
    "saduSourcePins",
    "saduTidied",
    "showContinueWatchingHeading",
    "showInputsHeading",
    "showLiveTv",
    "showNetwork",
    "speed",
    "theme",
    "timeZone",
    "weatherLocation",
    "weatherPhoto",
    "weatherShowLocation",
  ];
  expect([...COPIED, ...FAMILY_ONLY, ...left].sort()).toEqual(Object.keys(DEFAULT_SETTINGS).sort());
});

test("anything else that answers is not taken", () => {
  expect(unpackSettings("<html>", "android")).toBeUndefined();
  expect(unpackSettings("{}", "android")).toBeUndefined();
  expect(unpackSettings('{"is":"samhan-settings"}', "android")).toBeUndefined();
});

test("he can go back to what he had", () => {
  expect(keepSettings(settings({ saduGlassClarity: 40 }))).toMatchObject({ home: ["app"], saduGlassClarity: 40 });
});

test("the code is read however it is written", () => {
  expect(readCode(showCode(150, "0821"))).toEqual({ host: 150, secret: "0821" });
  expect(readCode("1500821")).toEqual({ host: 150, secret: "0821" });
  expect(readCode("٧ ٤٨٢١")).toEqual({ host: 7, secret: "4821" });
  ["", "4821", "999 4821", "0 4821"].forEach((typed) => expect(readCode(typed)).toBeUndefined());
});
