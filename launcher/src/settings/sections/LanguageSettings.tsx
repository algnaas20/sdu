import { Languages } from "lucide-preact";

import { catalogues } from "../../shared/i18n/catalogues";
import { useTranslation } from "../../shared/i18n/useTranslation";
import { ChoiceGroup } from "../components/ChoiceGroup";
import { SettingsField } from "../components/SettingsField/SettingsField";
import { useSettingsEnvironment } from "../hooks/useSettingsEnvironment";

// Sadu speaks Arabic or English; "auto" follows the TV (any Arabic -> Arabic, else English).
const options = [
  { value: "auto", labelKey: "settings.language.auto" },
  // Each language is named in itself, as the catalogue spells it.
  { value: "ar", label: catalogues.ar.name },
  { value: "en", label: catalogues.en.name },
] as const;

export const LanguageSettings = ({ language }: { language: string }) => {
  const { settings } = useSettingsEnvironment();
  const { t } = useTranslation();
  return (
    <SettingsField title={t("settings.language.hint")} description={t("settings.language.note")} icon={Languages}>
      <ChoiceGroup
        id="language"
        label={t("settings.language.title")}
        value={language === "ar" || language === "en" ? language : "auto"}
        options={options}
        onSelect={(language) => settings.update({ language })}
      />
    </SettingsField>
  );
};
