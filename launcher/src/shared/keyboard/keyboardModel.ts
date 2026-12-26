import layouts from "./layouts.json";

export type KeyboardLanguage = "ar" | "en";
export type KeyboardStep = "down" | "left" | "right" | "up";
export type DoneKind = keyof typeof layouts.done;

export interface KeyboardLayer {
  readonly capital: boolean;
  readonly language: KeyboardLanguage;
  readonly signs: boolean;
}

export interface KeyboardKey {
  readonly id: string;
  readonly row: number;
  /** A letter, or one of the words the layout names: del, shift, signs, language, space, done. */
  readonly says: string;
  /** In columns. */
  readonly wide: number;
  readonly x: number;
}

export const KEYBOARD_COLUMNS = 11;
const wide = layouts.wide as Readonly<Record<string, number>>;
const more = layouts.more as Readonly<Record<string, string>>;

/** The same keys as SDU's keyboard on Android (GlassKeys.java reads the same file): figures always above the letters. */
export const keysOf = ({ language, signs }: KeyboardLayer): readonly KeyboardKey[] => {
  const rows = [...layouts.languages[signs ? "signs" : language], layouts.foot];
  const keys: KeyboardKey[] = [];
  rows.forEach((row, index) => {
    let x = 0;
    for (const says of row) {
      keys.push({ id: `sdu-key-${index}-${says}`, row: index, says, wide: wide[says] ?? 1, x });
      x += wide[says] ?? 1;
    }
  });
  return keys;
};

const START = { ar: "ا", en: "g", signs: "@" } as const;
export const firstKey = (keys: readonly KeyboardKey[], { language, signs }: KeyboardLayer) =>
  keys.find((key) => key.says === START[signs ? "signs" : language]) ?? keys[0];

const middle = (key: KeyboardKey) => key.x + key.wide / 2;

/** Along a row and round its end; up and down to the key that lies nearest. */
export const stepFrom = (keys: readonly KeyboardKey[], at: KeyboardKey, step: KeyboardStep): KeyboardKey => {
  if (step === "left" || step === "right") {
    const row = keys.filter((key) => key.row === at.row);
    const place = row.indexOf(at) + (step === "left" ? -1 : 1);
    return row[(place + row.length) % row.length];
  }
  const row = keys.filter((key) => key.row === at.row + (step === "up" ? -1 : 1));
  return row.reduce(
    (best, key) => (Math.abs(middle(key) - middle(at)) < Math.abs(middle(best) - middle(at)) ? key : best),
    row[0] ?? at,
  );
};

/** What a long press offers: the other forms of a letter, and a Latin one large. */
export const formsOf = (says: string, capital: boolean): readonly string[] => {
  if (says.length > 1) {
    return [];
  }
  const forms = [...(more[says] ?? "")];
  if (capital) {
    return forms.map((form) => form.toUpperCase());
  }
  return /^[a-z]$/.test(says) ? [says.toUpperCase(), ...forms] : forms;
};

export const nameOf = (says: string, layer: KeyboardLayer, done: DoneKind): string => {
  const { language, signs, capital } = layer;
  switch (says) {
    case "signs":
      return layouts.names[signs ? "letters" : "signs"][language];
    case "language":
      return layouts.names.language[language];
    case "space":
      return layouts.names.space[language];
    case "done":
      return layouts.done[done][language];
    default:
      return capital ? says.toUpperCase() : says;
  }
};

/** Without its last letter; whole words once the key is held long enough. */
export const rubOut = (text: string, word = false) =>
  word ? text.replace(/\S+\s*$/, "") : [...text].slice(0, -1).join("");
