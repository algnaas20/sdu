import type { RefObject } from "preact";
import { flushSync } from "preact/compat";
import { useCallback, useLayoutEffect } from "preact/hooks";

import type { InputResult, ScopedInputEvent } from "../../../contracts/remoteInput";
import { useInputScope } from "../../../shared/input/useInputScope";
import { tvSystem } from "../../../shared/tvSystem";
import { useSettingsEnvironment } from "../../hooks/useSettingsEnvironment";
import { useSettingsNavigationOwner } from "../../hooks/useSettingsNavigationOwner";

const NATIVE_CONFIRM_KEY = "Enter";

interface Options {
  active: boolean;
  autoFocus: boolean;
  input: RefObject<HTMLInputElement>;
  /** SDU's own keyboard, while it is up: it hears the keys first. */
  keyboard?(event: ScopedInputEvent): InputResult;
  onSubmit?(): void;
}

export const useTextInputScope = ({ active, autoFocus, input, keyboard, onSubmit }: Options) => {
  const { services } = useSettingsEnvironment();
  const navigation = useSettingsNavigationOwner();
  const subscribe = useCallback(
    (listener: () => void) => {
      const field = input.current;
      field?.addEventListener("focus", listener);
      field?.addEventListener("blur", listener);
      return () => {
        field?.removeEventListener("focus", listener);
        field?.removeEventListener("blur", listener);
      };
    },
    [input],
  );
  const finish = (submit: boolean) =>
    flushSync(() => {
      input.current?.blur();
      if (submit) {
        onSubmit?.();
      }
      navigation.focus();
    });
  useInputScope({
    allowActionRepeats: true,
    isActive: () => active && input.current !== null && document.activeElement === input.current,
    subscribe,
    onCancel() {
      if (document.activeElement === input.current) {
        input.current?.blur();
      }
    },
    handle(event) {
      const { action, code, nativeEvent, phase } = event;
      if (keyboard?.(event) === "handled") {
        return "handled";
      }
      // Android's keyboards still call the last word unfinished when their own "done" comes, and it comes as Enter.
      const unfinished = nativeEvent.isComposing && action !== "done" && !tvSystem().configureRemote;
      if (phase === "up" || unfinished) {
        return "native";
      }
      const submit = code === services.config.KEY.ENTER || nativeEvent.key === NATIVE_CONFIRM_KEY || action === "done";
      if (!submit && action !== "back" && action !== "cancel") {
        return "native";
      }
      if (event.repeat) {
        // Still the press that opened the field.
        return "handled";
      }
      finish(submit);
      return "handled";
    },
  });
  useLayoutEffect(() => {
    if (active && autoFocus) {
      input.current?.focus();
    }
  }, [active, autoFocus, input]);
  return finish;
};
