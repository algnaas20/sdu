import { type ComponentChildren, Fragment } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";

import { useStore } from "../../../shared/hooks/useStore";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { warmGlass } from "../../../shared/turaif/turaifPainter";
import { SettingsPanel } from "../../components/SettingsPanel/SettingsPanel";
import { useSettingsEnvironment } from "../../hooks/useSettingsEnvironment";
import type { VisibleCategory } from "../categories";
import { categories, categoryText, GROUP_NAMES } from "../categories";
import { SettingsCategory } from "../SettingsCategory/SettingsCategory";
import { SettingsHelp } from "../SettingsHelp/SettingsHelp";

import styles from "./SettingsDrawer.module.css";
import { SettingsPane } from "./SettingsPane";

const PANEL_RADIUS = 44;
const WARM_AFTER_MS = 1500;
/** The section shows itself once the remote rests on its name: running past the others costs the TV nothing. */
const SHOW_AFTER_MS = 90;

export type SettingsPanes = Record<VisibleCategory, (active: boolean) => ComponentChildren>;

/** The rail with the sections, and beside it the one the remote stands on: seen at once, entered with OK. */
export const SettingsDrawer = ({ active, panes }: { active: boolean; panes: SettingsPanes }) => {
  const { drawer, categoryMenu, categoryContent, categoryScroll, panes: paneRefs, root } = useSettingsEnvironment();
  const state = useStore(drawer);
  const { t } = useTranslation();
  const [resting, setResting] = useState(state.category);
  const shown = state.expanded ? state.category : resting;
  const section = categories.find((category) => category.id === shown);
  const visited = useRef(new Set<VisibleCategory>());
  const before = useRef({ shown, up: false });
  if (before.current.shown !== shown) {
    const place = (id: string) => categories.findIndex((category) => category.id === id);
    before.current = { shown, up: place(shown) < place(before.current.shown) };
  }
  useEffect(() => {
    if (state.category === resting) {
      return;
    }
    const timer = window.setTimeout(() => setResting(state.category), state.expanded ? 0 : SHOW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [resting, state]);
  useEffect(() => {
    // While nobody is waiting: the light on the panel, computed once and kept.
    const timer = window.setTimeout(() => {
      const frame = root.current?.querySelector<HTMLElement>('[data-settings-drawer="frame"]');
      if (frame?.offsetHeight) {
        warmGlass({ width: frame.clientWidth, height: frame.clientHeight, radius: PANEL_RADIUS });
      }
    }, WARM_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [root]);
  if (section) {
    visited.current.add(section.id);
  }
  const [, prepare] = useState(0);
  useEffect(() => {
    // The other sections are built one by one while nothing else happens, so that the first look at each is at once.
    const next = categories.find((category) => !visited.current.has(category.id));
    if (!next || typeof window.requestIdleCallback !== "function") {
      return;
    }
    const idle = window.requestIdleCallback(() => {
      visited.current.add(next.id);
      prepare(visited.current.size);
    });
    return () => window.cancelIdleCallback(idle);
  });
  return (
    <SettingsPanel
      class={styles.frame}
      data-settings-drawer="frame"
      data-expanded={state.expanded ? "true" : "false"}
      expandFrom={document.getElementById("gear")}
    >
      <aside class={styles.sidebar} data-settings-drawer="sidebar">
        <div class={styles.menu} data-settings-drawer="menu" data-focus-ground aria-label={t("common.settings")} ref={categoryMenu}>
          <i class={styles.plate} data-focus-drop aria-hidden="true" />
          {categories.map((category, index) => (
            <Fragment key={category.id}>
              {categories[index - 1]?.group !== category.group && (
                <h3 class={styles.railGroup}>{t(GROUP_NAMES[category.group])}</h3>
              )}
              <SettingsCategory
                focusKey={"section:" + category.id}
                expanded={state.category === category.id && state.expanded}
                current={state.category === category.id}
                icon={category.icon}
                label={t(categoryText(category).title)}
                inside={t(categoryText(category).inside)}
                onSelect={() => drawer.set({ category: category.id, expanded: true })}
              />
            </Fragment>
          ))}
        </div>
      </aside>
      <div class={styles.main} data-settings-drawer="main" ref={categoryContent}>
        <header class={styles.head}>
          <h2 class={styles.title} data-settings-title>
            {section ? t(categoryText(section).title) : ""}
          </h2>
          <span class={styles.hint}>{section ? t(categoryText(section).hint) : ""}</span>
        </header>
        <div class={styles.scroll} data-settings-drawer="scroll" ref={categoryScroll}>
          {categories.map((category) => (
            <section
              key={category.id}
              class={styles.pane}
              data-section-pane={category.id}
              data-from={before.current.up ? "above" : "below"}
              ref={(node) => {
                if (node) {
                  paneRefs.set(category.id, node);
                } else {
                  paneRefs.delete(category.id);
                }
              }}
              hidden={category.id !== shown}
            >
              {visited.current.has(category.id) && (
                <SettingsPane active={active} draw={panes[category.id]} shown={category.id === shown} />
              )}
            </section>
          ))}
        </div>
        <SettingsHelp />
      </div>
    </SettingsPanel>
  );
};
