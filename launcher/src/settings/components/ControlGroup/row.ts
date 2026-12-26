import { createContext } from "preact";

import type { Navigation as Stops } from "../../../shared/navigation/createNavigation";

/** The row a choice belongs to; nothing where a control stands for itself. */
export const SettingsRow = createContext<string | undefined>(undefined);

const choicesOf = (id: string) =>
  Array.from(document.querySelectorAll<HTMLElement>(`[data-inside="${id}"]`)).filter(
    (choice) => choice.offsetParent !== null && choice.getAttribute("aria-disabled") !== "true",
  );

/** Among its choices, at the one that is chosen. False for a row with one button: there is nothing to walk. */
export const enterRow = (stops: Stops, id: string): boolean => {
  const choices = choicesOf(id);
  const key = (choices.find((choice) => choice.getAttribute("aria-pressed") === "true") ?? choices[0])?.dataset.key;
  if (choices.length < 2 || key === undefined) {
    return false;
  }
  stops.enter(id, key);
  return true;
};

/** OK on a row: its one button, the other of two, or in among more of them. */
export const pressRow = (stops: Stops, id: string, bar: boolean) => {
  const choices = choicesOf(id);
  const other =
    bar && choices.length === 2 ? choices.find((choice) => choice.getAttribute("aria-pressed") !== "true") : undefined;
  const only = choices.length === 1 ? choices[0] : other;
  if (only) {
    only.click();
  } else {
    enterRow(stops, id);
  }
};
