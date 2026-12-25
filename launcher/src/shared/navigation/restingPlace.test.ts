import { afterEach, expect, test } from "vitest";

import { restingPlace } from "./restingPlace";

const lay = (node: HTMLElement, box: Partial<Record<string, unknown>>) =>
  Object.entries(box).forEach(([name, value]) => Object.defineProperty(node, name, { configurable: true, value }));

/** One inside the other, the last one innermost. */
const nest = (count: number) =>
  Array.from({ length: count }).reduce<HTMLElement[]>((nodes) => {
    const node = document.createElement("div");
    (nodes[nodes.length - 1] ?? document.body).append(node);
    return [...nodes, node];
  }, []);

afterEach(() => document.body.replaceChildren());

test("adds up the layout, with borders and what has been scrolled away", () => {
  const [frame, list, line] = nest(3);
  lay(frame, { offsetLeft: 100, offsetTop: 40, clientLeft: 2, clientTop: 2, offsetParent: document.body });
  lay(list, { offsetLeft: 10, offsetTop: 20, clientLeft: 1, clientTop: 1, offsetParent: frame, scrollTop: 300 });
  lay(line, { offsetLeft: 5, offsetTop: 700, offsetWidth: 400, offsetHeight: 60, offsetParent: list });
  frame.style.border = "2px solid";
  // One pixel of border, and the scroll bar on the left in Arabic: the browser counts that in offsetLeft already.
  list.style.border = "1px solid";
  Object.defineProperty(list, "clientLeft", { value: 13 });
  expect(restingPlace(line)).toEqual({ place: { left: 118, top: 463, width: 400, height: 60 }, slid: 0 });
});

test("counts where the rows of Home are sent, not how far they have come", () => {
  const [rows, tile] = nest(2);
  lay(rows, { offsetLeft: 0, offsetTop: 116, offsetParent: document.body });
  lay(tile, { offsetLeft: 64, offsetTop: 1000, offsetWidth: 280, offsetHeight: 185, offsetParent: rows });
  rows.style.transform = "translate3d(0px, -627px, 0px)";
  tile.getBoundingClientRect = () => ({ top: 1116 }) as DOMRect;
  expect(restingPlace(tile)).toEqual({ place: { left: 64, top: 489, width: 280, height: 185 }, slid: -627 });
});
