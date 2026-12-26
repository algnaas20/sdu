/** Opens the settings at one row of one section: what a card of Home cannot offer by itself (a search, a list of apps). */
export interface SettingsPlace {
  readonly category: "about" | "cameras" | "matches" | "prayer";
  /** The focus key of the row; the first one of the section when it is not there. */
  readonly key?: string;
}

const OPEN_SETTINGS = "sadu-settings-at";

export const openSettingsAt = (place: SettingsPlace) =>
  window.dispatchEvent(new CustomEvent<SettingsPlace>(OPEN_SETTINGS, { detail: place }));

export const onSettingsAt = (open: (place: SettingsPlace) => void) => {
  const heard = (event: Event) => open((event as CustomEvent<SettingsPlace>).detail);
  window.addEventListener(OPEN_SETTINGS, heard);
  return () => window.removeEventListener(OPEN_SETTINGS, heard);
};
