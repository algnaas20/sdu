import { SEATS, SEEN } from "./shapes";

const LEFT = 37;
const UP = 38;
const RIGHT = 39;
const DOWN = 40;
/** The three last seats are on the teeth that point up. */
const FIRST_TOOTH = SEATS.length - 3;
const WAVE_MS = 420;
/** The last tooth sets out this much after the first. */
const WAVE_ACROSS_MS = 260;

/** The seat after a press: left and right are the ones on the remote; up and down go on and turn at the ends. */
export const nextSeat = (seat: number, key: number, going: number) => {
  const sideways = key === RIGHT ? 1 : -1;
  const step = key === LEFT || key === RIGHT ? sideways : going;
  const next = seat + step;
  if (next >= 0 && next < SEATS.length) {
    return { seat: next, going: step };
  }
  return key === UP || key === DOWN ? { seat: seat - step, going: -step } : { seat, going };
};

/**
 * The seen and the dot of a name on the screen answer the arrows: the dot goes on to the next letter, a wave runs through
 * the teeth from the side of the press, and the tooth under the dot stands up. The key itself is left alone.
 */
export const answerRemote = (host: HTMLElement) => {
  const window = host.ownerDocument.defaultView as Window;
  const teeth = Array.from(host.querySelectorAll<HTMLElement>('[data-name-part="tooth"]'));
  const dot = host.querySelector<HTMLElement>('[data-name-part="dot"]') as HTMLElement;
  let seat = 0;
  let going = 1;
  let turn = 0;
  const onKey = ({ keyCode }: KeyboardEvent) => {
    if (keyCode < LEFT || keyCode > DOWN) {
      return;
    }
    ({ seat, going } = nextSeat(seat, keyCode, going));
    turn += going * 90;
    const [x, y] = SEATS[seat];
    const [homeX, homeY] = SEATS[0];
    dot.style.transform = `translate3d(${(x - homeX) / 100}em, ${(y - homeY) / 100}em, 0) rotate(${turn}deg)`;
    teeth.forEach((tooth, index) => {
      // Seats count from the left, the teeth of the seen from the right, and every second one points down.
      if (seat >= FIRST_TOOTH && index === (SEATS.length - 1 - seat) * 2) {
        tooth.setAttribute("data-under", "true");
      } else {
        tooth.removeAttribute("data-under");
      }
      const late = (going > 0 ? teeth.length - 1 - index : index) / (teeth.length - 1);
      tooth.animate?.(
        [
          { transform: "none" },
          { transform: `translate3d(0, ${SEEN[index].down ? 0.13 : -0.13}em, 0) scale(1.05, 1.14)` },
          { transform: "none" },
        ],
        { delay: late * WAVE_ACROSS_MS, duration: WAVE_MS, easing: "ease-in-out" },
      );
    });
  };
  window.addEventListener("keydown", onKey, true);
  return () => window.removeEventListener("keydown", onKey, true);
};
