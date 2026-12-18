import { X } from "lucide-preact";
import type { ComponentChildren } from "preact";
import { useRef } from "preact/hooks";

import { useStore } from "../../../shared/hooks/useStore";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { Icon } from "../../../shared/icons/Icon/Icon";
import { SettingsControl } from "../../components/SettingsControl/SettingsControl";
import { SettingsHeading } from "../../components/SettingsHeading/SettingsHeading";
import { SettingsPanel } from "../../components/SettingsPanel/SettingsPanel";
import { useSettingsEnvironment } from "../../hooks/useSettingsEnvironment";
import type { VisibleCategory } from "../categories";
import { categories, categoryText } from "../categories";
import { SettingsCategory } from "../SettingsCategory/SettingsCategory";
import { SettingsFocusIndicator } from "../SettingsFocusIndicator/SettingsFocusIndicator";
import { SettingsHelp } from "../SettingsHelp/SettingsHelp";

import styles from "./SettingsDrawer.module.css";
import { useWidenFromSidebar } from "./useDropFromGear";

// Categories and remote behaviour are shared by both appearance themes.
export const SettingsDrawer = ({ panes }: { panes: Record<VisibleCategory, ComponentChildren> }) => {
  const {
    drawer,
    categoryMenu,
    categoryContent,
    categoryScroll,
    bridge,
    panes: paneRefs,
    root,
  } = useSettingsEnvironment();
  const state = useStore(drawer);
  const { t } = useTranslation();
  const active = categories.find((category) => category.id === state.category);
  const expanded = state.expanded ? "true" : "false";
  const visited = useRef(new Set<VisibleCategory>());
  useWidenFromSidebar(root, state.expanded);
  if (state.expanded && active) {
    visited.current.add(active.id);
  }
  return (
    <SettingsPanel
      class={styles.frame}
      data-settings-drawer="frame"
      data-expanded={expanded}
      expandFrom={document.getElementById("gear")}
      expansionKey={expanded}
    >
      <aside class={styles.sidebar} data-settings-drawer="sidebar" data-expanded={expanded}>
        <div class={styles.head}>
          <div class={styles.kicker} data-product-name>
            {t("sadu.brand")}
          </div>
          <h2 class={styles.sidebarTitle}>{t("common.settings")}</h2>
        </div>
        <div class={styles.menu} data-settings-drawer="menu" ref={categoryMenu}>
          <SettingsFocusIndicator container={categoryMenu} sidebar />
          {categories.map((category) => {
            const current = state.category === category.id;
            return (
              <SettingsCategory
                key={category.id}
                focusKey={"section:" + category.id}
                accessibleLabel={t(categoryText(category).title)}
                expanded={current && state.expanded}
                current={current}
                icon={category.icon}
                label={t(categoryText(category).title)}
                hint={t(categoryText(category).hint)}
                onSelect={() => drawer.set({ category: category.id, expanded: true })}
              />
            );
          })}
        </div>
        <SettingsHelp />
      </aside>
      <div class={styles.main} data-settings-drawer="main" ref={categoryContent} hidden={!state.expanded}>
        <SettingsHeading
          class={styles.contentHead}
          title={active ? t(categoryText(active).title) : ""}
          data-settings-title
        >
          <SettingsControl
            class={styles.close}
            focusKey="settings-close"
            role="button"
            aria-label={t("settings.drawer.close")}
            onClick={bridge.close}
          >
            <Icon icon={X} />
          </SettingsControl>
        </SettingsHeading>
        <div class={styles.scroll} data-settings-drawer="scroll" ref={categoryScroll}>
          <SettingsFocusIndicator container={categoryScroll} />
          {categories.map((category) => (
            <section
              key={category.id}
              class={styles.pane}
              data-section-pane={category.id}
              ref={(node) => {
                if (node) {
                  paneRefs.set(category.id, node);
                } else {
                  paneRefs.delete(category.id);
                }
              }}
              hidden={category.id !== state.category}
            >
              {visited.current.has(category.id) ? panes[category.id] : null}
            </section>
          ))}
        </div>
      </div>
    </SettingsPanel>
  );
};
