import { flushSync } from "preact/compat";
import { useLayoutEffect, useMemo, useRef } from "preact/hooks";

import { useStore } from "../../shared/hooks/useStore";
import { useTranslation } from "../../shared/i18n/useTranslation";
import type { Direction } from "../../shared/navigation/createNavigation";
import { categories } from "../layout/categories";
import type { SettingsInventorySnapshot } from "../types";

import { useSettingsEnvironment } from "./useSettingsEnvironment";

export interface SettingsNavigationLayout extends SettingsInventorySnapshot {
  animated: boolean;
  continueEnabled: boolean;
  dateEnabled: boolean;
  hdmiExceptionsEnabled: boolean;
  locationLabel?: string;
  matchesEnabled?: boolean;
  timeEnabled: boolean;
  weatherEnabled: boolean;
}
const SPACE_KEY = 32;

export const useSettingsNavigation = (
  active: boolean,
  {
    apps,
    inputs,
    continueSources,
    continueMessage,
    continueEnabled,
    animated,
    locationLabel,
    weatherEnabled,
    timeEnabled,
    dateEnabled,
    hdmiExceptionsEnabled,
    matchesEnabled,
  }: SettingsNavigationLayout,
) => {
  const { language } = useTranslation();
  const { navigation, bridge, services, settings, root, drawer, categoryMenu, categoryContent, categoryScroll, panes } =
    useSettingsEnvironment();
  const directions = useMemo<Partial<Record<number, Direction>>>(() => {
    const { KEY } = services.config;
    return { [KEY.LEFT]: "left", [KEY.RIGHT]: "right", [KEY.UP]: "up", [KEY.DOWN]: "down" };
  }, [services.config]);
  const category = useStore(drawer);
  const scopeRevision = useStore(bridge.inputScope);
  const previousDrawer = useRef<typeof category>();
  useLayoutEffect(() => {
    if (active && !previousDrawer.current && category.expanded) {
      drawer.set({ ...category, expanded: false });
    }
    navigation.invalidate();
    const drawerScope = category.expanded ? categoryContent.current : categoryMenu.current;
    navigation.setScope?.(drawerScope);
    if (previousDrawer.current !== category) {
      if (categoryScroll.current) {
        categoryScroll.current.scrollTop = 0;
      }
      const key = category.expanded
        ? navigation.firstKey(panes.get(category.category)) || ""
        : "section:" + category.category;
      navigation.reset(key);
    }
    previousDrawer.current = active ? category : undefined;
    if (active) {
      if (bridge.inputScope.getPath().length === 1) {
        navigation.focus();
      }
    } else {
      navigation.clear();
    }
  }, [
    active,
    apps,
    inputs,
    continueSources,
    continueMessage,
    continueEnabled,
    animated,
    locationLabel,
    weatherEnabled,
    timeEnabled,
    dateEnabled,
    hdmiExceptionsEnabled,
    matchesEnabled,
    language,
    navigation,
    settings,
    category,
    scopeRevision,
    bridge,
    root,
    drawer,
    categoryContent,
    categoryMenu,
    categoryScroll,
    panes,
  ]);
  useLayoutEffect(() => {
    if (!active) {
      return;
    }
    const resize = () => {
      navigation.invalidate();
      if (bridge.inputScope.getPath().length === 1) {
        flushSync(() => navigation.focus());
      }
    };
    window.addEventListener("resize", resize);
    const unregister = bridge.register({
      focus: () => {
        if (bridge.inputScope.getPath().length === 1) {
          flushSync(() => navigation.focus());
        }
      },
      blur: () => {
        const activeElement = document.activeElement;
        if (activeElement instanceof HTMLElement && root.current?.contains(activeElement)) {
          activeElement.blur();
        }
        navigation.clear();
      },
      keydown: (code, event) => {
        const K = services.config.KEY;
        // Remote input and native focus can arrive before the next render.
        const currentDrawer = drawer.getSnapshot();
        const current = navigation.current();
        // The sidebar sits on the right in right-to-left languages, so the keys that
        // open a section and return to the sidebar swap sides with it.
        const rtl = document.documentElement.dir === "rtl";
        const into = rtl ? K.LEFT : K.RIGHT;
        const out = rtl ? K.RIGHT : K.LEFT;
        if (!currentDrawer.expanded) {
          event.preventDefault();
          if (code === K.BACK || code === K.ESC) {
            bridge.close();
          } else if (code === K.UP || code === K.DOWN) {
            flushSync(() => {
              navigation.move(code === K.UP ? "up" : "down");
              const next = categories.find((item) => navigation.getSnapshot() === "section:" + item.id);
              if (next && next.id !== currentDrawer.category) {
                drawer.set({ category: next.id, expanded: false });
              }
            });
          } else if (current?.id === "escape") {
            if (code === K.ENTER || code === SPACE_KEY) {
              current.click();
            }
          } else if (code === into || code === K.ENTER || code === SPACE_KEY) {
            const focusedCategory = categories.find((item) => current?.dataset.key === "section:" + item.id);
            flushSync(() => drawer.set({ category: focusedCategory?.id ?? currentDrawer.category, expanded: true }));
          }
          return;
        }
        if (code === K.BACK || code === K.ESC) {
          event.preventDefault();
          flushSync(() => drawer.set({ ...currentDrawer, expanded: false }));
          return;
        }
        const role = current?.getAttribute("role");
        const acceptsSpace = role === "button" || role === "switch";
        if (code === K.ENTER || (code === SPACE_KEY && acceptsSpace)) {
          event.preventDefault();
          current?.click();
          return;
        }
        const direction = directions[code];
        if (direction) {
          event.preventDefault();
          flushSync(() => {
            navigation.move(direction);
            if (direction === "up" || direction === "down") {
              // Onto a bar of choices: at the one that is chosen, wherever he came from.
              const next = navigation.current();
              const bar = next?.closest("[data-columns]");
              const chosen = bar?.querySelector<HTMLElement>('[data-key][aria-pressed="true"]');
              if (chosen && chosen !== next && bar !== current?.closest("[data-columns]")) {
                navigation.select(chosen.dataset.key);
                navigation.focus();
              }
            }
            // Nothing further that way: back to the rail.
            if (code === out && navigation.current() === current) {
              drawer.set({ ...currentDrawer, expanded: false });
            }
          });
        }
      },
    });
    return () => {
      unregister();
      window.removeEventListener("resize", resize);
      navigation.clear();
    };
  }, [active, bridge, navigation, root, services, drawer, categoryContent, directions, panes]);
};
