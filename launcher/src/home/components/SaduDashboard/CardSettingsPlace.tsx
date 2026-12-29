import { useLayoutEffect, useRef } from "preact/hooks";

import { type CardLeave, type CardSection, placeCardSettings } from "../../../shared/cardSettings";
import { useTranslation } from "../../../shared/i18n/useTranslation";

import styles from "./CardSettingsPlace.module.css";

/**
 * The room a card gives its own settings; what stands in it is drawn by settings/CardSettings. Drawn out of sight as soon as
 * the card has come to rest, so that a press has nothing left to build.
 */
export const CardSettingsPlace = ({
  section,
  entered,
  hidden = false,
  onLeave,
  class: className,
}: {
  class?: string;
  entered: boolean;
  /** Only made ready. */
  hidden?: boolean;
  onLeave(by: CardLeave): void;
  section: CardSection;
}) => {
  const { language } = useTranslation();
  const host = useRef<HTMLDivElement>(null);
  const leave = useRef(onLeave);
  leave.current = onLeave;
  useLayoutEffect(() => {
    if (host.current) {
      placeCardSettings({ entered, host: host.current, leave: (by) => leave.current(by), section });
    }
  }, [entered, section]);
  useLayoutEffect(() => () => placeCardSettings(undefined), []);
  return (
    <div
      ref={host}
      class={(className ?? "") + (hidden ? " " + styles.ready : "")}
      data-card-settings={section}
      aria-hidden={hidden || undefined}
      // The page of the cameras is laid out from the right in every language; these rows go by the words in them.
      dir={language === "ar" ? "rtl" : "ltr"}
    />
  );
};
