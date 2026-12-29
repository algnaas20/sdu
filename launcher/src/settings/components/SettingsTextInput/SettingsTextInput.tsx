import { createPortal } from "preact/compat";
import { useLayoutEffect, useRef, useState } from "preact/hooks";

import { useStoreSelector } from "../../../shared/hooks/useStore";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { OnScreenKeyboard } from "../../../shared/keyboard/OnScreenKeyboard/OnScreenKeyboard";
import { useKeyboard } from "../../../shared/keyboard/OnScreenKeyboard/useKeyboard";
import { glideScroll } from "../../../shared/navigation/glideScroll";
import { restingPlace } from "../../../shared/navigation/restingPlace";
import { tvSystem } from "../../../shared/tvSystem";
import { useSettingsEnvironment } from "../../hooks/useSettingsEnvironment";
import { SettingsControl } from "../SettingsControl/SettingsControl";

import styles from "./SettingsTextInput.module.css";
import type { TextInputValue } from "./useTextInputDraft";
import { useTextInputDraft } from "./useTextInputDraft";
import { useTextInputScope } from "./useTextInputScope";

const ROOM_ABOVE_PX = 90;

/** As if it had been typed: the field's own listeners hear it. */
const write = (field: HTMLInputElement, text: string) => {
  Object.assign(field, { value: text });
  field.dispatchEvent(new Event("input", { bubbles: true }));
};

interface Props extends TextInputValue {
  active?: boolean;
  autoFocus?: boolean;
  enterKeyHint?: "done" | "search";
  focusKey: string;
  label: string;
  maxLength: number;
  name?: string;
  onSubmit?(): void;
  placeholder?: string;
  prefix?: string;
  /** Dots instead of what he types. */
  secret?: boolean;
}

export const SettingsTextInput = ({
  active = true,
  autoFocus = false,
  enterKeyHint = "done",
  focusKey,
  label,
  maxLength,
  name,
  onCommit,
  onSubmit,
  onValueChange,
  placeholder,
  prefix,
  secret = false,
  value,
}: Props) => {
  const input = useRef<HTMLInputElement>(null);
  const draft = useTextInputDraft({ value, onCommit, onValueChange });
  const { categoryScroll, root, settings } = useSettingsEnvironment();
  const { language } = useTranslation();
  const wanted = useStoreSelector(settings, ({ saduKeyboard }) => saduKeyboard);
  // On Android SDU's keyboard is the TV's own, for every app (SduKeyboard.java); elsewhere it lies over these pages.
  const own = wanted && !tvSystem().configureRemote;
  const [writing, setWriting] = useState(false);
  const finish = useRef<(submit: boolean) => void>(() => undefined);
  const keyboard = useKeyboard({
    language: language === "ar" ? "ar" : "en",
    text: () => input.current?.value ?? "",
    change(next) {
      if (input.current) {
        write(input.current, next.slice(0, maxLength));
      }
    },
    done: () => finish.current(true),
  });
  finish.current = useTextInputScope({
    active,
    autoFocus,
    input,
    keyboard: own && writing ? keyboard.receive : undefined,
    onSubmit,
  });
  useLayoutEffect(() => {
    const scroll = categoryScroll.current;
    const field = input.current?.closest("[data-key]");
    if (!writing || !scroll || !(field instanceof HTMLElement)) {
      return;
    }
    // What he writes in, and what is suggested under it, stay in sight above the keys.
    scroll.setAttribute("data-over-keyboard", "");
    glideScroll(
      scroll,
      restingPlace(field).place.top - restingPlace(scroll).place.top - ROOM_ABOVE_PX,
      scroll.querySelector("[data-section-pane]:not([hidden])"),
    );
    return () => scroll.removeAttribute("data-over-keyboard");
  }, [categoryScroll, writing]);
  return (
    <SettingsControl class={styles.control} focusKey={focusKey} onClick={() => input.current?.focus()}>
      {prefix ? <span class={styles.prefix}>{prefix}</span> : null}
      <input
        {...draft}
        ref={input}
        class={styles.field}
        type={secret ? "password" : "text"}
        name={name}
        autoComplete="off"
        enterKeyHint={enterKeyHint}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-label={label}
        // The TV shows no keyboard of its own for a field it may not write in.
        readOnly={own}
        inputMode={own ? "none" : undefined}
        aria-activedescendant={own && writing ? keyboard.state.at.id : undefined}
        onFocus={() => {
          draft.onFocus();
          setWriting(true);
        }}
        onBlur={(event) => {
          setWriting(false);
          draft.onBlur(event);
        }}
      />
      {own && writing && root.current
        ? createPortal(
            <OnScreenKeyboard
              state={keyboard.state}
              done={enterKeyHint}
              onPoint={keyboard.point}
              onTap={keyboard.tap}
            />,
            root.current,
          )
        : null}
    </SettingsControl>
  );
};
