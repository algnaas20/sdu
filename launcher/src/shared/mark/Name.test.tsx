import { render } from "preact";
import { expect, it } from "vitest";

import { Name } from "./Name";

it("two names in two trees of the page have colours of their own", () => {
  const hosts = [document.createElement("div"), document.createElement("div")];
  hosts.forEach((host) => render(<Name />, host));
  const [first, second] = hosts.map((host) => host.querySelector("linearGradient")?.id);
  expect(first).toBeTruthy();
  expect(second).not.toBe(first);
  hosts.forEach((host, index) => {
    const letters = host.querySelector('[data-name-part="letters"] svg');
    expect(letters?.getAttribute("stroke")).toBe(`url(#${[first, second][index]})`);
  });
});
