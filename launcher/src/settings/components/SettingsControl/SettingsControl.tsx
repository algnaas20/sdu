import type { JSX } from "preact";
import { flushSync } from "preact/compat";
import { useCallback, useContext, useLayoutEffect, useRef } from "preact/hooks";

import { useStoreSelector } from "../../../shared/hooks/useStore";
import { focusControl } from "../../../shared/navigation/focusControl";
import { useSettingsNavigationOwner } from "../../hooks/useSettingsNavigationOwner";
import { SettingsRow } from "../ControlGroup/row";
import { SettingsLocked } from "../LockedSettings/context";

import styles from "./SettingsControl.module.css";

interface Props extends Omit<JSX.HTMLAttributes<HTMLDivElement>, "class" | "ref"> {
  class?: string;
  focusKey: string;
}

// Focus is rendered from state. Refs supply nodes for measurement and browser focus.
export const SettingsControl = ({ focusKey, class: className = "", onClick, onFocusCapture, ...props }: Props) => {
  const locked = useContext(SettingsLocked);
  const row = useContext(SettingsRow);
  const navigation = useSettingsNavigationOwner();
  const focused = useStoreSelector(navigation, (key) => key === focusKey);
  const ref = useRef<HTMLDivElement>(null);
  const register = useCallback(
    (node: HTMLDivElement | null) => {
      ref.current = node;
      navigation.register(focusKey, node);
    },
    [navigation, focusKey],
  );
  useLayoutEffect(() => {
    if (focused) {
      focusControl(ref.current);
    }
  }, [focused]);
  const select = () => flushSync(() => navigation.select(focusKey));
  return (
    <div
      {...props}
      aria-disabled={locked || props["aria-disabled"]}
      ref={register}
      data-key={focusKey}
      data-inside={row}
      data-focused={focused ? "true" : undefined}
      tabIndex={focused ? 0 : -1}
      onClick={(event) => {
        flushSync(() => {
          navigation.select(focusKey);
          if (!locked) {
            onClick?.(event);
          }
        });
      }}
      onFocusCapture={(event) => {
        select();
        onFocusCapture?.(event);
      }}
      class={styles.control + " " + className}
    />
  );
};
