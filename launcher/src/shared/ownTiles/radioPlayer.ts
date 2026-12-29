/** What becomes of a stream: it sounds, it stands still, or it is over. */
export type RadioWord = "broken" | "playing" | "stuck";

export interface RadioPlayer {
  mute(on: boolean): void;
  start(url: string): void;
  stop(): void;
}

/** A TV whose browser falls silent under the idle card plays by itself (Android: Radio.java). */
export interface TvRadio {
  mute(on: boolean): void;
  play(url: string): void;
  stop(): void;
  subscribe(heard: (word: RadioWord) => void): () => void;
}

/** Played by the page. */
export const pagePlayer = (tell: (word: RadioWord) => void): RadioPlayer => {
  let sound: HTMLAudioElement | undefined;
  let muted = false;
  const stop = () => {
    if (sound) {
      const old = sound;
      sound = undefined;
      old.pause();
      old.removeAttribute("src");
      // Without this the TV goes on fetching.
      old.load();
    }
  };
  return {
    mute(on) {
      muted = on;
      if (sound) {
        sound.muted = on;
      }
    },
    start(url) {
      stop();
      const next = new Audio();
      sound = next;
      const mine = (word: RadioWord) => () => {
        if (sound === next) {
          tell(word);
        }
      };
      next.addEventListener("playing", mine("playing"));
      next.addEventListener("waiting", mine("stuck"));
      next.addEventListener("ended", mine("broken"));
      next.addEventListener("error", mine("broken"));
      next.muted = muted;
      next.src = url;
      next.play().catch(mine("broken"));
    },
    stop,
  };
};

/** Played by the TV. */
export const tvPlayer = (radio: TvRadio, tell: (word: RadioWord) => void): RadioPlayer => {
  let leave: (() => void) | undefined;
  return {
    mute: (on) => radio.mute(on),
    start(url) {
      leave = leave ?? radio.subscribe(tell);
      radio.play(url);
    },
    stop() {
      leave?.();
      leave = undefined;
      radio.stop();
    },
  };
};
