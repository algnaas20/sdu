import { createRef, render } from "preact";
import { flushSync } from "preact/compat";

import type { SettingsStore } from "../contracts/preferences";
import type { LauncherUpdateNotice } from "../contracts/updates";
import type { LauncherRuntime } from "../platform/tizen/launcherRuntime";
import type { Translations } from "../shared/i18n/createTranslations";
import { TranslationContext } from "../shared/i18n/useTranslation";
import { InputScopeContext } from "../shared/input/context";
import { createNavigation } from "../shared/navigation/createNavigation";
import { onSettingsAt } from "../shared/settingsAt";
import { createStore } from "../shared/state/createStore";

import { CardSettings } from "./CardSettings/CardSettings";
import { createCardEnvironment } from "./CardSettings/createCardEnvironment";
import { followRow } from "./hooks/followRow";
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
    category: "home",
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
  const navigation = createNavigation((element) =>
    followRow(element, categoryScroll.current?.contains(element) ? categoryScroll.current : categoryMenu.current),
  );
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
  const card = createCardEnvironment(environment);
  // Straight to one section, or to one row of it.
  const stopListening = onSettingsAt(({ category, key }) => {
    bridge.open();
    bridge.focus();
    flushSync(() => drawer.set({ category, expanded: true }));
    // A section that is drawn for the first time now has its rows only from here on.
    navigation.invalidate();
    const row = key ?? navigation.firstKey(environment.panes.get(category));
    if (row) {
      navigation.select(row);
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
            <CardSettings environment={card.environment} listen={card.listen} />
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
    return { bridge: { ...bridge, cardScope: card.scope }, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
};
