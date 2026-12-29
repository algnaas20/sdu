/** Opens the gear at one section, and one row of it. What belongs to a card is set inside that card (shared/cardSettings). */
export interface SettingsPlace {
  readonly category: "home" | "system";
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

/** What OK on a card of Home does as well (createHomeController). */
export const openCard = (key: string) => window.dispatchEvent(new CustomEvent("sadu-card", { detail: key }));
