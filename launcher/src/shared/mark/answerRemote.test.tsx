import { fireEvent, render } from "@testing-library/preact";
import { expect, test } from "vitest";

import { nextSeat } from "./answerRemote";
import { Name } from "./Name";
import { SEATS } from "./shapes";

test("left and right move the dot a letter and stop at the ends, up and down go on and turn", () => {
  expect(nextSeat(0, 37, 1)).toEqual({ seat: 0, going: 1 });
  expect(nextSeat(0, 39, 1)).toEqual({ seat: 1, going: 1 });
  expect(nextSeat(3, 37, 1)).toEqual({ seat: 2, going: -1 });
  const last = SEATS.length - 1;
  expect(nextSeat(last, 40, 1)).toEqual({ seat: last - 1, going: -1 });
  expect(nextSeat(0, 38, -1)).toEqual({ seat: 1, going: 1 });
});

test("the tooth under the dot stands up, and only the living name listens", () => {
  const { container, unmount } = render(<Name alive />);
  const under = () => Array.from(container.querySelectorAll("[data-under]"));
  for (let press = 0; press < 4; press += 1) {
    fireEvent.keyDown(window, { keyCode: 39 });
  }
  const teeth = Array.from(container.querySelectorAll('[data-name-part="tooth"]'));
  expect(under()).toEqual([teeth[4]]);
  fireEvent.keyDown(window, { keyCode: 39 });
  expect(under()).toEqual([teeth[2]]);
  unmount();

  const still = render(<Name />);
  fireEvent.keyDown(window, { keyCode: 39 });
  expect(still.container.querySelector<HTMLElement>('[data-name-part="dot"]')?.style.transform).toBe("");
});
