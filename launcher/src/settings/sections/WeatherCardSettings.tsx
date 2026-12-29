import { SettingsGroup } from "../components/SettingsGroup/SettingsGroup";
import type { SettingsSectionProps } from "../types";

import { SaduCityField } from "./home/SaduCityField";

/** What belongs to the weather card: the city, the same one the prayers go by. */
export const WeatherCardSettings = (props: SettingsSectionProps & { active: boolean }) => (
  <SettingsGroup>
    <SaduCityField {...props} />
  </SettingsGroup>
);
