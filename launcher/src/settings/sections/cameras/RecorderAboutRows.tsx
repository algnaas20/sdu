import { Database, Radar, Smartphone } from "lucide-preact";
import { useCallback, useEffect, useState } from "preact/hooks";

import { type Camera, cameraName, type RecorderAbout } from "../../../shared/cameras/cameras";
import { daysSince, sizeOf } from "../../../shared/cameras/recorderText";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { tvSystem } from "../../../shared/tvSystem";
import { ChoiceOption } from "../../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../../components/ControlGroup/ControlGroup";
import { SettingsField } from "../../components/SettingsField/SettingsField";
import { SettingsGroup } from "../../components/SettingsGroup/SettingsGroup";

import { PhoneApp } from "./PhoneApp";

type Turning = "busy" | "idle" | "refused";

/** What the recorder says of itself: its room, whether it looks for movement, and the way to his phone outside. */
export const RecorderAboutRows = ({
  active,
  cameras,
  names,
}: {
  active: boolean;
  cameras: readonly Camera[];
  names: Readonly<Record<string, string>>;
}) => {
  const { t } = useTranslation();
  const [about, setAbout] = useState<RecorderAbout | null>();
  const [turning, setTurning] = useState<Turning>("idle");
  const [phone, setPhone] = useState(false);
  const ask = useCallback(
    () =>
      tvSystem()
        .cameras?.about()
        .then((now) => setAbout(now ?? null)),
    [],
  );
  useEffect(() => {
    if (active) {
      void ask();
    }
  }, [active, ask]);
  const size = (megabytes: number) => {
    const { count, unit } = sizeOf(megabytes);
    return t(`cameras.${unit}`, { count });
  };
  const room = () => {
    if (about === undefined) {
      return t("cameras.asking");
    }
    if (!about?.disks.length) {
      return t("cameras.storageNone");
    }
    const all = about.disks.reduce((sum, disk) => sum + disk.capacity, 0);
    const free = about.disks.reduce((sum, disk) => sum + disk.free, 0);
    return [
      t("cameras.storageLine", { all: size(all), used: size(all - free), free: size(free) }),
      ...(about.oldest ? [t("cameras.storageDays", { days: daysSince(about.oldest, Date.now()) })] : []),
      ...(about.disks.some((disk) => !disk.good) ? [t("cameras.storageBad")] : []),
    ].join(" · ");
  };
  const motions = about?.motions ?? [];
  const missing = motions.filter((motion) => !motion.detects || !motion.tells);
  const watched = () => {
    if (turning === "refused") {
      return t("cameras.motionRefused");
    }
    if (!motions.length) {
      return t(about === undefined ? "cameras.asking" : "cameras.storageNone");
    }
    return motions
      .map((motion) =>
        t(missing.includes(motion) ? "cameras.motionOff" : "cameras.motionOn", { name: cameraName(motion, names) }),
      )
      .join(" · ");
  };
  const turn = async () => {
    setTurning("busy");
    let taken = true;
    for (const { channel } of missing) {
      taken = (await tvSystem().cameras?.watch(channel)) === true && taken;
    }
    await ask();
    setTurning(taken ? "idle" : "refused");
  };
  return (
    <>
      <SettingsGroup>
        <SettingsField title={t("cameras.storage")} icon={Database} status={room()}>
          <ControlGroup id="recorder-storage">
            <ChoiceOption
              id="recorder:look"
              inline
              onSelect={() => {
                setAbout(undefined);
                void ask();
              }}
            >
              {t("cameras.lookAgain")}
            </ChoiceOption>
          </ControlGroup>
        </SettingsField>
        <SettingsField
          title={t("cameras.motionTitle")}
          description={t("cameras.motionHint")}
          icon={Radar}
          on={motions.length > 0 && !missing.length}
          status={watched()}
        >
          {missing.length > 0 && (
            <ControlGroup id="recorder-motion">
              <ChoiceOption
                id="recorder:motion"
                inline
                busy={turning === "busy"}
                disabled={turning === "busy"}
                onSelect={() => void turn()}
              >
                {t(turning === "busy" ? "cameras.motionBusy" : "cameras.motionTurn")}
              </ChoiceOption>
            </ControlGroup>
          )}
        </SettingsField>
      </SettingsGroup>
      <SettingsGroup>
        <SettingsField title={t("cameras.app")} description={t("cameras.appHint")} icon={Smartphone}>
          <ControlGroup id="recorder-app">
            <ChoiceOption id="recorder:app" inline expanded={phone} onSelect={() => setPhone(!phone)}>
              {t(phone ? "gear.less" : "cameras.appShow")}
            </ChoiceOption>
          </ControlGroup>
        </SettingsField>
        {phone && <PhoneApp about={about ?? undefined} seen={cameras.length} />}
      </SettingsGroup>
    </>
  );
};
