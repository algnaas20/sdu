import type { AppCloseResult } from "../../contracts/apps";
import { pauseSamsungHomeCleanup } from "../../platform/tizen/saduSystem";
import { getHomeLayout } from "../../shared/homeLayout";
import type { MessageKey } from "../../shared/i18n/catalogues";
import { createInputScope } from "../../shared/input/createInputScope";
import { focusControl } from "../../shared/navigation/focusControl";
import { createStore } from "../../shared/state/createStore";
import { tvSystem } from "../../shared/tvSystem";
import { cameraOfKey } from "../components/CamerasCard/cameraKeys";
import { TEAM_KEYS } from "../components/SaduDashboard/teamKeys";
import { ADD_APPS_KEY } from "../homeControls";
import {
  dockInputs,
  inputKey,
  inputOnHome,
  LIBRARY_COLUMNS,
  libraryApps,
  pinnedApps,
  SADU_HOME_LIMIT,
  sourcePin,
} from "../saduApps";
import type { HomeEnvironment, HomeMenuChoice, HomeState, Page } from "../types";

import { cameraStep, type Stop } from "./cameraStep";
import { revealHorizontalItem } from "./horizontalScroll";

const HEADER_KEYS = ["gear", "samsung-home-shortcut"] as const;
// The update label sits between the gear and the Samsung button and joins the row only while it can be pressed.
const UPDATE_KEY = "sdu-update";
const PRAYER_LEFT_SOURCES = new Set<string>([...TEAM_KEYS, "samsung-home-shortcut"]);
// Reserve 16px for the focus outline beyond the 112px top and 80px bottom fades.
const TOP_SCROLL_CLEARANCE = 128;
const BOTTOM_SCROLL_CLEARANCE = 96;
const APPS_END_CLEARANCE = 16;
const HOME_MENU_CHOICES = [
  { action: "move", label: "home.move" },
  { action: "remove", label: "home.removeFromHome" },
] as const;
const APP_MENU_CHOICES = {
  add: { action: "add", label: "home.addToHome" },
  remove: { action: "remove", label: "home.removeFromHome" },
} as const;

const CLOSE_MESSAGES: Record<AppCloseResult, MessageKey> = {
  active: "home.closeActive",
  closed: "home.closeDone",
  failed: "home.closeFailed",
  notRunning: "home.closeNotRunning",
  retained: "home.closeRetained",
  unavailable: "home.closeUnavailable",
};

type Rows = readonly (readonly string[])[];

const getSelectedKey = (rows: Rows, selected: string, started: boolean) => {
  const first = rows[1]?.[0];
  if (!started && first) {
    return first;
  }
  if (rows.some((row) => row.includes(selected))) {
    return selected;
  }
  return first || "gear";
};

const getScrollOffset = ({
  selected,
  rows,
  previous,
  top,
  bottom,
  origin,
  limit,
}: {
  selected: string;
  rows: Rows;
  previous: number;
  top: number;
  bottom: number;
  origin: number;
  limit: number;
}) => {
  if (rows[0].includes(selected) || rows[1]?.includes(selected)) {
    return 0;
  }
  if (bottom - previous > limit) {
    return bottom - limit;
  }
  if (top - previous < origin + TOP_SCROLL_CLEARANCE) {
    return Math.max(0, top - origin - TOP_SCROLL_CLEARANCE);
  }
  return previous;
};

const moveItem = (items: readonly string[], from: number, to: number, item: string) => {
  const remaining = items.filter((_, index) => index !== from);
  return [...remaining.slice(0, to), item, ...remaining.slice(to)];
};

