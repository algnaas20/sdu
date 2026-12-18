import { AppWindow, Cable, Gauge, Info, LayoutDashboard, MoonStar } from "lucide-preact";

import { tvSystem } from "../../shared/tvSystem";
// Only the sections that drive the Sadu home. Older panes (themes, wallpapers, header clock, weather city,
// language) are not shown: the Sadu home ignores them, and their stored values stay untouched.
export const categories = [
  { id: "appearance", title: "sadu.homeSettings", hint: "sadu.homeSettingsHint", icon: LayoutDashboard },
  { id: "apps", title: "settings.apps.title", hint: "settings.apps.hint", icon: AppWindow },
  { id: "sources", title: "common.inputs", hint: "settings.sources.hint", icon: Cable },
  { id: "idle", title: "sadu.idleTitle", hint: "sadu.idleSectionHint", icon: MoonStar },
  { id: "system", title: "sadu.systemSettings", hint: "sadu.systemSettingsHint", icon: Gauge },
  { id: "about", title: "settings.about.title", hint: "settings.about.hint", icon: Info },
] as const;
export type VisibleCategory = (typeof categories)[number]["id"];
// Without the Samsung picture per app, the system page is only about speed and the system status.
export const categoryText = (category: (typeof categories)[number]) =>
  category.id === "system" && !tvSystem().samsungFeatures
    ? ({ title: "sadu.performanceSettings", hint: "sadu.performanceSettingsHint" } as const)
    : category;
// Retired panes keep their ids so their (unmounted) components still type-check.
export type Category = VisibleCategory | "language" | "status" | "wallpaper" | "weather";
export interface SettingsDrawerState {
  category: Category;
  expanded: boolean;
}
