import { act, screen } from "@testing-library/preact";
import { expect, test, vi } from "vitest";

import english from "../../../shared/i18n/en.json";
import { createNavigation } from "../../../shared/navigation/createNavigation";
import { renderWithEnglish } from "../../../test/renderWithEnglish";

import { SettingsHelp } from "./SettingsHelp";

const navigation = createNavigation(() => undefined);

vi.mock("../../hooks/useSettingsNavigationOwner", () => ({
  useSettingsNavigationOwner: () => navigation,
}));

test("says what the row under the remote does, and otherwise which keys lead where", () => {
  const { container } = renderWithEnglish(
    <>
      <section data-settings-field>
        <p data-settings-heading-description>{english["sadu.idleHint"]}</p>
        <button data-key="night" />
      </section>
      <button data-key="plain" />
      <SettingsHelp />
    </>,
  );
  const help = () => container.querySelector("[data-settings-help]");
  expect(help()?.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(3);
  expect(screen.queryByRole("img")).toBeNull();

  void act(() => {
    navigation.select("night");
  });
  expect(help()?.textContent).toBe(english["sadu.idleHint"]);

  void act(() => {
    navigation.select("plain");
  });
  expect(help()?.querySelectorAll("svg")).toHaveLength(3);
});
