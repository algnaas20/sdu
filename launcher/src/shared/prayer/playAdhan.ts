import { readAdhan } from "./adhanShelf";
import type { AdhanSound } from "./prayerCall";

/**
 * Plays one recording from its beginning, the kept one or straight from the network; `ended` is told once, also when it
 * cannot be played. What it gives back stops it.
 */
export const playAdhan = (
  { url, volume }: Pick<AdhanSound, "url" | "volume">,
  { ended, went }: { ended(played: boolean): void; went?(part: number): void },
) => {
  const sound = new Audio();
  let over = false;
  let held = "";
  let played = false;
  const end = () => {
    if (over) {
      return;
    }
    over = true;
    sound.pause();
    sound.removeAttribute("src");
    sound.load();
    if (held) {
      URL.revokeObjectURL(held);
    }
  };
  const finish = () => {
    if (!over) {
      end();
      ended(played);
    }
  };
  const start = (from: string) => {
    sound.src = from;
    sound.volume = volume;
    sound.play().catch(failed);
  };
  const failed = () => {
    if (over) {
      return;
    }
    if (held && !played) {
      // A TV that cannot play what lies in its own memory may still play it from the network.
      URL.revokeObjectURL(held);
      held = "";
      start(url);
      return;
    }
    finish();
  };
  sound.addEventListener("playing", () => {
    played = true;
  });
  sound.addEventListener("timeupdate", () => {
    if (!over && sound.duration > 0) {
      went?.(Math.min(1, sound.currentTime / sound.duration));
    }
  });
  sound.addEventListener("ended", finish);
  sound.addEventListener("error", failed);
  void readAdhan(url).then((blob) => {
    if (over) {
      return;
    }
    held = blob ? URL.createObjectURL(blob) : "";
    start(held || url);
  });
  return end;
};
