import type { SettingsService } from "../../contracts/preferences";
import { createStore } from "../state/createStore";
import { tvSystem } from "../tvSystem";

import { LIGHT, PART_IDS, type PartId, type PartsState, partsToChange } from "./parts";

type Settings = Pick<SettingsService, "getSnapshot" | "update">;
export interface LightenState {
  readonly busy: boolean;
  /** The last change did not come through. */
  readonly failed: boolean;
  /** What the TV has, and what of it is on; undefined until it has answered once. */
  readonly now?: PartsState;
}
/** Whether SDU has set this TV up: he said yes and it did not come through, or he said not now. */
export type SetUp = "done" | "later" | "unfinished";

/**
 * The home screen is up and quiet by the first; the second comes after a Samsung's own late starts; then seldom, for the
 * maker's updates come seldom, and a TV may stay on for weeks.
 */
const LOOKS_MS = [40_000, 140_000, 6 * 60 * 60_000];
/** Somebody turned a part on by another way, such as the tile of casting. */
const PART_WANTED = "samhan:part-wanted";
const ASK = "samhan:ask-lighten";
const SET_UP = "samhan.prepare";

export const setUp = (): SetUp => {
  try {
    const kept = localStorage.getItem(SET_UP);
    return kept === "later" || kept === "unfinished" ? kept : "done";
  } catch {
    return "done";
  }
};
export const keepSetUp = (next: SetUp) => {
  try {
    if (next === "done") {
      localStorage.removeItem(SET_UP);
    } else {
      localStorage.setItem(SET_UP, next);
    }
  } catch {
    // Without it the button in the gear only lightens.
  }
};

const state = createStore<LightenState>({ busy: false, failed: false });
export const lightenState = { getSnapshot: state.getSnapshot, subscribe: state.subscribe };
const say = (next: Partial<LightenState>) => state.set({ ...state.getSnapshot(), ...next });

/** One after the other: what he presses while the TV is still at the last one is done after it. */
let last: Promise<unknown> = Promise.resolve();
let left = 0;
const inTurn = (work: () => Promise<boolean>) => {
  left += 1;
  say({ busy: true });
  const mine = last.then(work).then(
    (done) => done,
    () => false,
  );
  last = mine.then((done) => {
    left -= 1;
    say({ busy: left > 0, failed: !done });
  });
  return mine;
};

/** Switches he pressed that wait for their turn: they stand where he put them until then. */
let wishes: PartsState = {};

/** An answer that does not come takes nothing away of what was known. */
const read = async () => {
  const now = await tvSystem()
    .parts?.read()
    .catch(() => undefined);
  if (now) {
    say({ now: { ...now, ...wishes } });
  }
  return now;
};
export const lookAtParts = read;

const change = async (wanted: PartsState) => {
  const { parts } = tvSystem();
  if (!parts) {
    return false;
  }
  if (!Object.keys(wanted).length) {
    return true;
  }
  const done = await parts.set(wanted).catch(() => false);
  await read();
  return done;
};
const asChosen = async (settings: Settings) => {
  const now = await read();
  return now !== undefined && change(partsToChange(settings.getSnapshot().saduParts ?? {}, now));
};

/** His choice about one part, kept from now on. */
export const choosePart = (settings: Settings, id: PartId, on: boolean) => {
  settings.update({ saduParts: { ...settings.getSnapshot().saduParts, [id]: on } });
  // The switch goes where he put it at once; the TV's own answer comes after.
  wishes = { ...wishes, [id]: on };
  say({ now: { ...state.getSnapshot().now, [id]: on } });
  return inTurn(() => {
    if (wishes[id] === on) {
      const { [id]: _done, ...others } = wishes;
      wishes = others;
    }
    return change({ [id]: on });
  });
};

/** What "as light as it gets" would turn off now beside ads: what is on and he has not asked for by name. */
export const heavyParts = ({ saduParts }: { saduParts: PartsState | null }): PartId[] => {
  const { now } = state.getSnapshot();
  return LIGHT.filter((id) => id !== "ads" && now?.[id] === true && saduParts?.[id] !== true);
};

/** Turns off what he has chosen to be off, and nothing else. */
export const lighten = (settings: Settings) => inTurn(() => asChosen(settings));

/** The first start, with his yes: the TV becomes SDU's, which it asks its owner about once, and then as light as he chose. */
export const prepareTv = (settings: Settings) => {
  keepSetUp("unfinished");
  return inTurn(async () => {
    if (!(await tvSystem().parts?.prepare())) {
      return false;
    }
    keepSetUp("done");
    return asChosen(settings);
  });
};

/** From the gear: the same question as at the first start, which says by name what goes off. */
export const askLighten = () => window.dispatchEvent(new Event(ASK));
export const onAskLighten = (ask: () => void) => {
  window.addEventListener(ASK, ask);
  return () => window.removeEventListener(ASK, ask);
};

/** Tells that a part was turned on from outside the settings: it stays on. */
export const partWanted = (id: PartId) => window.dispatchEvent(new CustomEvent(PART_WANTED, { detail: id }));

/** What he had turned off goes off again after an update of the maker brought it back. */
export const keepLight = (settings: Settings) => {
  let looks = 0;
  let timer = window.setTimeout(function look() {
    const wanted = settings.getSnapshot().saduParts;
    const { parts, permission } = tvSystem();
    looks += 1;
    timer = window.setTimeout(look, LOOKS_MS[Math.min(looks, LOOKS_MS.length - 1)]);
    // Without his yes to the TV's own question nothing is tried: each try would bring that question back.
    if (parts && wanted && Object.keys(wanted).length && permission?.allowed() !== false && !left) {
      void read().then((now) => {
        const missing = now ? partsToChange(wanted, now, parts.startsUndo) : {};
        return Object.keys(missing).length ? inTurn(() => change(missing)) : undefined;
      });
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
