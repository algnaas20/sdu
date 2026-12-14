import { act, fireEvent, screen } from "@testing-library/preact";
import { expect, test, vi } from "vitest";

import type { LauncherUpdateNotice, LauncherUpdateSnapshot } from "../../../contracts/updates";
import { createStore } from "../../../shared/state/createStore";
import { renderWithEnglish } from "../../../test/renderWithEnglish";
import type { HomeEnvironment, HomeState } from "../../types";

import { SaduUpdateNotice, UPDATE_EVENT, UPDATE_KEY } from "./SaduUpdateNotice";

const noUpdate: LauncherUpdateSnapshot = {
  check: "idle",
  install: "none",
  installedVersion: "1.0.0",
  latestVersion: null,
  releaseNotes: [],
  unread: false,
};

const setup = () => {
  const store = createStore(noUpdate);
  const updates: LauncherUpdateNotice = { ...store, acknowledge: vi.fn(), checkNow: vi.fn(), install: vi.fn() };
  const nodes = new Map<string, HTMLElement>();
  const homeState = createStore({ active: true, selected: "gear" } as HomeState);
  const env = {
    updates,
    nodes,
    state: homeState,
    select: vi.fn(),
  } as unknown as HomeEnvironment;
  renderWithEnglish(<SaduUpdateNotice env={env} />);
  return { store, updates, nodes, homeState };
};

test("Home shows the new version beside the gear until the update is read", async () => {
  const { store, nodes } = setup();
  expect(document.querySelector("[data-home-update-label]")).toBeNull();

  await act(() => store.set({ ...noUpdate, latestVersion: "1.1.0", unread: true }));
  expect(screen.getByRole("status").textContent).toBe("Update available: 1.1.0");
  // A label that only tells is not a stop for the remote.
  expect(nodes.has(UPDATE_KEY)).toBe(false);

  await act(() => store.set({ ...noUpdate, latestVersion: "1.1.0", unread: false }));
  expect(document.querySelector("[data-home-update-label]")).toBeNull();
});

test("a downloading update only tells; a ready one joins the header and OK installs it", async () => {
  const { store, updates, nodes } = setup();
  await act(() => store.set({ ...noUpdate, latestVersion: "1.1.0", install: "downloading" }));
  expect(screen.getByRole("status").textContent).toBe("Downloading update 1.1.0");
  expect(nodes.has(UPDATE_KEY)).toBe(false);

  await act(() => store.set({ ...noUpdate, latestVersion: "1.1.0", install: "ready" }));
  const label = screen.getByRole("button");
  expect(label.textContent).toBe("Update 1.1.0 is ready · press OK to install");
  expect(nodes.get(UPDATE_KEY)).toBe(label);

  // OK from the remote reaches the label through the Home controller's event.
  window.dispatchEvent(new CustomEvent(UPDATE_EVENT));
  fireEvent.click(label);
  expect(updates.install).toHaveBeenCalledTimes(2);

  await act(() => store.set({ ...noUpdate, latestVersion: "1.1.0", install: "failed" }));
  expect(screen.getByRole("button").textContent).toBe("Update failed · press OK to try again");

  await act(() => store.set(noUpdate));
  expect(nodes.has(UPDATE_KEY)).toBe(false);
  window.dispatchEvent(new CustomEvent(UPDATE_EVENT));
  expect(updates.install).toHaveBeenCalledTimes(2);
});

test("the focused label stays a stop when OK starts a download, until the remote moves away", async () => {
  const { store, nodes, homeState } = setup();
  await act(() => store.set({ ...noUpdate, latestVersion: "1.1.0", install: "failed" }));
  await act(() => homeState.set({ ...homeState.getSnapshot(), selected: UPDATE_KEY }));
  await act(() => store.set({ ...noUpdate, latestVersion: "1.1.0", install: "downloading" }));
  expect(screen.getByRole("button").textContent).toBe("Downloading update 1.1.0");
  expect(nodes.has(UPDATE_KEY)).toBe(true);

  await act(() => homeState.set({ ...homeState.getSnapshot(), selected: "gear" }));
  expect(screen.getByRole("status").textContent).toBe("Downloading update 1.1.0");
  expect(nodes.has(UPDATE_KEY)).toBe(false);
});
