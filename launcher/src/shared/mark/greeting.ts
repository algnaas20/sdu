import { createStore } from "../state/createStore";

/**
 * The greeting has the screen (app/mountWelcome.tsx). Android draws the cameras over the page: they wait for its end, and
 * so does what would make a modest TV stop for a moment.
 */
export const greeting = createStore(false);
