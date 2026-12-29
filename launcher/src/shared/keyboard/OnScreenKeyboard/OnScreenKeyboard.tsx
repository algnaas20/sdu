import { ArrowBigUp, Delete } from "lucide-preact";
import type { JSX } from "preact";

import { Icon } from "../../icons/Icon/Icon";
import { GlassSurface } from "../../turaif/GlassSurface/GlassSurface";
import { type DoneKind, type KeyboardKey, nameOf } from "../keyboardModel";

import styles from "./OnScreenKeyboard.module.css";
import type { KeyboardState } from "./useKeyboard";

const place = (x: number, wide: number) => ({ "--x": x, "--wide": wide }) as JSX.CSSProperties;

/** SDU's keyboard over its own pages, in the same glass and with the same keys as on Android (GlassKeys.java). */
export const OnScreenKeyboard = ({
  done,
  onPoint,
  onTap,
  state,
}: {
  done: DoneKind;
  onPoint(key: KeyboardKey): void;
  onTap(key: KeyboardKey): void;
  state: KeyboardState;
}) => {
  const { at, choice, forms, keys, layer } = state;
  const leftward = layer.language === "ar" && !layer.signs;
  return (
    // A pointer on the keys leaves the focus in the field: without it the keyboard would close.
    <div class={styles.keyboard} data-sdu-keyboard role="group" onMouseDown={(event) => event.preventDefault()}>
      <GlassSurface depth={0.16} />
      <div class={styles.keys} key={layer.language + String(layer.signs)}>
        {keys.map((key) => (
          <span
            key={key.id}
            id={key.id}
            class={styles.key}
            style={place(key.x, key.wide)}
            data-row={key.row}
            data-at={key === at ? "true" : undefined}
            data-strong={
              key.says === "done" || (key.says === "shift" && layer.capital) || (key.says === "signs" && layer.signs)
                ? "true"
                : undefined
            }
            data-word={key.says.length > 1 ? "true" : undefined}
            onMouseEnter={() => onPoint(key)}
            onClick={() => onTap(key)}
          >
            {key.says === "del" && <Icon icon={Delete} class={leftward ? styles.turned : undefined} />}
            {key.says === "shift" && <Icon icon={ArrowBigUp} />}
            {key.says !== "del" && key.says !== "shift" && nameOf(key.says, layer, done)}
          </span>
        ))}
        {forms.length > 0 && (
          <div
            class={styles.forms}
            style={place(at.x + at.wide / 2, 1)}
            data-row={at.row}
            dir={leftward ? "rtl" : "ltr"}
          >
            {forms.map((form, index) => (
              <span key={form} data-chosen={index === choice ? "true" : undefined}>
                {form}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
