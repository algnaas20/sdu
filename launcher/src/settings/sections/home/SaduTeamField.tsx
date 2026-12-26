import { Shield } from "lucide-preact";
import { flushSync } from "preact/compat";
import { useLayoutEffect, useMemo, useState } from "preact/hooks";

import type { SaduTeam, SettingsSnapshot } from "../../../contracts/preferences";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { InputScopeContext } from "../../../shared/input/context";
import { ChoiceOption } from "../../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../../components/ControlGroup/ControlGroup";
import { SettingsField } from "../../components/SettingsField/SettingsField";
import { SettingsHint } from "../../components/SettingsHint/SettingsHint";
import { SettingsTextInput } from "../../components/SettingsTextInput/SettingsTextInput";
import type { SettingsActions } from "../../types";

import styles from "./SaduPickers.module.css";
import { countryOf, findCountries, findTeams } from "./teamSearch";
import { usePickerEditor } from "./usePickerEditor";

const QUERY_MAX_LENGTH = 40;
const TITLES = ["sadu.team1", "sadu.team2", "sadu.team3", "sadu.team4"] as const;

export const SaduTeamField = ({
  slot,
  settings,
  actions,
  active,
}: {
  slot: number;
  settings: SettingsSnapshot;
  actions: SettingsActions;
  active: boolean;
}) => {
  const { language, t } = useTranslation();
  const named = (entry: { ar: string; en: string }) => (language === "ar" ? entry.ar : entry.en);
  const id = "sadu-team" + slot;
  const editor = usePickerEditor(id, active);
  const team = settings.saduTeams[slot];
  // Step 1: type the country, pick a suggestion. Step 2: type the team, pick a suggestion.
  const [country, setCountry] = useState(() => countryOf(team.id));
  const [countryQuery, setCountryQuery] = useState("");
  const [teamQuery, setTeamQuery] = useState("");
  const countries = useMemo(() => (countryQuery.trim() ? findCountries(countryQuery).slice(0, 6) : []), [countryQuery]);
  const teams = useMemo(() => findTeams(country.id, teamQuery), [country, teamQuery]);
  const { navigation } = editor;
  useLayoutEffect(() => {
    navigation.invalidate();
    if (editor.enabled) {
      navigation.focus();
    }
  }, [countries, teams, editor.editing, editor.enabled, navigation]);
  const choose = (next: SaduTeam) => {
    actions.setSaduTeam(slot, next);
    setTeamQuery("");
    setCountryQuery("");
    editor.close();
  };
  const title = t(TITLES[slot] ?? "sadu.team1");
  return (
    <InputScopeContext.Provider value={editor.inputScope}>
      <SettingsField
        title={title}
        icon={Shield}
        status={named(team)}
        hidden={!settings.saduShowMatches}
        detailsHidden={!editor.editing}
        details={
          <div id={id + "-editor"} class={styles.editor} hidden={!editor.editing}>
            <SettingsHint>{t("sadu.countryStep", { country: named(country) })}</SettingsHint>
            <SettingsTextInput
              focusKey={id + ":country"}
              active={editor.editing}
              name={id + "-country"}
              label={t("sadu.country")}
              placeholder={t("sadu.countrySearch")}
              maxLength={QUERY_MAX_LENGTH}
              value={countryQuery}
              onValueChange={(next) => flushSync(() => setCountryQuery(next))}
              onSubmit={() => countries[0] && navigation.select(id + ":country:0")}
            />
            <div class={styles.suggestions} hidden={!countries.length}>
              {countries.map((entry, index) => (
                <ChoiceOption
                  key={entry.id}
                  id={id + ":country:" + index}
                  align="start"
                  selected={entry.id === country.id}
                  onSelect={() => {
                    flushSync(() => {
                      setCountry(entry);
                      setCountryQuery("");
                      setTeamQuery("");
                    });
                    navigation.invalidate();
                    navigation.select(id + ":team");
                  }}
                >
                  {named(entry)}
                </ChoiceOption>
              ))}
            </div>
            <SettingsHint>{t("sadu.teamStep", { country: named(country) })}</SettingsHint>
            <SettingsTextInput
              focusKey={id + ":team"}
              active={editor.editing}
              name={id}
              label={title}
              placeholder={t("sadu.teamSearch")}
              enterKeyHint="search"
              maxLength={QUERY_MAX_LENGTH}
              value={teamQuery}
              onValueChange={(next) => flushSync(() => setTeamQuery(next))}
              onSubmit={() => teams[0] && navigation.select(id + ":result:0")}
            />
            <SettingsHint role="status" hidden={teams.length > 0}>
              {t("sadu.teamNone")}
            </SettingsHint>
            <div class={styles.suggestions} hidden={!teams.length}>
              {teams.map((entry, index) => (
                <ChoiceOption
                  key={entry.id}
                  id={id + ":result:" + index}
                  align="start"
                  selected={entry.id === team.id}
                  truncate
                  onSelect={() => choose(entry)}
                >
                  {named(entry)}
                </ChoiceOption>
              ))}
            </div>
          </div>
        }
      >
        <ControlGroup id={id}>
          <ChoiceOption
            id={id + ":change"}
            onSelect={() => editor.toggle(id + ":team")}
            controls={id + "-editor"}
            expanded={editor.editing}
          >
            {t(editor.editing ? "common.cancel" : "sadu.change")}
          </ChoiceOption>
        </ControlGroup>
      </SettingsField>
    </InputScopeContext.Provider>
  );
};
