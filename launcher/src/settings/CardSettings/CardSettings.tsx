import { createPortal } from "preact/compat";

import { cardSettings } from "../../shared/cardSettings";
import { useStore } from "../../shared/hooks/useStore";
import { InputScopeContext } from "../../shared/input/context";
import { SettingsProvider } from "../SettingsProvider";
import type { SettingsEnvironment } from "../types";

import { CardPanel } from "./CardPanel";
import type { CardListen } from "./createCardEnvironment";

/** The settings of the card that is open, drawn into the place it gives them. */
export const CardSettings = ({ environment, listen }: { environment: SettingsEnvironment; listen: CardListen }) => {
  const place = useStore(cardSettings);
  // The portal lives only as long as the card: a standing one keeps everything it ever held (preact 10.29).
  return place
    ? createPortal(
        <SettingsProvider environment={environment}>
          <InputScopeContext.Provider value={environment.bridge.inputScope}>
            <CardPanel key={place.section} listen={listen} place={place} />
          </InputScopeContext.Provider>
        </SettingsProvider>,
        place.host,
      )
    : null;
};
