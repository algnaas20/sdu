import type { SettingsService } from "../../contracts/preferences";
import { createStore } from "../state/createStore";
import { tvSystem } from "../tvSystem";

import { LIGHT, PART_IDS, type PartId, partsOff, type PartsState, partsToChange } from "./parts";

type Settings = Pick<SettingsService, "getSnapshot" | "update">;
export interface LightenState {
  readonly busy: boolean;
  /** The last change did not come through. */
  readonly failed: boolean;
  /** What the TV has, and what of it is on; undefined until it has answered. */
  readonly now?: PartsState;
}

/**
 * The home screen is up and quiet by the first; the second comes after a Samsung's own late starts; then seldom, for the
 * maker's updates come seldom, and a TV may stay on for weeks.
 */
const LOOKS_MS = [40_000, 140_000, 6 * 60 * 60_000];
/** Somebody turned a part on by another way, such as the tile of casting. */
const PART_WANTED = "samhan:part-wanted";

/** Kept while his yes to setting the TV up has not come through: the button in the gear goes on with it. */
const UNFINISHED = "samhan.prepare";
const unfinished = (now?: boolean) => {
  try {
    if (now === true) {
      localStorage.setItem(UNFINISHED, "1");
    } else if (now === false) {
      localStorage.removeItem(UNFINISHED);
    }
    return localStorage.getItem(UNFINISHED) === "1";
  } catch {
    return false;
  }
};

const state = createStore<LightenState>({ busy: false, failed: false });
export const lightenState = { getSnapshot: state.getSnapshot, subscribe: state.subscribe };

export const lookAtParts = async () => {
  const now = await tvSystem().parts?.read();
  state.set({ ...state.getSnapshot(), now });
  return now;
};

const change = async (wanted: PartsState) => {
  const { parts } = tvSystem();
  if (!parts || state.getSnapshot().busy) {
    return false;
  }
  if (!Object.keys(wanted).length) {
    return true;
  }
  state.set({ ...state.getSnapshot(), busy: true, failed: false });
  const done = await parts.set(wanted).catch(() => false);
  const now = await parts.read().catch(() => undefined);
  state.set({ busy: false, failed: !done, now });
  return done;
};

/** His choice about one part, kept from now on. */
export const choosePart = (settings: Settings, id: PartId, on: boolean) => {
  settings.update({ saduParts: { ...settings.getSnapshot().saduParts, [id]: on } });
  return change({ [id]: on });
};

/** SDU becomes the TV's Home with every right it needs; the TV asks its owner the first time. */
const prepare = async () => {
  unfinished(true);
  state.set({ ...state.getSnapshot(), busy: true, failed: false });
  const ready = (await tvSystem().parts?.prepare().catch(() => false)) ?? false;
  state.set({ ...state.getSnapshot(), busy: false, failed: !ready });
  if (ready) {
    unfinished(false);
  }
  return ready;
};
const asChosen = async (settings: Settings) => {
  const now = await lookAtParts();
  return now ? change(partsToChange(settings.getSnapshot().saduParts ?? {}, now)) : false;
};

/** Everything goes off that he has not turned on himself, and what the first start left undone is done. */
export const lightenNow = async (settings: Settings) => {
  const kept = settings.getSnapshot().saduParts ?? {};
  settings.update({ saduParts: { ...partsOff(LIGHT), ...kept, ads: false } });
  if (state.getSnapshot().busy || (unfinished() && !(await prepare()))) {
    return false;
  }
  return asChosen(settings);
};

/** The first start, with his yes: the TV becomes SDU's and as light as he chose. */
export const prepareTv = async (settings: Settings) => (await prepare()) && asChosen(settings);

/** Tells that a part was turned on from outside the settings: it stays on. */
export const partWanted = (id: PartId) => window.dispatchEvent(new CustomEvent(PART_WANTED, { detail: id }));

/** What he had turned off goes off again after an update of the maker brought it back. */
export const keepLight = (settings: Settings) => {
  let looks = 0;
  let timer = window.setTimeout(function look() {
    const wanted = settings.getSnapshot().saduParts;
    looks += 1;
    timer = window.setTimeout(look, LOOKS_MS[Math.min(looks, LOOKS_MS.length - 1)]);
    if (wanted && Object.keys(wanted).length) {
      void lookAtParts().then((now) => now && change(partsToChange(wanted, now, tvSystem().parts?.startsUndo)));
    }
  }, LOOKS_MS[0]);
  const wanted = (event: Event) => {
    const id = PART_IDS.find((one) => one === (event as CustomEvent<string>).detail);
    const { saduParts } = settings.getSnapshot();
    if (id && saduParts?.[id] === false) {
      settings.update({ saduParts: { ...saduParts, [id]: true } });
    }
  };
  window.addEventListener(PART_WANTED, wanted);
  return () => {
    window.clearTimeout(timer);
    window.removeEventListener(PART_WANTED, wanted);
  };
};
