import type { NavigationHandlers, SettingsBridge } from "../../contracts/launcher";
import { createInputScope } from "../../shared/input/createInputScope";
import type { MutableStore } from "../../shared/state/createStore";
import type { SettingsServices, ViewState } from "../types";

// Compatibility with the existing app key router. Rendering is subscribed to the
// stores; this bridge never builds markup or requests a root render.
export const createSettingsBridge = (
  view: MutableStore<ViewState>,
  services: SettingsServices,
  transaction: (action: () => void) => void,
  now: () => number = Date.now,
  /** Runs inside the opening press, before the first frame (e.g. collapse a drawer left expanded). */
  beforeOpen: () => void = () => undefined,
): SettingsBridge => {
  let handlers: NavigationHandlers | undefined;
  // Opening is split so the panel's first frame only shows it: Home's blur and the settings controls
  // (focus, remote, dimming) follow one frame apart. Any key or focus request finishes the steps first.
  let pending: Array<() => void> = [];
  let frame = 0;
  let timer = 0;
  // Only a scheduled step owns a frame or a timer; with none, nothing is touched (also outside a browser).
  const stopTimers = () => {
    if (frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
    if (timer) {
      clearTimeout(timer);
      timer = 0;
    }
  };
  const cancelSteps = () => {
    pending = [];
    stopTimers();
  };
  const runNext = () => {
    stopTimers();
    const step = pending.shift();
    if (step) {
      transaction(step);
    }
    if (pending.length) {
      schedule();
    }
  };
  function schedule() {
    // After the next frame is drawn; the timer covers a hidden page, where frames stop.
    if (typeof requestAnimationFrame === "function") {
      frame = requestAnimationFrame(() => {
        frame = 0;
        clearTimeout(timer);
        timer = setTimeout(runNext, 0);
      });
    }
    timer = setTimeout(runNext, 100);
  }
  const finishSteps = () => {
    while (pending.length) {
      runNext();
    }
  };
  const inputScope = createInputScope({
    modal: true,
    subscribe: view.subscribe,
    isActive: () => view.getSnapshot().open,
    handle(event) {
      finishSteps();
      if (event.phase === "down") {
        handlers?.keydown(event.code, event.nativeEvent);
      }
      return "native";
    },
  });
  return {
    inputScope,
    open() {
      if (view.getSnapshot().open) {
        finishSteps();
        transaction(() => view.set({ ...view.getSnapshot(), colourPicker: null }));
        return;
      }
      cancelSteps();
      transaction(() => {
        beforeOpen();
        view.set({ active: false, open: true, mounted: true, colourPicker: null, openedAt: now() });
      });
      pending = [() => services.clearHomeFocus(), () => view.set({ ...view.getSnapshot(), active: true })];
      schedule();
    },
    close() {
      inputScope.cancel();
      // A close before the steps ran still owes Home its blur, as the old single-step open did.
      const blurHome = pending.length === 2;
      cancelSteps();
      transaction(() => {
        if (blurHome) {
          services.clearHomeFocus();
        }
        handlers?.blur();
        view.set({ ...view.getSnapshot(), active: false, open: false, colourPicker: null });
        services.finishEditing();
      });
    },
    isOpen: () => view.getSnapshot().open,
    focus: () => {
      finishSteps();
      handlers?.focus();
    },
    keydown: (code, event) => {
      finishSteps();
      handlers?.keydown(code, event);
    },
    register(next) {
      handlers = next;
      return () => {
        if (handlers === next) {
          inputScope.cancel();
          handlers = undefined;
        }
      };
    },
  };
};
