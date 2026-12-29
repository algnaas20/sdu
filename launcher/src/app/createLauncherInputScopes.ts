import type { HomeBridge, RemoteKeyHandler, SettingsBridge } from "../contracts/launcher";
import { createInputScope } from "../shared/input/createInputScope";

interface KeyTargets {
  fireplace: RemoteKeyHandler;
  home: Pick<HomeBridge, "inputScope">;
  inputs: RemoteKeyHandler;
  /** What SDU's own buttons show over Home (mountOwnButtons). */
  own: RemoteKeyHandler;
  /** Asked over everything else (mountSoundQuestion). */
  question: RemoteKeyHandler;
  settings: Pick<SettingsBridge, "cardScope" | "inputScope">;
}

// Existing screen controllers remain adapters while their controls adopt scoped actions.
export const createLauncherInputScopes = ({ fireplace, home, inputs, own, question, settings }: KeyTargets) => {
  const overlay = (handler: RemoteKeyHandler) =>
    createInputScope({
      isActive: handler.isActive,
      subscribe: handler.subscribe,
      handle(event) {
        if (event.phase === "down") {
          handler.keydown(event.code, event.nativeEvent);
        }
        return "native";
      },
    });
  return [
    overlay(question),
    overlay(own),
    overlay(fireplace),
    overlay(inputs),
    ...(settings.cardScope ? [settings.cardScope] : []),
    settings.inputScope,
    home.inputScope,
  ];
};
