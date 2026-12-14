import { type SettingsNavigationLayout, useSettingsNavigation } from "../hooks/useSettingsNavigation";

// Remote focus changes must not re-render every settings form.
export const SettingsNavigation = ({ active, layout }: { active: boolean; layout: SettingsNavigationLayout }) => {
  useSettingsNavigation(active, layout);
  return null;
};
