import { Clapperboard } from "lucide-preact";
import { useState } from "preact/hooks";

import { filmLevels, keptDays, levelOf } from "../../../shared/cameras/recorderText";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { tvSystem } from "../../../shared/tvSystem";
import { ChoiceGroup } from "../../components/ChoiceGroup";
import { SettingsField } from "../../components/SettingsField/SettingsField";

import type { AskedRecorder } from "./useRecorderAbout";

const OPTIONS = [
  { value: "0", labelKey: "cameras.filmUsual" },
  { value: "1", labelKey: "cameras.filmHigh" },
  { value: "2", labelKey: "cameras.filmBest" },
] as const;

/** How much the recorder leaves out of what the cameras see, for all of them, and how many days its disk then holds. */
export const FilmRow = ({ recorder: { about, ask } }: { recorder: AskedRecorder }) => {
  const { t } = useTranslation();
  const [wanted, setWanted] = useState<string>();
  const [refused, setRefused] = useState(false);
  const films = about?.films ?? [];
  if (!films.length) {
    return null;
  }
  const choose = async (level: string) => {
    setWanted(level);
    let taken = true;
    for (const film of films) {
      const { quality, rate } = filmLevels(film)[Number(level)];
      taken = (await tvSystem().cameras?.film(film.channel, quality, rate)) === true && taken;
    }
    await ask();
    setRefused(!taken);
    setWanted(undefined);
  };
  const days = keptDays(about?.disks ?? [], films);
  const status = refused ? t("cameras.filmRefused") : t("cameras.filmDays", { days });
  return (
    <SettingsField
      title={t("cameras.film")}
      description={t("cameras.filmHint")}
      icon={Clapperboard}
      status={wanted ? t("cameras.asking") : (days > 0 || refused) && status}
    >
      <ChoiceGroup
        id="recorder-film"
        label={t("cameras.film")}
        value={wanted ?? String(levelOf(films[0]))}
        options={OPTIONS}
        onSelect={(level) => {
          if (!wanted) {
            void choose(level);
          }
        }}
      />
    </SettingsField>
  );
};
