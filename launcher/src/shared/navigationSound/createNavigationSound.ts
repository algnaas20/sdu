import type { FocusMove } from "../focusMark/startFocusMark";

import { drawSound, SOUND_NAMES, type SoundName } from "./tones";

interface Keys {
  readonly BACK: number;
  readonly DOWN: number;
  readonly ENTER: number;
  readonly ESC: number;
  readonly LEFT: number;
  readonly RIGHT: number;
  readonly UP: number;
}
interface Played {
  /** Louder or softer than drawn. */
  readonly level?: number;
  /** -1 the left loudspeaker, 1 the right one. */
  readonly pan?: number;
  readonly rate?: number;
}
type AudioWindow = typeof window & { webkitAudioContext?: typeof AudioContext };

/** A move this long after the last key is not his: an answer came, or a list was filled. */
const HIS_MS = 700;
/** The loudspeaker is let go when nobody has pressed for this long; it costs nothing at rest. */
const REST_MS = 15000;
/** Later than this after the key a sound is worse than none: the loudspeaker was still waking up. */
const LATE_MS = 150;
const RAPID_MS = 140;
/** Drawn ahead once the launcher has settled, one sound at a time. */
const WARM_AFTER_MS = 6000;
/** A key that was let go behind another app never says so. */
const STUCK_MS = 1000;
/** How far a sound leans to the side the mark stands on. */
const LEAN = 0.4;
/** Up a whole tone higher, down one lower, so that the ear knows as well. */
const HIGHER = 1.122;
/** The same sound twice in a row tires: each one is a hair higher or lower, louder or softer than the last. */
const PITCH_PLAY = 0.004;
const LEVEL_PLAY = 0.08;
const chance = () => Math.random() * 2 - 1;
/** What lies over the launcher and takes the keys for itself. */
const ELSEWHERE = "[data-sadu-idle], #fireplace, body.tv";

/**
 * The sound of the remote: a step with the focus mark, a touch for OK, a lower one for the way back; one for each key and
 * never two. Drawn by tones.ts on the first use and played by Web Audio, the same on both kinds of TV.
 */
export const createNavigationSound = (window: AudioWindow, keys: Keys, wanted: () => boolean) => {
  const { document } = window;
  const drawn = new Map<SoundName, AudioBuffer>();
  let context: AudioContext | undefined;
  let broken = false;
  let rest = 0;
  let ahead = 0;
  let last = { code: 0, at: -HIS_MS };
  let stepped = -RAPID_MS;
  let held = false;

  const sleep = () => {
    window.clearTimeout(rest);
    rest = 0;
    if (context?.state === "running") {
      context.suspend().catch(() => undefined);
    }
  };
  const open = () => {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!context && !broken && Audio) {
      try {
        context = new Audio({ latencyHint: "interactive" });
      } catch {
        // A TV without a free loudspeaker stays silent; nothing else depends on it.
        broken = true;
      }
    }
    return context;
  };
  const bufferOf = (audio: AudioContext, name: SoundName) => {
    const known = drawn.get(name);
    if (known) {
      return known;
    }
    const samples = drawSound(name, audio.sampleRate);
    const buffer = audio.createBuffer(1, samples.length, audio.sampleRate);
    buffer.getChannelData(0).set(samples);
    drawn.set(name, buffer);
    return buffer;
  };
  const play = (name: SoundName, { level = 1, pan = 0, rate = 1 }: Played = {}) => {
    const audio = !wanted() || document.hidden || document.querySelector(ELSEWHERE) ? undefined : open();
    if (!audio) {
      return;
    }
    const asked = window.performance.now();
    const start = () => {
      if (window.performance.now() - asked > LATE_MS) {
        return;
      }
      const source = audio.createBufferSource();
      source.buffer = bufferOf(audio, name);
      source.playbackRate.value = rate * (1 + chance() * PITCH_PLAY);
      const gain = audio.createGain();
      gain.gain.value = level * (1 + chance() * LEVEL_PLAY);
      source.connect(gain);
      if (audio.createStereoPanner) {
        const side = audio.createStereoPanner();
        side.pan.value = pan;
        gain.connect(side);
        side.connect(audio.destination);
      } else {
        gain.connect(audio.destination);
      }
      source.start();
    };
    if (audio.state === "running") {
      start();
    } else {
      audio.resume().then(start, () => undefined);
    }
    window.clearTimeout(rest);
    rest = window.setTimeout(sleep, REST_MS);
  };

  /** The first key must not wait for the drawing. */
  const warm = (left: readonly SoundName[] = SOUND_NAMES) => {
    const audio = !wanted() || document.hidden ? undefined : open();
    if (!audio || !left.length) {
      if (!rest) {
        sleep();
      }
      return;
    }
    bufferOf(audio, left[0]);
    ahead = window.setTimeout(() => warm(left.slice(1)), 60);
  };

  const pressed = (event: KeyboardEvent) => {
    const now = window.performance.now();
    held = held && now - last.at < STUCK_MS;
    last = { code: event.keyCode, at: now };
    if (event.keyCode === keys.ENTER && !held) {
      held = true;
      // After the key has done its work: switched on in Settings, it is heard at once.
      window.requestAnimationFrame(() => play("press"));
    }
  };
  const released = (event: KeyboardEvent) => {
    if (event.keyCode === keys.ENTER) {
      held = false;
    }
  };
  const hidden = () => {
    if (document.hidden) {
      held = false;
      sleep();
    }
  };
  /** The focus mark has set out for another place. */
  const moved = ({ x }: FocusMove) => {
    const now = window.performance.now();
    if (!held && now - last.at > HIS_MS) {
      return;
    }
    const pan = (x / window.innerWidth - 0.5) * 2 * LEAN;
    if (last.code === keys.BACK || last.code === keys.ESC) {
      play("back", { pan });
    } else if ([keys.UP, keys.DOWN, keys.LEFT, keys.RIGHT].includes(last.code)) {
      // A held key runs softly, not like a rattle.
      const level = now - stepped < RAPID_MS ? 0.6 : 1;
      stepped = now;
      const rate = { [keys.UP]: HIGHER, [keys.DOWN]: 1 / HIGHER }[last.code] ?? 1;
      play("move", { level, pan, rate });
    }
  };
  window.addEventListener("keydown", pressed, true);
  window.addEventListener("keyup", released, true);
  document.addEventListener("visibilitychange", hidden);
  ahead = window.setTimeout(warm, WARM_AFTER_MS);
  return {
    moved,
    dispose() {
      window.removeEventListener("keydown", pressed, true);
      window.removeEventListener("keyup", released, true);
      document.removeEventListener("visibilitychange", hidden);
      window.clearTimeout(rest);
      window.clearTimeout(ahead);
      context?.close().catch(() => undefined);
      context = undefined;
    },
  };
};
