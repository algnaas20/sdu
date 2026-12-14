import { useStore } from "../../shared/hooks/useStore";
import { useSettingsEnvironment } from "../hooks/useSettingsEnvironment";
import { useSettingsPresentation } from "../hooks/useSettingsPresentation";
import { useDropFromGear } from "../layout/SettingsDrawer/useDropFromGear";
import { SettingsContent } from "../SettingsContent";

import styles from "./SettingsRoot.module.css";

export const SettingsRoot = () => {
  const { view, root } = useSettingsEnvironment();
  const state = useStore(view);
  useSettingsPresentation(state.active);
  useDropFromGear(root, state.open, state.openedAt);
  return (
    <div
      id="editor"
      class={styles.overlay}
      data-settings-drawer="overlay"
      data-colour-picker-open={state.colourPicker ? "true" : undefined}
      hidden={!state.mounted}
      data-resting={state.open ? undefined : "true"}
      aria-hidden={state.open ? undefined : "true"}
      ref={root}
    >
      {state.mounted ? <SettingsContent active={state.active} /> : null}
    </div>
  );
};
