import { Database, Smartphone } from "lucide-preact";
import { useState } from "preact/hooks";

import type { RecorderAbout } from "../../../shared/cameras/cameras";
import { daysSince, sizeOf } from "../../../shared/cameras/recorderText";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { ChoiceOption } from "../../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../../components/ControlGroup/ControlGroup";
import { SettingsField } from "../../components/SettingsField/SettingsField";
import { SettingsGroup } from "../../components/SettingsGroup/SettingsGroup";

import { FilmRow } from "./FilmRow";
import { PhoneApp } from "./PhoneApp";
import type { AskedRecorder } from "./useRecorderAbout";

const phoneState = (app: RecorderAbout["app"]) => {
  if (!app) {
    return "cameras.appUnknown";
  }
  if (!app.on) {
    return "cameras.appOff";
  }
  return app.online ? "cameras.appOnline" : "cameras.appWaiting";
};

/** What the recorder says of itself: its room, how well it keeps the pictures, and the way to his phone outside. */
export const RecorderAboutRows = ({ recorder, seen }: { recorder: AskedRecorder; seen: number }) => {
  const { t } = useTranslation();
  const [phone, setPhone] = useState(false);
  const { about, askAgain } = recorder;
  const size = (megabytes: number) => {
    const { count, unit } = sizeOf(megabytes);
    return t(`cameras.${unit}`, { count });
  };
  const room = () => {
    if (!about) {
      return t(about === undefined ? "cameras.asking" : "cameras.noAnswer");
    }
    const { disks, oldest } = about;
    if (!disks?.length) {
      // It answered, and only this was not for him; or it has no disk at all.
      return t(disks ? "cameras.storageEmpty" : "cameras.storageNone");
    }
    const all = disks.reduce((sum, disk) => sum + disk.capacity, 0);
    const free = disks.reduce((sum, disk) => sum + disk.free, 0);
    return [
      t("cameras.storageLine", { all: size(all), used: size(all - free), free: size(free) }),
      ...(oldest ? [t("cameras.storageDays", { days: daysSince(oldest, Date.now()) })] : []),
      ...(disks.some((disk) => !disk.good) ? [t("cameras.storageBad")] : []),
    ].join(" · ");
  };
  return (
    <SettingsGroup label={t("cameras.groupRecorder")}>
      <SettingsField title={t("cameras.storage")} icon={Database} status={room()}>
        <ControlGroup id="recorder-storage">
          <ChoiceOption id="recorder:look" inline onSelect={askAgain}>
            {t("cameras.lookAgain")}
          </ChoiceOption>
        </ControlGroup>
      </SettingsField>
      <FilmRow recorder={recorder} />
      <SettingsField
        title={t("cameras.app")}
        description={t("cameras.appHint")}
        icon={Smartphone}
        status={about ? t(phoneState(about.app)) : undefined}
      >
        <ControlGroup id="recorder-app">
          <ChoiceOption id="recorder:app" inline expanded={phone} onSelect={() => setPhone(!phone)}>
            {t(phone ? "gear.less" : "cameras.appShow")}
          </ChoiceOption>
        </ControlGroup>
      </SettingsField>
      {phone && <PhoneApp seen={seen} onDone={() => setPhone(false)} onTurned={() => void recorder.ask()} />}
    </SettingsGroup>
  );
};
