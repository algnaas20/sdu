// What a maker puts on a TV beside what makes it a TV. SDU turns these off itself, by name, so that nobody has to do it with
// a computer; each can be turned on again in the gear. The names are in platform/android/androidParts.ts and
// platform/tizen/tizenParts.ts, with what may never be there.

export const PART_IDS = [
  /** Advertising, what is watched and how the TV is used: nobody loses anything he can see. */
  "ads",
  "voice",
  "phone",
  "iphone",
  /** The phone as a remote (Google TV app). */
  "control",
  /** The maker's and Google's own shows, games and shops. */
  "extras",
  "channels",
  "things",
  /** Samsung TV Plus and the offers of its Home. */
  "tvplus",
  "games",
  /** Working on a computer or a phone's camera through the TV. */
  "computer",
] as const;
export type PartId = (typeof PART_IDS)[number];

/** By part: true while it is on. Missing where the TV has nothing of it. */
export type PartsState = Partial<Record<PartId, boolean>>;

/** How one kind of TV turns them on and off. */
export interface TvParts {
  /** SDU as Home, with every right it needs, asked from the TV once; false when the TV or its owner said no. */
  prepare(): Promise<boolean>;
  /** Undefined when the TV does not answer, or SDU has no way to it. */
  read(): Promise<PartsState | undefined>;
  /** True when the TV is so afterwards. */
  set(change: PartsState): Promise<boolean>;
  /** A start of the TV may turn off again what he wants, by ways older than this one: then that is kept up as well. */
  readonly startsUndo?: boolean;
}

export const PART_NAMES = {
  ads: "parts.ads",
  channels: "parts.channels",
  computer: "parts.computer",
  control: "parts.control",
  extras: "parts.extras",
  games: "parts.games",
  iphone: "sadu.castIphone",
  phone: "sadu.castPhone",
  things: "parts.things",
  tvplus: "parts.tvplus",
  voice: "parts.voice",
} as const satisfies Record<PartId, unknown>;

/** Goes off when he wants the TV as light as it gets; the phone as a remote stays, few know what it was. */
export const LIGHT: readonly PartId[] = PART_IDS.filter((id) => id !== "control");

export const partsOff = (ids: readonly PartId[]): PartsState =>
  ids.reduce<PartsState>((all, id) => ({ ...all, [id]: false }), {});

/** What to change so that the TV is as he chose; what he never decided stays as it is. */
export const partsToChange = (wanted: PartsState, now: PartsState, startsUndo = false): PartsState =>
  PART_IDS.reduce<PartsState>((all, id) => {
    const choice = wanted[id];
    // Usually only off is kept up: a part he wants may be off by his own hand, in the TV's settings.
    const kept = choice === false || (choice === true && startsUndo);
    return kept && now[id] === !choice ? { ...all, [id]: choice } : all;
  }, {});
