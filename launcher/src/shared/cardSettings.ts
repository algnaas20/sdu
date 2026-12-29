import { createStore, type Store } from "./state/createStore";

/** The cards of Home that have settings of their own. */
export type CardSection = "cameras" | "matches" | "prayer" | "weather";

/** Why the remote leaves them: Back, a step to the side with nothing further there, or up from the first row. */
export type CardLeave = "back" | "side" | "up";

/**
 * Where the settings of a card are drawn: inside the card itself, which stays open around them. The card gives the place
 * and says whether the remote stands in it; the settings draw themselves there (settings/CardSettings) and give it back.
 */
export interface CardSettingsPlace {
  /** The remote stands in them; otherwise they are only seen. */
  readonly entered: boolean;
  readonly host: HTMLElement;
  leave(by: CardLeave): void;
  readonly section: CardSection;
}

const place = createStore<CardSettingsPlace | undefined>(undefined);

export const cardSettings: Store<CardSettingsPlace | undefined> = place;
export const placeCardSettings = (next: CardSettingsPlace | undefined) => place.set(next);
/** True while the remote stands in the settings of a card: its keys are theirs, not the card's. */
export const inCardSettings = () => place.getSnapshot()?.entered === true;
