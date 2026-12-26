/**
 * Where a notice may show itself, for the cameras and for the prayers alike: over everything, not over the apps he left
 * out, only on Home, or nowhere.
 */
export const ALERTS = ["all", "except", "home", "off"] as const;
export type Alerts = (typeof ALERTS)[number];
