import { MapPin } from "lucide-preact";
import { useLayoutEffect, useMemo } from "preact/hooks";

import type { SettingsSnapshot, WeatherLocation } from "../../../contracts/preferences";
import { cityIn } from "../../../home/components/SaduDashboard/dashboardData";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { InputScopeContext } from "../../../shared/input/context";
import { ChoiceOption } from "../../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../../components/ControlGroup/ControlGroup";
import { SettingsField } from "../../components/SettingsField/SettingsField";
import { SettingsHint } from "../../components/SettingsHint/SettingsHint";
import { SettingsTextInput } from "../../components/SettingsTextInput/SettingsTextInput";
import { useSettingsEnvironment } from "../../hooks/useSettingsEnvironment";
import type { SettingsActions } from "../../types";
import { useWeatherSearch } from "../weather/useWeatherSearch";

import { suggestCities } from "./saduCities";
import styles from "./SaduPickers.module.css";
import { usePickerEditor } from "./usePickerEditor";

const QUERY_MAX_LENGTH = 40;

export const SaduCityField = ({
  settings,
  actions,
  active,
}: {
  settings: SettingsSnapshot;
  actions: SettingsActions;
  active: boolean;
}) => {
  const { language, t } = useTranslation();
  const { services } = useSettingsEnvironment();
  const editor = usePickerEditor("sadu-city", active);
  const search = useWeatherSearch(services.searchLocations, editor.editing);
  // Known cities are suggested with every letter; OK searches the map service for any other city.
  const suggestions = useMemo(() => (search.query.trim() ? suggestCities(search.query) : []), [search.query]);
  const { navigation } = editor;
  useLayoutEffect(() => {
    navigation.invalidate();
    if (editor.editing && search.results.length) {
      navigation.select("sadu-city:result:0");
    }
    if (editor.enabled) {
      navigation.focus();
    }
  }, [search.results, search.message, suggestions, editor.editing, editor.enabled, navigation]);
  const current = settings.saduCity;
  const choose = (city: WeatherLocation | null) => {
    actions.setSaduCity(city);
    search.clear();
    search.setQuery("");
    editor.close();
  };
  return (
    <InputScopeContext.Provider value={editor.inputScope}>
      <SettingsField
        title={t("sadu.city")}
        icon={MapPin}
        status={current ? cityIn(language, current.name) : t("sadu.riyadh")}
        detailsHidden={!editor.editing}
        details={
          <div id="sadu-city-editor" class={styles.editor} hidden={!editor.editing}>
            <SettingsHint>{t("sadu.citySearchHint")}</SettingsHint>
            <div class={styles.search}>
              <SettingsTextInput
                focusKey="sadu-city:query"
                active={editor.editing}
                name="sadu-city"
                label={t("sadu.city")}
                placeholder={t("sadu.citySearch")}
                enterKeyHint="search"
                maxLength={QUERY_MAX_LENGTH}
                value={search.query}
                onValueChange={search.setQuery}
                onSubmit={() => {
                  navigation.select("sadu-city:search");
                  search.search();
                }}
              />
              <ChoiceOption id="sadu-city:search" onSelect={search.search} busy={search.busy} disabled={search.busy}>
                {t(search.busy ? "weather.searching" : "weather.search")}
              </ChoiceOption>
            </div>
            <div class={styles.suggestions} hidden={!suggestions.length || search.results.length > 0}>
              {suggestions.map((city, index) => (
                <ChoiceOption
                  key={city ? city.name : "riyadh"}
                  id={"sadu-city:suggestion:" + index}
                  align="start"
                  selected={city ? current?.name === city.name : !current}
                  onSelect={() => choose(city)}
                >
                  {city ? cityIn(language, city.name) : t("sadu.riyadh")}
                </ChoiceOption>
              ))}
            </div>
            <SettingsHint role="status" hidden={!search.message}>
              {search.message && t(search.message)}
            </SettingsHint>
            <div class={styles.suggestions} hidden={!search.results.length}>
              {search.results.map((city, index) => (
                <ChoiceOption
                  key={(city.label ?? city.name) + ":" + index}
                  id={"sadu-city:result:" + index}
                  align="start"
                  truncate
                  onSelect={() => choose({ ...city, label: undefined })}
                >
                  {city.label ?? city.name}
                </ChoiceOption>
              ))}
            </div>
          </div>
        }
      >
        <ControlGroup id="sadu-city">
          <ChoiceOption
            id="sadu-city:change"
            onSelect={() => editor.toggle("sadu-city:query")}
            controls="sadu-city-editor"
            expanded={editor.editing}
          >
            {t(editor.editing ? "common.cancel" : "sadu.change")}
          </ChoiceOption>
        </ControlGroup>
      </SettingsField>
    </InputScopeContext.Provider>
  );
};