const getVerticalColumn = ({
  rows,
  row,
  target,
  selected,
  page,
  nodes,
  getViewport,
}: {
  rows: Rows;
  row: number;
  target: number;
  selected: string;
  page: Page;
  nodes: ReadonlyMap<string, HTMLElement>;
  getViewport(key: string): HTMLElement | null;
}) => {
  if (target === 0) {
    return rows[0].indexOf(page === "home" ? "home-tab" : "apps-tab");
  }
  if (row === 0) {
    return 0;
  }
  const column = row === 0 ? 0 : rows[row].indexOf(selected);
  if (!getViewport(selected) && !getViewport(rows[target][0])) {
    return column;
  }
  const from = nodes.get(selected)?.getBoundingClientRect();
  if (!from) {
    return column;
  }
  const bounds = getViewport(rows[target][0])?.getBoundingClientRect();
  const nearest = rows[target].reduce(
    (nearest, key, column) => {
      const rect = nodes.get(key)?.getBoundingClientRect();
      if (!rect || (bounds && (rect.right <= bounds.left || rect.left >= bounds.right))) {
        return nearest;
      }
      const distance = Math.abs(rect.left + rect.right - from.left - from.right);
      return distance < nearest.distance ? { column, distance } : nearest;
    },
    { column, distance: Infinity },
  );
  return nearest.column;
};

