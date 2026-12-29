import { createStore } from "../state/createStore";

/** The camera whose part to watch he is choosing now: its large picture shows beside the settings what is left out. */
export const zoneShown = createStore<{ readonly channel: number; readonly street: boolean } | undefined>(undefined);
