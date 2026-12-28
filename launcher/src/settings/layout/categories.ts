import {
  AppWindow,
  Cctv,
  Droplets,
  Gauge,
  LayoutDashboard,
  MoonStar,
  Sunset,
  TabletSmartphone,
  Trophy,
} from "lucide-preact";

// What the gear holds: few sections, and nothing twice. The cards of Home are only turned on and off here; what belongs to
// a card is set inside it (`cardSections`), in the same panel, without the list of sections beside it.
export const categories = [
  { id: "home", icon: LayoutDashboard },
  { id: "look", icon: Droplets },
  { id: "dock", icon: AppWindow },
  { id: "idle", icon: MoonStar },
  { id: "remote", icon: TabletSmartphone },
  { id: "system", icon: Gauge },
] as const;
export const cardSections = [
  { id: "prayer", icon: Sunset },
  { id: "matches", icon: Trophy },
  { id: "cameras", icon: Cctv },
] as const;
export type GearSection = (typeof categories)[number]["id"];
export type CardSection = (typeof cardSections)[number]["id"];
export type VisibleCategory = CardSection | GearSection;
export const allSections = [...categories, ...cardSections];
export const inGear = (id: string): id is GearSection => categories.some((category) => category.id === id);

/** Its name, what is in it, and what it is for. */
export const SECTION_TEXTS = {
  home: { title: "gear.home", inside: "gear.home.in", hint: "gear.home.hint" },
  look: { title: "gear.look", inside: "gear.look.in", hint: "gear.look.hint" },
  dock: { title: "gear.dock", inside: "gear.dock.in", hint: "gear.dock.hint" },
  idle: { title: "gear.idle", inside: "gear.idle.in", hint: "gear.idle.hint" },
  remote: { title: "gear.remote", inside: "gear.remote.in", hint: "gear.remote.hint" },
  system: { title: "gear.system", inside: "gear.system.in", hint: "gear.system.hint" },
} as const;
export const CARD_TEXTS = {
  prayer: { title: "gear.prayer", hint: "gear.prayer.hint" },
  matches: { title: "gear.matches", hint: "gear.matches.hint" },
  cameras: { title: "gear.cameras", hint: "gear.cameras.hint" },
} as const;
export const sectionText = (id: VisibleCategory) => (inGear(id) ? SECTION_TEXTS[id] : CARD_TEXTS[id]);

// Retired panes keep their ids so their (unmounted) components still type-check.
export type Category = VisibleCategory | "language" | "status" | "weather";
export interface SettingsDrawerState {
  /** Opened from its card of Home: no list of sections, and Back leads out to the card. */
  alone?: boolean;
  category: Category;
  expanded: boolean;
}
