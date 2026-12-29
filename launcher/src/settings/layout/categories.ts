import { Droplets, Gauge, LayoutDashboard, MoonStar } from "lucide-preact";

import { tvSystem } from "../../shared/tvSystem";

// What the gear holds: four sections with what everybody comes for, and everything else under «متقدم» in the last one. The cards of Home are only turned on and off here; what belongs to
// a card is set inside that card (settings/CardSettings).
export const categories = [
  { id: "home", icon: LayoutDashboard },
  { id: "look", icon: Droplets },
  { id: "idle", icon: MoonStar },
  { id: "system", icon: Gauge },
] as const;
export type VisibleCategory = (typeof categories)[number]["id"];

/** Its name, what is in it, and what it is for. */
const SECTION_TEXTS = {
  home: { title: "gear.home", inside: "gear.home.in", hint: "gear.home.hint" },
  look: { title: "gear.look", inside: "gear.look.in", hint: "gear.look.hint" },
  idle: { title: "gear.idle", inside: "gear.idle.in", hint: "gear.idle.hint" },
  system: { title: "gear.system", inside: "gear.system.in", hint: "gear.system.hint" },
} as const;

/** Where SDU cannot turn the TV off (LG), the section about leaving it holds the idle card alone. */
const IDLE_ALONE = { ...SECTION_TEXTS.idle, title: "gear.idleAlone", inside: "gear.idleAlone.in" } as const;
export const sectionTexts = (id: VisibleCategory) =>
  id === "idle" && tvSystem().ordinaryApp ? IDLE_ALONE : SECTION_TEXTS[id];

// Retired panes keep their ids so their (unmounted) components still type-check.
export type Category = VisibleCategory | "language" | "status" | "weather";
export interface SettingsDrawerState {
  category: Category;
  expanded: boolean;
}
