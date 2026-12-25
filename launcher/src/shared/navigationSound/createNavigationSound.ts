import { drawSound, SOUND_CHOICES, type SoundChoice, type SoundKind } from "./tones";

interface Keys {
  readonly BACK: number;
  readonly DOWN: number;
  readonly ENTER: number;
  readonly ESC: number;
  readonly LEFT: number;
  readonly RIGHT: number;
  readonly UP: number;
}
type AudioWindow = typeof window & { webkitAudioContext?: typeof AudioContext };

/** A move this long after the last key is not his: an answer came, or a list was filled. */
const HIS_MS = 700;
/** The loudspeaker is let go when nobody has pressed for this long; it costs nothing at rest. */
const REST_MS = 15000;
/** Later than this after the key a sound is worse than none: the loudspeaker was still waking up. */
const LATE_MS = 150;
const RAPID_MS = 140;
/** Drawn ahead once the launcher has settled. */
const WARM_AFTER_MS = 6000;
const SETTLE_MS = 200;
/** A key that was let go behind another app never says so. */
const STUCK_MS = 1000;
/** A held key runs softly, not like a rattle. */
const RUNNING = 0.6;
/** The controls that stand for one of the sounds carry it in their data-key, "sadu-sound:harp". */
export const SOUND_KEY = "sadu-sound";
/** What lies over the launcher and takes the keys for itself. */
const ELSEWHERE = "[data-sadu-idle], #fireplace, body.tv";

/**
 * The sound of the remote: one for each key and never two, and the same whatever the key and wherever the mark goes; a
 * pitch of its own for up, down, OK and back was refused on the TV (D-081). Drawn by tones.ts on the first use and played
 * by Web Audio, the same on both kinds of TV. `chosen` answers null until he has been asked (app/SoundQuestion).
 */
export const createNavigationSound = (window: AudioWindow, keys: Keys, chosen: () => SoundChoice | null) => {
  const { document } = window;
  const drawn = new Map<SoundKind, AudioBuffer>();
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
  /** On a choice between sounds every one speaks for itself; everywhere else it is the one he chose. */
  const wanted = (): SoundKind | undefined => {
    const [group, name] = (document.activeElement?.getAttribute("data-key") ?? "").split(":");
    const sound = group === SOUND_KEY ? SOUND_CHOICES.find((choice) => choice === name) : chosen();
    return !sound || sound === "off" ? undefined : sound;
  };
  const soundFor = (audio: AudioContext, kind: SoundKind) => {
    const known = drawn.get(kind);
    if (known) {
      return known;
    }
    const samples = drawSound(kind, audio.sampleRate);
    const buffer = audio.createBuffer(1, samples.length, audio.sampleRate);
    buffer.getChannelData(0).set(samples);
    drawn.set(kind, buffer);
    return buffer;
  };
  const play = (level = 1) => {
    const kind = wanted();
    const audio = !kind || document.hidden || document.querySelector(ELSEWHERE) ? undefined : open();
    if (!kind || !audio) {
      return;
    }
    const asked = window.performance.now();
    const start = () => {
      if (window.performance.now() - asked > LATE_MS) {
        return;
      }
      const source = audio.createBufferSource();
      source.buffer = soundFor(audio, kind);
      const gain = audio.createGain();
      gain.gain.value = level;
      source.connect(gain);
      gain.connect(audio.destination);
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
  const warm = () => {
    const kind = wanted();
    const audio = !kind || document.hidden ? undefined : open();
    if (kind && audio) {
      soundFor(audio, kind);
    }
    // A loudspeaker just opened starts by itself a moment later; only then can it be let go again.
    ahead = window.setTimeout(() => {
      if (!rest) {
        sleep();
      }
    }, SETTLE_MS);
  };

  const pressed = (event: KeyboardEvent) => {
    const now = window.performance.now();
    held = held && now - last.at < STUCK_MS;
    last = { code: event.keyCode, at: now };
    if (event.keyCode === keys.ENTER && !held) {
      held = true;
      // After the key has done its work: switched on in Settings, it is heard at once.
      window.requestAnimationFrame(() => play());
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
  const moved = () => {
    const now = window.performance.now();
    if (!held && now - last.at > HIS_MS) {
      return;
    }
    // OK has made its own sound already.
    if ([keys.UP, keys.DOWN, keys.LEFT, keys.RIGHT, keys.BACK, keys.ESC].includes(last.code)) {
      const level = now - stepped < RAPID_MS ? RUNNING : 1;
      stepped = now;
      play(level);
    }
  };
  window.addEventListener("keydown", pressed, true);
  window.addEventListener("keyup", released, true);
  document.addEventListener("visibilitychange", hidden);
  ahead = window.setTimeout(warm, WARM_AFTER_MS);
  return {
    moved,
    /** Heard without a key: the first one of a choice, which he has not moved to. */
    play: () => play(),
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
