import {
  AppWindow,
  Cable,
  Cctv,
  Gauge,
  Info,
  LayoutDashboard,
  MoonStar,
  Sunset,
  TabletSmartphone,
  Trophy,
} from "lucide-preact";

import { tvSystem } from "../../shared/tvSystem";
// Only the sections that drive the Sadu home. Older panes (themes, wallpapers, header clock, weather city,
// language) are not shown: the Sadu home ignores them, and their stored values stay untouched.
// In the order he meets the things: the cards of Home from the top, what he opens, the TV itself. Each one says under
// its name what is in it.
export const categories = [
  { id: "appearance", group: "home", icon: LayoutDashboard },
  { id: "prayer", group: "home", icon: Sunset },
  { id: "matches", group: "home", icon: Trophy },
  { id: "cameras", group: "home", icon: Cctv },
  { id: "apps", group: "open", icon: AppWindow },
  { id: "sources", group: "open", icon: Cable },
  { id: "remote", group: "tv", icon: TabletSmartphone },
  { id: "idle", group: "tv", icon: MoonStar },
  { id: "system", group: "tv", icon: Gauge },
  { id: "about", group: "tv", icon: Info },
] as const;
export type VisibleCategory = (typeof categories)[number]["id"];
export const GROUP_NAMES = { home: "gear.home", open: "gear.open", tv: "gear.tv" } as const;

/** Its name, what is in it, and what it is for. */
const TEXTS = {
  appearance: { title: "gear.appearance", inside: "gear.appearance.in", hint: "gear.appearance.hint" },
  prayer: { title: "gear.prayer", inside: "gear.prayer.in", hint: "gear.prayer.hint" },
  matches: { title: "gear.matches", inside: "gear.matches.in", hint: "gear.matches.hint" },
  cameras: { title: "gear.cameras", inside: "gear.cameras.in", hint: "gear.cameras.hint" },
  apps: { title: "gear.apps", inside: "gear.apps.in", hint: "gear.apps.hint" },
  sources: { title: "gear.sources", inside: "gear.sources.in", hint: "gear.sources.hint" },
  remote: { title: "gear.remote", inside: "gear.remote.in", hint: "gear.remote.hint" },
  idle: { title: "gear.idle", inside: "gear.idle.in", hint: "gear.idle.hint" },
  system: { title: "gear.system", inside: "gear.system.in", hint: "gear.system.hint" },
  speed: { title: "gear.speed", inside: "gear.speed.in", hint: "gear.speed.hint" },
  about: { title: "gear.about", inside: "gear.about.in", hint: "gear.about.hint" },
} as const;
/** A TV that is no Samsung has no picture for each app. */
export const categoryText = ({ id }: { readonly id: VisibleCategory }) =>
  TEXTS[id === "system" && !tvSystem().samsungFeatures ? "speed" : id];
// Retired panes keep their ids so their (unmounted) components still type-check.
export type Category = VisibleCategory | "language" | "status" | "weather";
export interface SettingsDrawerState {
  category: Category;
  expanded: boolean;
}
