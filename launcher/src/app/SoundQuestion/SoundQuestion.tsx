import type { MessageKey } from "../../shared/i18n/catalogues";
import type { Translate } from "../../shared/i18n/createTranslations";
import { SOUND_KEY } from "../../shared/navigationSound/createNavigationSound";
import type { SoundChoice } from "../../shared/navigationSound/tones";
import { GlassSurface } from "../../shared/turaif/GlassSurface/GlassSurface";

import styles from "./SoundQuestion.module.css";

const WORDS: Record<SoundChoice, { readonly about: MessageKey; readonly name: MessageKey }> = {
  pearl: { name: "sadu.soundPearl", about: "sadu.soundPearlHint" },
  harp: { name: "sadu.soundHarp", about: "sadu.soundHarpHint" },
  crystal: { name: "sadu.soundCrystal", about: "sadu.soundCrystalHint" },
  star: { name: "sadu.soundStar", about: "sadu.soundStarHint" },
  off: { name: "sadu.soundOff", about: "sadu.soundOffHint" },
};

interface Props {
  readonly choices: readonly SoundChoice[];
  readonly onChoose: (choice: SoundChoice) => void;
  readonly translate: Translate;
}

/** Asked once: which of the sounds goes with the remote, or none. Each is heard as soon as the remote stands on it. */
export const SoundQuestion = ({ choices, onChoose, translate }: Props) => (
  <div class={styles.frame}>
    <div
      class={styles.card}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sound-question"
      aria-describedby="sound-question-about"
      data-sound-question
    >
      <GlassSurface depth={0.16} />
      <h2 id="sound-question" class={styles.title}>
        {translate("sadu.soundAsk")}
      </h2>
      <p id="sound-question-about" class={styles.about}>
        {translate("sadu.soundAskHint")}
      </p>
      <div class={styles.list} role="group" data-focus-ground>
        <i class={styles.plate} data-focus-drop aria-hidden="true" />
        {choices.map((choice) => (
          <button
            key={choice}
            type="button"
            class={styles.choice}
            data-key={SOUND_KEY + ":" + choice}
            tabIndex={-1}
            onClick={() => onChoose(choice)}
          >
            <span class={styles.name}>{translate(WORDS[choice].name)}</span>
            <span class={styles.hint}>{translate(WORDS[choice].about)}</span>
          </button>
        ))}
      </div>
      <p class={styles.later}>{translate("sadu.soundAskLater")}</p>
    </div>
  </div>
);
