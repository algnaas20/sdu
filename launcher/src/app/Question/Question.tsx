import { GlassSurface } from "../../shared/turaif/GlassSurface/GlassSurface";

import styles from "./Question.module.css";

export interface Answer {
  readonly hint?: string;
  /** Names it for the remote's sound and the focus mark. */
  readonly key: string;
  readonly name: string;
}

interface Props {
  readonly about: string;
  readonly answers: readonly Answer[];
  readonly foot: string;
  readonly onChoose: (index: number) => void;
  /** Which one it is, for the tests and whoever looks for it. */
  readonly question: string;
  readonly title: string;
}

/** One question over Home, with its answers under each other: asked once, on a TV that knows nothing of him yet. */
export const Question = ({ about, answers, foot, onChoose, question, title }: Props) => (
  <div class={styles.frame}>
    <div
      class={styles.card}
      role="dialog"
      aria-modal="true"
      aria-labelledby="first-question"
      aria-describedby="first-question-about"
      {...{ [`data-${question}-question`]: "" }}
    >
      <GlassSurface depth={0.16} />
      <h2 id="first-question" class={styles.title}>
        {title}
      </h2>
      <p id="first-question-about" class={styles.about}>
        {about}
      </p>
      <div class={styles.list} role="group" data-focus-ground>
        <i class={styles.plate} data-focus-drop aria-hidden="true" />
        {answers.map((answer, index) => (
          <button
            key={answer.key}
            type="button"
            class={styles.choice}
            data-key={answer.key}
            tabIndex={-1}
            onClick={() => onChoose(index)}
          >
            <span class={styles.name}>{answer.name}</span>
            <span class={styles.hint}>{answer.hint}</span>
          </button>
        ))}
      </div>
      <p class={styles.later}>{foot}</p>
    </div>
  </div>
);
