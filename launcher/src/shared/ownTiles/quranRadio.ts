import { createStore } from "../state/createStore";
import { tvSystem } from "../tvSystem";

import { pagePlayer, type RadioPlayer, type RadioWord, tvPlayer } from "./radioPlayer";

/**
 * The Quran station of the Saudi radio, from Riyadh: the broadcaster's own stream, and the one that others use for a TV
 * that cannot play the first. The second sends its listeners on to addresses without encryption, which Android refuses.
 */
export const STATIONS = [
  "https://live.kwikmotion.com/sbrksaquranradiolive/ksaquranradio/playlist.m3u8",
  "https://stream.radiojar.com/0tpy1h0kxtzuv",
] as const;
const AGAIN_MS = [1000, 3000, 8000];
/** A stream that stands still for this long is asked for anew. */
const STUCK_MS = 15_000;

export type RadioState = "failed" | "off" | "on" | "waiting";
type MakePlayer = (tell: (word: RadioWord) => void) => RadioPlayer;

const ownPlayer: MakePlayer = (tell) => {
  const { radio } = tvSystem();
  return radio ? tvPlayer(radio, tell) : pagePlayer(tell);
};

/** Plays while Home is on the screen, the idle card included; an app that he opens has the sound to itself. */
export const createQuranRadio = (makePlayer: MakePlayer = ownPlayer) => {
  const state = createStore<RadioState>("off");
  let player: RadioPlayer | undefined;
  let tries = 0;
  let timer = 0;
  let held = 0;

  const again = () => {
    window.clearTimeout(timer);
    player?.stop();
    if (tries >= AGAIN_MS.length) {
      state.set("failed");
      return;
    }
    state.set("waiting");
    timer = window.setTimeout(() => {
      tries += 1;
      tune();
    }, AGAIN_MS[tries]);
  };
  const heard = (word: RadioWord) => {
    if (state.getSnapshot() !== "on" && state.getSnapshot() !== "waiting") {
      return;
    }
    if (word === "broken") {
      again();
      return;
    }
    window.clearTimeout(timer);
    if (word === "playing") {
      tries = 0;
      state.set("on");
    } else {
      state.set("waiting");
      timer = window.setTimeout(again, STUCK_MS);
    }
  };
  function tune() {
    window.clearTimeout(timer);
    timer = window.setTimeout(again, STUCK_MS);
    player = player ?? makePlayer(heard);
    player.mute(held > 0);
    player.start(STATIONS[tries % STATIONS.length]);
  }
  const stop = () => {
    window.clearTimeout(timer);
    state.set("off");
    player?.stop();
  };
  return {
    getSnapshot: state.getSnapshot,
    /** Somebody calls to prayer: it is silent until then. Returns the way to let it speak again. */
    hush() {
      held += 1;
      player?.mute(true);
      let over = false;
      return () => {
        if (!over) {
          over = true;
          held -= 1;
          player?.mute(held > 0);
        }
      };
    },
    stop,
    subscribe: state.subscribe,
    toggle() {
      const now = state.getSnapshot();
      if (now === "on" || now === "waiting") {
        stop();
        return;
      }
      tries = 0;
      state.set("waiting");
      tune();
    },
  };
};

export const quranRadio = createQuranRadio();
