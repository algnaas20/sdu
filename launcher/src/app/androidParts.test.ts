import { expect, test } from "vitest";

import manifest from "../../../android/app/src/main/AndroidManifest.xml?raw";
import parts from "../../../android/app/src/main/java/io/github/algnaas20/sdu/Parts.java?raw";
import { ANDROID_PARTS } from "../platform/android/androidParts";

// The app around the page has lists of its own: they have to say the same.
const names = Object.values(ANDROID_PARTS).reduce<string[]>((all, some) => [...all, ...some], []);

test("Android is told every name, or it hides that the app is there", () => {
  expect(names.filter((name) => !manifest.includes(`<package android:name="${name}" />`))).toEqual([]);
  expect(new Set(names).size).toBe(names.length);
});

test("nothing is asked for that the TV cannot do without", () => {
  const never = (/NEVER = ([\s\S]*?);/.exec(parts)?.[1].match(/"[a-z][\w.]+"/g) ?? []).map((name) => name.slice(1, -1));
  // It fetches the TV's own updates, whatever else it does.
  expect(never).toContain("com.tcl.ttvs");
  expect(names.filter((name) => never.includes(name))).toEqual([]);
});
