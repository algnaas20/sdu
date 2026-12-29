import { Radar } from "lucide-preact";
import { useState } from "preact/hooks";

import { cameraName } from "../../../shared/cameras/cameras";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { tvSystem } from "../../../shared/tvSystem";
import { ChoiceOption } from "../../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../../components/ControlGroup/ControlGroup";
import { SettingsField } from "../../components/SettingsField/SettingsField";

import type { AskedRecorder } from "./useRecorderAbout";

type Turning = "busy" | "idle" | "refused";

/**
 * Whether the recorder looks for movement at each camera, and how soon it is known here: at once where the recorder tells of
 * it, and within a quarter of a minute where its log has to be read. The button changes that in the recorder.
 */
export const MotionRow = ({
  names,
  recorder: { about, ask },
}: {
  names: Readonly<Record<string, string>>;
  recorder: AskedRecorder;
}) => {
  const { t } = useTranslation();
  const [turning, setTurning] = useState<Turning>("idle");
  const motions = about?.motions ?? [];
  const missing = motions.filter((motion) => !motion.detects || !motion.tells);
  const status = () => {
    if (turning === "refused") {
      return t("cameras.motionRefused");
    }
    if (!motions.length) {
      return t(about === undefined ? "cameras.asking" : "cameras.noAnswer");
    }
    return motions
      .map((motion) => {
        const found = motion.tells ? "cameras.motionNow" : "cameras.motionSoon";
        return t(motion.detects ? found : "cameras.motionOff", { name: cameraName(motion, names) });
      })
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
  const wanted = motions.every((motion) => motion.detects) ? "cameras.motionSooner" : "cameras.motionTurn";
  return (
    <SettingsField
      title={t("cameras.motionTitle")}
      description={t("cameras.motionHint")}
      icon={Radar}
      on={motions.length > 0 && motions.every((motion) => motion.detects)}
      status={status()}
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
            {t(turning === "busy" ? "cameras.motionBusy" : wanted)}
          </ChoiceOption>
        </ControlGroup>
      )}
    </SettingsField>
  );
};