// Remote transactions publish state synchronously; Preact owns every rendered node.
// No app/service commands are reimplemented here.
export const createHomeController = (
  env: Omit<
    HomeEnvironment,
    "bridge" | "state" | "select" | "activate" | "showPage" | "choose" | "dismiss" | "menuChoices"
  >,
  transaction: (action: () => void) => void,
) => {
  const { runtime, settings, inventory, nodes } = env;
  const state = createStore<HomeState>({
    page: "home",
    appsEndOffset: 0,
    scroll: 0,
    continueOffset: 0,
    selected: "",
    active: true,
    appOffset: 0,
    moving: null,
    draft: null,
    menu: null,
  });
  let timer: number | undefined;
  let enterDown = false;
  let started = false;
  let navigated = false;
  let saduFocusSet = false;
  // The right column of the Sadu home, top to bottom, without the cards the owner hid.
  const rightCards = () => {
    const preferences = settings.getSnapshot();
    return [
      ...(preferences.showWeather ? ["sadu-weather"] : []),
      ...(preferences.saduShowMatches ? TEAM_KEYS.slice(0, preferences.saduTeams.length) : []),
    ];
  };
  const stops = (keys: readonly string[]) =>
    keys.reduce<Stop[]>((found, key) => {
      const rect = nodes.get(key)?.getBoundingClientRect();
      return rect ? [...found, { key, left: rect.left, right: rect.right }] : found;
    }, []);
  const cameraKeys = () => [...nodes.keys()].filter((key) => cameraOfKey(key) !== undefined);
  const stepOverCameras = (code: number, selected: string) => {
    const keys = cameraKeys();
    const K = runtime.config.KEY;
    const arrow = ([
      [K.LEFT, "left"],
      [K.RIGHT, "right"],
      [K.UP, "up"],
      [K.DOWN, "down"],
    ] as const).find(([known]) => known === code)?.[1];
    if (!keys.length || !arrow) {
      return undefined;
    }
    const preferences = settings.getSnapshot();
    return cameraStep({
      arrow,
      selected,
      cameras: stops(keys),
      place: preferences.saduCameraPlace,
      prayer: preferences.saduShowPrayer ? "sadu-prayer" : undefined,
      weather: preferences.showWeather ? "sadu-weather" : undefined,
      matches: rightCards().filter((key) => key !== "sadu-weather"),
      dock: stops(dockKeys()),
    });
  };
  let prayerReturn = "sadu-weather";
  const cancelPress = () => {
    if (timer !== undefined) {
      window.clearTimeout(timer);
    }
    timer = undefined;
    enterDown = false;
  };
  const update = (patch: Partial<HomeState>) =>
    transaction(() => {
      const before = state.getSnapshot();
      if (Object.keys(patch).some((key) => before[key as keyof HomeState] !== patch[key as keyof HomeState])) {
        state.set({ ...before, ...patch });
      }
    });
  const homeIds = () => {
    const { apps, ready } = inventory.getSnapshot();
    return state.getSnapshot().draft ?? pinnedApps(apps, ready, settings.getSnapshot(), runtime.config.FIREPLACE_ID);
  };
  const ids = () =>
    state.getSnapshot().page === "home"
      ? homeIds()
      : libraryApps(inventory.getSnapshot().apps, homeIds()).map((app) => app.id);
  const dockKeys = () => [
    ...homeIds().map((id) => "app:" + id),
    ...dockInputs(
      inventory.getSnapshot().inputs,
      settings.getSnapshot().saduSourcePins,
      SADU_HOME_LIMIT - homeIds().length,
    ).map((source) => inputKey(source, true)),
  ];
  const scrollApps = () => state.getSnapshot().page === "home";
  const getScroller = (key: string) => {
    if (key.startsWith("continue:")) {
      return {
        track: env.continueItems.current,
        viewport: env.continueViewport.current,
        offset: "continueOffset",
      } as const;
    }
    if (dockKeys().includes(key)) {
      return { track: env.appItems.current, viewport: env.appViewport.current, offset: "appOffset" } as const;
    }
    return null;
  };
  const rows = () => {
    const preferences = settings.getSnapshot();
    const { page } = state.getSnapshot();
    const columns = LIBRARY_COLUMNS;
    const appKeys = ids().map((id) => "app:" + id);
    const all = page === "apps" ? [ADD_APPS_KEY, ...appKeys] : appKeys;
    const rowLength = scrollApps() ? Math.max(1, all.length) : columns;
    const appRows = Array.from({ length: Math.ceil(all.length / rowLength) }, (_, index) =>
      all.slice(index * rowLength, (index + 1) * rowLength),
    );
    const allRows: (readonly string[])[] = [nodes.has(UPDATE_KEY) ? [...HEADER_KEYS, UPDATE_KEY] : HEADER_KEYS];
    if (page === "apps") {
      const dock = dockKeys();
      if (dock.length) {
        allRows.push(dock);
      }
      const inputKeys = inventory.getSnapshot().inputs.map((source) => inputKey(source));
      if (inputKeys.length) {
        allRows.push(inputKeys);
      }
      allRows.push(...appRows);
      if (appKeys.length) {
        allRows.push(["back-to-top"]);
      }
      return { allRows, scroll: "offset" as const };
    }
    // The owner can hide the prayer and the matches cards; hidden cards are not in any row.
    // Weather first in both languages: it stands above the matches, so the way up from them ends on it. Sideways the
    // places themselves decide.
    const saduRows = [
      // Where the cameras lead to and are reached from is cameraStep's.
      [
        ...(preferences.showWeather ? ["sadu-weather"] : []),
        ...cameraKeys(),
        ...(preferences.saduShowPrayer ? ["sadu-prayer"] : []),
      ],
      ...(preferences.saduShowMatches ? TEAM_KEYS.slice(0, preferences.saduTeams.length).map((key) => [key]) : []),
    ].filter((row) => row.length > 0);
    allRows.push(...saduRows);
    const { items } = inventory.getSnapshot();
    const continueRows =
      preferences.continueWatching && items.length ? [items.map((item) => "continue:" + item.key)] : [];

    const layout = getHomeLayout("standard");
    const dock = dockKeys();
    const sectionRows = { apps: dock.length ? [dock] : [], continueWatching: continueRows, inputs: [] };
    for (const section of [...layout.main, ...layout.belowFold]) {
      allRows.push(...sectionRows[section]);
    }
    return { allRows, scroll: layout.scroll };
  };
  const focus = (withinRow = false) => {
    if (document.hidden || runtime.settingsUi?.isOpen()) {
      update({ active: false });
      return;
    }
    const pending = state.getSnapshot();
    if (pending.moving && !ids().includes(pending.moving)) {
      update({ moving: null, draft: null });
      runtime.hideToast();
      cancelPress();
    }
    if (pending.menu && !ids().includes(pending.menu.id)) {
      update({ menu: null });
      cancelPress();
    }
    const { allRows: list, scroll: scrollMode } = rows();
    const old = state.getSnapshot().selected;
    // Allow a higher-priority rail to load after the initial Home render, until the user takes focus.
    const initialDock =
      pending.page === "home" && !navigated && !saduFocusSet && inventory.getSnapshot().ready
        ? dockKeys()[0]
        : undefined;
    if (initialDock) {
      saduFocusSet = true;
    }
    const selected =
      initialDock ?? getSelectedKey(list, old, saduFocusSet || (started && (scrollMode !== "native" || navigated)));
    if (list[1]?.length) {
      started = true;
    }
    if (old !== selected) {
      cancelPress();
    }
    update({ selected, active: true });
    const node = nodes.get(selected);
    const main = env.rows.current;
    if (!node || !main || runtime.settingsUi?.isOpen()) {
      return;
    }
    if (inputScope.getPath().length === 1) {
      focusControl(node);
    }
    const scroller = getScroller(selected);
    if (scroller?.track && scroller.viewport) {
      const offset = revealHorizontalItem(
        scroller.track,
        node,
        state.getSnapshot()[scroller.offset],
        document.documentElement.dir === "rtl",
      );
      update({ [scroller.offset]: offset });
    }
    if (scrollMode === "native") {
      const viewport = env.viewport.current;
      if (viewport && !withinRow) {
        const anchor = node.closest("[data-home-scroll-anchor]");
        // Align the whole rail so focus scaling cannot move its resting position.
        const offset = anchor
          ? viewport.scrollTop + anchor.getBoundingClientRect().bottom - viewport.getBoundingClientRect().bottom
          : 0;
        viewport.scrollTop = Math.max(0, Math.round(offset));
      }
      update({ appsEndOffset: 0, scroll: 0 });
      return;
    }
    // Home's header and first row always use the top position. Avoid style/layout reads for each horizontal move.
    if (pending.page === "home" && (selected.startsWith("sadu-") || list[0].includes(selected))) {
      update({ appsEndOffset: 0, scroll: 0 });
      return;
    }
    const mainTop = main.getBoundingClientRect().top;
    const apps = libraryApps(inventory.getSnapshot().apps, homeIds());
    const lastCardKey = apps.length ? "app:" + apps[apps.length - 1].id : ADD_APPS_KEY;
    const lastAppRow = pending.page === "apps" ? list.find((row) => row.includes(lastCardKey)) : undefined;
    const lastApp = lastAppRow && nodes.get(lastAppRow[0]);
    const grid = lastApp?.parentElement;
    // The grid edge stays fixed while the last app's focus scale animates.
    const lastRowTop = lastApp && grid ? grid.getBoundingClientRect().bottom - lastApp.offsetHeight - mainTop : 0;
    const viewportBounds = env.viewport.current?.getBoundingClientRect();
    if (pending.page === "apps" && !list[0].includes(selected)) {
      const rect = node.getBoundingClientRect();
      const centerLine = (document.documentElement.clientHeight || 1080) / 2 - (viewportBounds?.top || 0);
      const back = nodes.get("back-to-top")?.getBoundingClientRect();
      const lastCenter = lastRowTop + (lastApp?.offsetHeight || rect.height) / 2;
      const end = Math.max(
        0,
        Math.round(Math.max(lastCenter, back ? back.top - mainTop + back.height / 2 : 0) - centerLine),
      );
      const centered = Math.max(0, Math.round(rect.top - mainTop + rect.height / 2 - centerLine));
      update({ appsEndOffset: end, scroll: Math.min(end, centered) });
      return;
    }
    const appsEndOffset = Math.max(0, Math.round(lastRowTop - APPS_END_CLEARANCE));
    if (selected === "back-to-top" || (pending.scroll === pending.appsEndOffset && lastAppRow?.includes(selected))) {
      update({ appsEndOffset, scroll: appsEndOffset });
      return;
    }
    const rect = node.getBoundingClientRect();
    const origin = viewportBounds?.top || 0;
    const scroll = getScrollOffset({
      selected,
      rows: list,
      previous: pending.scroll,
      top: rect.top - mainTop + origin,
      bottom: rect.bottom - mainTop + origin,
      origin,
      limit: (viewportBounds?.bottom || document.documentElement.clientHeight) - BOTTOM_SCROLL_CLEARANCE,
    });
    update({ appsEndOffset, scroll });
  };
  const select = (selected: string, withinRow = false) => {
    navigated = true;
    if (state.getSnapshot().selected !== selected) {
      cancelPress();
    }
    update({ selected });
    focus(withinRow);
  };
  const endMove = () => {
    const draft = state.getSnapshot().draft;
    if (draft) {
      settings.update({ home: [...homeIds()], saduDockCustomized: true });
    }
    update({ moving: null, draft: null });
    runtime.hideToast();
  };
  const dismiss = () => {
    update({ menu: null });
    focus();
  };
  const showPage = (page: Page, libraryEntry = false, fromDock?: string) => {
    navigated = true;
    cancelPress();
    endMove();
    const firstApp = libraryApps(inventory.getSnapshot().apps, homeIds())[0];
    const firstDock = dockKeys()[0];
    const firstSource = inventory.getSnapshot().inputs[0];
    const homeKey = fromDock ?? firstDock ?? "gear";
    let selected = homeKey;
    if (libraryEntry && firstSource) {
      selected = inputKey(firstSource);
    } else if (libraryEntry && firstApp) {
      selected = "app:" + firstApp.id;
    }
    update({ page, appsEndOffset: 0, scroll: 0, menu: null, selected });
    focus();
  };
  const activate = (key: string) => {
    if (key.startsWith("sadu-")) {
      window.dispatchEvent(new CustomEvent("sadu-card", { detail: key }));
    } else if (key === "gear") {
      endMove();
      runtime.settingsUi?.open();
    } else if (key === UPDATE_KEY) {
      window.dispatchEvent(new CustomEvent("sdu-update-install"));
    } else if (key === "samsung-home-shortcut") {
      void pauseSamsungHomeCleanup().then(() => {
        if (runtime.homewatch.openSamsungHome) {
          runtime.homewatch.openSamsungHome();
        } else {
          runtime.homewatch.useSamsungHome();
        }
      });
    } else if (key === "back-to-top") {
      select(ADD_APPS_KEY);
    } else if (key === ADD_APPS_KEY) {
      runtime.apps.openStore();
    } else if (key.startsWith("app:")) {
      const id = key.slice(4);
      const app = runtime.apps.byId(id);
      if (id === runtime.config.FIREPLACE_ID) {
        runtime.apps.playFireplace();
      } else if (app) {
        runtime.apps.launch(app);
      }
    } else if (key.startsWith("continue:")) {
      // Use the current service record; stale cards must not launch.
      const item = runtime.continueWatching.getSnapshot().items.find((item) => item.key === key.slice(9));
      if (item) {
        runtime.continueWatching.open(item);
      }
    } else {
      const source = inventory
        .getSnapshot()
        .inputs.find((source) => inputKey(source) === key || inputKey(source, true) === key);
      if (source) {
        runtime.inputs.show(source);
      }
    }
  };
  const menuChoices = (): readonly HomeMenuChoice[] => {
    const close: HomeMenuChoice = {
      action: "close",
      label: "home.closeBackground",
      disabled: !runtime.apps.canClose?.(state.getSnapshot().menu?.id || ""),
    };
    // Closing an app from outside is something only the Samsung build can do.
    const closing = tvSystem().samsungFeatures ? [close] : [];
    if (state.getSnapshot().page === "home") {
      return [...HOME_MENU_CHOICES, ...closing];
    }
    const selected = homeIds().includes(state.getSnapshot().menu?.id || "");
    return [
      selected ? APP_MENU_CHOICES.remove : { ...APP_MENU_CHOICES.add, disabled: dockKeys().length >= SADU_HOME_LIMIT },
      ...closing,
    ];
  };
  const choose = (index: number) => {
    const menu = state.getSnapshot().menu;
    const choice = menuChoices()[index];
    if (!menu || !choice || choice.disabled) {
      return;
    }
    update({ menu: null });
    if (choice.action === "close") {
      const app = runtime.apps.byId(menu.id);
      focus();
      if (app && runtime.apps.close) {
        void runtime.apps.close(app).then((result) => {
          if (state.getSnapshot().active && !document.hidden) {
            runtime.toast(runtime.translate(CLOSE_MESSAGES[result], { name: app.name }));
          }
        });
      }
      return;
    }
    if (choice.action === "move") {
      update({ moving: menu.id, draft: [...homeIds()] });
      env.showMoveInstructions();
      focus();
      return;
    }
    const before = ids();
    const at = before.indexOf(menu.id);
    const home = [...homeIds()];
    settings.update({
      saduDockCustomized: true,
      home: choice.action === "add" ? [...home, menu.id] : home.filter((id) => id !== menu.id),
    });
    if (state.getSnapshot().page === "home") {
      const after = ids();
      const nextApp = after[Math.min(Math.max(at, 0), after.length - 1)];
      const firstInput = inventory.getSnapshot().inputs[0];
      const fallback = firstInput ? inputKey(firstInput, true) : "gear";
      update({ selected: nextApp ? "app:" + nextApp : fallback });
    }
    focus();
  };
  const K = runtime.config.KEY;
  const keydown = (code: number, event: Pick<KeyboardEvent, "preventDefault">) =>
    transaction(() => {
      const current = state.getSnapshot();
      // Rows run right to left in RTL languages, so Left moves to the next item there.
      const rtl = window.document?.documentElement.dir === "rtl";
      const delta = code === K.UP || (code === K.LEFT && !rtl) || (code === K.RIGHT && rtl) ? -1 : 1;
      if (![K.LEFT, K.RIGHT, K.UP, K.DOWN, K.BACK, K.ESC, K.ENTER].includes(code)) {
        return;
      }
      event.preventDefault();
      navigated = true;
      if (current.moving) {
        if (code === K.ENTER || code === K.BACK || code === K.ESC) {
          if (code !== K.ENTER || !enterDown) {
            enterDown = code === K.ENTER;
            endMove();
          }
          return;
        }
        if (scrollApps() && (code === K.UP || code === K.DOWN)) {
          return;
        }
        const home = [...homeIds()];
        const from = home.indexOf(current.moving);
        const step = code === K.UP || code === K.DOWN ? settings.getSnapshot().homeCardColumns : 1;
        const to = Math.max(0, Math.min(home.length - 1, from + delta * step));
        update({ draft: moveItem(home, from, to, current.moving) });
        focus();
        return;
      }
      if (code === K.ENTER) {
        if (enterDown) {
          return;
        }
        enterDown = true;
        const selected = current.selected;
        timer = window.setTimeout(() => {
          timer = undefined;
          if (!enterDown) {
            return;
          }
          const source = inventory
            .getSnapshot()
            .inputs.find((entry) => inputKey(entry) === selected || inputKey(entry, true) === selected);
          if (source) {
            const pins = settings.getSnapshot().saduSourcePins;
            if (!dockKeys().includes(inputKey(source, true)) && dockKeys().length >= SADU_HOME_LIMIT) {
              runtime.toast(runtime.translate("sadu.homeFull"));
              return;
            }
            settings.update({ saduSourcePins: { ...pins, [sourcePin(source)]: !inputOnHome(source, pins) } });
            focus();
            return;
          }
          if (selected.startsWith("app:")) {
            update({ menu: { id: selected.slice(4) } });
          }
        }, runtime.config.LONG_PRESS_MS);
        return;
      }
      if (code === K.BACK || code === K.ESC) {
        if (current.page !== "home") {
          showPage("home");
        }
        return;
      }
      const { allRows: all } = rows();
      const row = all.findIndex((items) => items.includes(current.selected));
      if (row < 0) {
        focus();
        return;
      }
      const camera = current.page === "home" ? stepOverCameras(code, current.selected) : undefined;
      if (camera) {
        select(camera, code === K.LEFT || code === K.RIGHT);
        return;
      }
      if (code === K.LEFT && PRAYER_LEFT_SOURCES.has(current.selected) && settings.getSnapshot().saduShowPrayer) {
        prayerReturn = current.selected;
        if (current.page === "apps") {
          showPage("home", false, "sadu-prayer");
        } else {
          select("sadu-prayer", true);
        }
        return;
      }
      if (current.page === "home" && current.selected === "sadu-prayer" && code === K.RIGHT) {
        const right = rightCards();
        const back = right.includes(prayerReturn) || prayerReturn === "samsung-home-shortcut" ? prayerReturn : right[0];
        if (back) {
          select(back, true);
        }
        return;
      }
      const horizontal = code === K.LEFT || code === K.RIGHT;
      if (horizontal) {
        const from = nodes.get(current.selected)?.getBoundingClientRect();
        if (!from) {
          return;
        }
        const center = from.left + from.width / 2;
        const direction = code === K.RIGHT ? 1 : -1;
        let distance = Infinity;
        let next = "";
        for (const key of all[row]) {
          if (key === current.selected) {
            continue;
          }
          const rect = nodes.get(key)?.getBoundingClientRect();
          if (!rect) {
            continue;
          }
          const step = direction * (rect.left + rect.width / 2 - center);
          if (step > 2 && step < distance) {
            next = key;
            distance = step;
          }
        }
        if (next) {
          select(next, true);
        }
        return;
      }
      // With nothing in the dock the last row leads on to the apps by itself.
      const lowest = dockKeys().length ? dockKeys().includes(current.selected) : row === all.length - 1;
      if (current.page === "home" && lowest && code === K.DOWN) {
        showPage("apps", true);
        return;
      }
      if (current.page === "apps" && code === K.UP && dockKeys().includes(current.selected)) {
        const right = rightCards();
        showPage(
          "home",
          false,
          right[right.length - 1] ?? (settings.getSnapshot().saduShowPrayer ? "sadu-prayer" : "gear"),
        );
        return;
      }
      const target = row + delta;
      if (target < 0 || target >= all.length) {
        return;
      }
      const column = getVerticalColumn({
        rows: all,
        row,
        target,
        selected: current.selected,
        page: current.page,
        nodes,
        getViewport: (key) => getScroller(key)?.viewport || null,
      });
      const next = all[target][Math.max(0, Math.min(all[target].length - 1, column))];
      if (current.page === "apps" && code === K.UP && dockKeys().includes(next)) {
        showPage("home", false, next);
      } else {
        select(next);
      }
    });
  const keyup = (code: number) => {
    if (code !== K.ENTER) {
      return;
    }
    enterDown = false;
    if (timer === undefined) {
      return;
    }
    window.clearTimeout(timer);
    timer = undefined;
    if (!state.getSnapshot().menu && !state.getSnapshot().moving) {
      activate(state.getSnapshot().selected);
    }
  };
  const inputScope = createInputScope({
    onCancel: cancelPress,
    handle({ code, nativeEvent, phase }) {
      if (phase === "down") {
        keydown(code, nativeEvent);
      } else {
        keyup(code);
      }
      return "native";
    },
  });
  const bridge = {
    inputScope,
    cancelInput: cancelPress,
    render: focus,
    buildRows: focus,
    refreshApps: focus,
    focus,
    blur() {
      cancelPress();
      update({ active: false, menu: null });
    },
    keydown,
    keyup,
  };
  return { ...env, state, bridge, select, activate, showPage, choose, dismiss, menuChoices };
};
