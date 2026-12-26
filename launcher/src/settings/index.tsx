import { createRef, render } from "preact";
import { flushSync } from "preact/compat";

import type { SettingsStore } from "../contracts/preferences";
import type { LauncherUpdateNotice } from "../contracts/updates";
import type { LauncherRuntime } from "../platform/tizen/launcherRuntime";
import type { Translations } from "../shared/i18n/createTranslations";
import { TranslationContext } from "../shared/i18n/useTranslation";
import { InputScopeContext } from "../shared/input/context";
import { createNavigation } from "../shared/navigation/createNavigation";
import { focusControl } from "../shared/navigation/focusControl";
import { glideScroll } from "../shared/navigation/glideScroll";
import { restingPlace } from "../shared/navigation/restingPlace";
import { onSettingsAt } from "../shared/settingsAt";
import { createStore } from "../shared/state/createStore";

import { createSettingsBridge } from "./services/createSettingsBridge";
import { createSettingsInventory } from "./services/createSettingsInventory";
import { createSettingsServices } from "./services/createSettingsServices";
import { SettingsProvider } from "./SettingsProvider";
import { SettingsRoot } from "./SettingsRoot/SettingsRoot";
import { createSettingsActions } from "./state/createSettingsActions";
import type { SettingsEnvironment, ViewState } from "./types";

export const mountSettings = (
  runtime: LauncherRuntime,
  settings: SettingsStore,
  mount: HTMLElement,
  translations: Translations,
  updates: LauncherUpdateNotice,
) => {
  const view = createStore<ViewState>({
    active: false,
    open: false,
    mounted: false,
    openedAt: 0,
  });
  const inventory = createSettingsInventory(runtime);
  const services = createSettingsServices(runtime);
  const actions = createSettingsActions(settings, services, flushSync);
  const root = createRef<HTMLDivElement>();
  const drawer = createStore<import("./layout/categories").SettingsDrawerState>({
    category: "appearance",
    expanded: false,
  });
  // Settings always open on the category list: collapse a drawer that was closed while expanded.
  const bridge = createSettingsBridge(view, services, flushSync, Date.now, () => {
    const current = drawer.getSnapshot();
    if (current.expanded) {
      drawer.set({ ...current, expanded: false });
    }
  });
  const categoryMenu = createRef<HTMLDivElement>();
  const categoryContent = createRef<HTMLDivElement>();
  const categoryScroll = createRef<HTMLDivElement>();
  const navigation = createNavigation((element) => {
    // A command can restore browser focus without changing the selected key (IME Done).
    focusControl(element);
    let scroll = categoryScroll.current;
    if (!scroll?.contains(element)) {
      scroll = categoryMenu.current;
    }
    if (scroll?.contains(element)) {
      // In the layout, not on the screen: the panel may still grow out of the gear, or the pane slide.
      const item = restingPlace(element).place;
      const clip = restingPlace(scroll).place;
      const above = item.top - clip.top;
      const below = above + item.height - clip.height;
      const pane = scroll.querySelector("[data-section-pane]:not([hidden])");
      if (below > -30) {
        glideScroll(scroll, below + 30, pane);
      } else if (above < 10) {
        glideScroll(scroll, above - 10, pane);
      }
    } else if (root.current) {
      root.current.scrollTop = Math.max(0, element.offsetTop - 640);
    }
  });
  const environment: SettingsEnvironment = {
    settings,
    inventory,
    view,
    services,
    actions,
    updates,
    bridge,
    navigation,
    root,
    drawer,
    categoryMenu,
    categoryContent,
    categoryScroll,
    panes: new Map(),
  };
  // From a card of Home, straight to one row.
  const stopListening = onSettingsAt(({ category, key }) => {
    bridge.open();
    bridge.focus();
    flushSync(() => drawer.set({ category, expanded: true }));
    if (key) {
      navigation.select(key);
      navigation.focus();
    }
  });
  const home = () => {
    if (bridge.isOpen()) {
      bridge.close();
    }
  };
  window.addEventListener("sdu-home", home);
  const dispose = () => {
    window.removeEventListener("sdu-home", home);
    stopListening();
    render(null, mount);
    inventory.dispose();
  };
  try {
    render(
      <TranslationContext.Provider value={translations}>
        <InputScopeContext.Provider value={bridge.inputScope}>
          <SettingsProvider environment={environment}>
            <SettingsRoot />
          </SettingsProvider>
        </InputScopeContext.Provider>
      </TranslationContext.Provider>,
      mount,
    );
    // Build the (hidden) settings tree once Home has settled, so the first press of the gear only shows it:
    // building it on that press froze the first frame of the drop for ~150 ms on the TV.
    const prewarm = () => {
      const current = view.getSnapshot();
      if (!current.mounted) {
        view.set({ ...current, mounted: true });
      }
    };
    setTimeout(() => {
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(prewarm, { timeout: 4000 });
      } else {
        prewarm();
      }
    }, 5000);
    return { bridge, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
};
