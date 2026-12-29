import { createRef } from "preact";

import type { KeyHandler } from "../../contracts/launcher";
import { cardSettings } from "../../shared/cardSettings";
import { createInputScope } from "../../shared/input/createInputScope";
import { createNavigation } from "../../shared/navigation/createNavigation";
import { createStore } from "../../shared/state/createStore";
import { followRow } from "../hooks/followRow";
import type { SettingsDrawerState } from "../layout/categories";
import type { SettingsEnvironment } from "../types";

/**
 * The settings of a card beside those of the gear: the same preferences and the same fields, with stops, scroll and keys of
 * their own. The keys are theirs while the card says that the remote stands in them.
 */
export const createCardEnvironment = (gear: SettingsEnvironment) => {
  let hears: KeyHandler | undefined;
  const scope = createInputScope({
    modal: true,
    subscribe: cardSettings.subscribe,
    isActive: () => cardSettings.getSnapshot()?.entered === true,
    handle(event) {
      if (event.phase === "down") {
        hears?.(event.code, event.nativeEvent);
      }
      return "native";
    },
  });
  const categoryScroll = createRef<HTMLDivElement>();
  const environment: SettingsEnvironment = {
    ...gear,
    bridge: { ...gear.bridge, inputScope: scope },
    categoryContent: createRef<HTMLDivElement>(),
    categoryMenu: createRef<HTMLDivElement>(),
    categoryScroll,
    // A card shows one section, and that one is open.
    drawer: createStore<SettingsDrawerState>({ category: "home", expanded: true }),
    navigation: createNavigation((element) => followRow(element, categoryScroll.current)),
    panes: new Map(),
    // SDU's keyboard lies over the whole screen, not inside the card.
    root: { current: document.body as HTMLDivElement },
  };
  return {
    environment,
    /** Whoever is drawn in the card now hears the keys, until the returned call. */
    listen(handler: KeyHandler) {
      hears = handler;
      return () => {
        hears = undefined;
      };
    },
    scope,
  };
};

export type CardListen = ReturnType<typeof createCardEnvironment>["listen"];
