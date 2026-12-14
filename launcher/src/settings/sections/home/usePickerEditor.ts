import { flushSync } from "preact/compat";
import { useEffect, useLayoutEffect, useState } from "preact/hooks";

import { useStoreSelector } from "../../../shared/hooks/useStore";
import { useInputScope } from "../../../shared/input/useInputScope";
import { useSettingsEnvironment } from "../../hooks/useSettingsEnvironment";

// The editor that is open now; opening another one closes it.
const openEditors = new Set<(id: string) => void>();

// One open editor in the الرئيسية pane at a time; Back closes it and returns to its button.
export const usePickerEditor = (id: string, active: boolean) => {
  const { navigation, drawer } = useSettingsEnvironment();
  const shown = useStoreSelector(drawer, (state) => state.expanded && state.category === "appearance");
  const enabled = active && shown;
  const [editing, setEditing] = useState(false);
  const close = () =>
    flushSync(() => {
      setEditing(false);
      navigation.select(id + ":change");
    });
  useLayoutEffect(() => {
    if (!enabled) {
      setEditing(false);
    }
  }, [enabled]);
  useEffect(() => {
    const other = (opened: string) => {
      if (opened !== id) {
        setEditing(false);
      }
    };
    openEditors.add(other);
    return () => {
      openEditors.delete(other);
    };
  }, [id]);
  const inputScope = useInputScope({
    isActive: () => enabled && editing,
    handle({ action, phase }) {
      if (phase === "down" && action === "back") {
        close();
        navigation.focus();
        return "handled";
      }
      return "unhandled";
    },
  });
  return {
    editing: enabled && editing,
    enabled,
    inputScope,
    navigation,
    close,
    toggle(first: string) {
      if (editing) {
        close();
        return;
      }
      flushSync(() => {
        openEditors.forEach((closeOther) => closeOther(id));
        setEditing(true);
        navigation.select(first);
      });
    },
  };
};
