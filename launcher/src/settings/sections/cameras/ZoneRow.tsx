import { Crop } from "lucide-preact";
import { useEffect, useState } from "preact/hooks";

import type { MotionZone } from "../../../shared/cameras/cameras";
import { zoneShown } from "../../../shared/cameras/zoneShown";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { tvSystem } from "../../../shared/tvSystem";
import { ChoiceGroup } from "../../components/ChoiceGroup";
import { SettingsField } from "../../components/SettingsField/SettingsField";

import type { AskedRecorder } from "./useRecorderAbout";

const ZONES = [
  { value: "street", labelKey: "cameras.zoneStreet" },
  { value: "whole", labelKey: "cameras.zoneWhole" },
] as const;

/**
 * Which part of its picture a camera watches: the street in front of the house, without the one that crosses far away, or
 * all of it. It is kept by the recorder, and written there only when he chooses.
 */
export const ZoneRow = ({ channel, recorder: { about, ask } }: { channel: number; recorder: AskedRecorder }) => {
  const { t } = useTranslation();
  const [wanted, setWanted] = useState<MotionZone>();
  const [refused, setRefused] = useState(false);
  const known = about?.motions.find((motion) => motion.channel === channel)?.zone;
  const zone = wanted ?? known;
  const street = zone === "street";
  useEffect(() => {
    if (zoneShown.getSnapshot()?.channel === channel) {
      zoneShown.set({ channel, street });
    }
  }, [channel, street]);
  useEffect(() => () => zoneShown.set(undefined), []);
  if (!zone) {
    return null;
  }
  const choose = async (next: MotionZone) => {
    setWanted(next);
    const taken = await tvSystem().cameras?.zone(channel, next);
    await ask();
    setRefused(!taken);
    setWanted(undefined);
  };
  const status = () => {
    if (wanted) {
      return t("cameras.asking");
    }
    if (refused) {
      return t("cameras.motionRefused");
    }
    return zone === "own" ? t("cameras.zoneOwn") : undefined;
  };
  return (
    <div onFocusCapture={() => zoneShown.set({ channel, street })} onBlurCapture={() => zoneShown.set(undefined)}>
      <SettingsField title={t("cameras.zone")} description={t("cameras.zoneHint")} icon={Crop} status={status()}>
        <ChoiceGroup<MotionZone | "own">
          id={"camera-zone-" + channel}
          label={t("cameras.zone")}
          value={zone}
          options={ZONES}
          onSelect={(next) => {
            if (!wanted && next !== "own") {
              void choose(next);
            }
          }}
        />
      </SettingsField>
    </div>
  );
};
