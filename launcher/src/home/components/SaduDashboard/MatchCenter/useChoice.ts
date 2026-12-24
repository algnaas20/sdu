import { useState } from "preact/hooks";

/** What was chosen above each page while the sheet is open, so that coming back finds it as it was left. */
export type Choices = Map<string, string>;

export const useChoice = <T extends string>(choices: Choices, page: string, initial: T) => {
  const [value, setValue] = useState<T>((choices.get(page) as T | undefined) ?? initial);
  return [
    value,
    (next: T) => {
      choices.set(page, next);
      setValue(next);
    },
  ] as const;
};
