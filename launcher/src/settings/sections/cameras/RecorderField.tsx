import { HardDrive } from "lucide-preact";
import { useEffect, useRef, useState } from "preact/hooks";

import type { CameraState } from "../../../shared/cameras/cameras";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { tvSystem } from "../../../shared/tvSystem";
import { ChoiceOption } from "../../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../../components/ControlGroup/ControlGroup";
import { SettingsField } from "../../components/SettingsField/SettingsField";
import { SettingsGroup } from "../../components/SettingsGroup/SettingsGroup";
import { useSettingsEnvironment } from "../../hooks/useSettingsEnvironment";

import { PhoneLink } from "./PhoneLink";
import { TypedLink } from "./TypedLink";

const STATUS = {
  none: "cameras.statusNone",
  connecting: "cameras.statusConnecting",
  ready: "cameras.statusReady",
  refused: "cameras.statusRefused",
  locked: "cameras.statusLocked",
  unreachable: "cameras.statusUnreachable",
  restart: "cameras.statusRestart",
} as const;

/** Which recorder it is, and the two ways to link one: from the phone, or typed with the remote. */
export const RecorderField = ({ recorder, active }: { active: boolean; recorder: CameraState }) => {
  const { t } = useTranslation();
  const store = useSettingsEnvironment().settings;
  const [way, setWay] = useState<"phone" | "remote">();
  const before = useRef(recorder.status);
  const cameras = tvSystem().cameras;
  useEffect(() => {
    if (before.current !== "ready" && recorder.status === "ready") {
      // He linked it to see it.
      setWay(undefined);
      store.update({ saduCameras: true });
    }
    before.current = recorder.status;
  }, [recorder.status, store]);
  useEffect(() => {
    if (way !== "phone" || !active) {
      return;
    }
    cameras?.phone(true);
    return () => cameras?.phone(false);
  }, [active, cameras, way]);
  if (recorder.status === "restart") {
    return (
      <SettingsGroup>
        <SettingsField title={t("cameras.recorder")} icon={HardDrive} status={t("cameras.statusRestart")}>
          <ControlGroup id="recorder">
            <ChoiceOption id="recorder:restart" inline onSelect={() => cameras?.restart?.()}>
              {t("cameras.restart")}
            </ChoiceOption>
          </ControlGroup>
        </SettingsField>
      </SettingsGroup>
    );
  }
  return (
    <SettingsGroup>
      <SettingsField
        title={t("cameras.recorder")}
        icon={HardDrive}
        on={recorder.status === "ready"}
        status={t(STATUS[recorder.status], { model: recorder.model ?? "", address: recorder.address ?? "" })}
      >
        <ControlGroup id="recorder">
          <ChoiceOption
            id="recorder:phone"
            inline
            selected={way === "phone"}
            onSelect={() => setWay(way === "phone" ? undefined : "phone")}
          >
            {t(way === "phone" ? "cameras.cancel" : "cameras.linkPhone")}
          </ChoiceOption>
          <ChoiceOption
            id="recorder:remote"
            inline
            selected={way === "remote"}
            onSelect={() => setWay(way === "remote" ? undefined : "remote")}
          >
            {t(way === "remote" ? "cameras.cancel" : "cameras.linkRemote")}
          </ChoiceOption>
          {(recorder.cameras.length > 0 || recorder.address) && (
            <ChoiceOption id="recorder:unlink" inline onSelect={() => cameras?.unlink()}>
              {t("cameras.unlink")}
            </ChoiceOption>
          )}
        </ControlGroup>
      </SettingsField>
      {way === "phone" && <PhoneLink url={recorder.phone} />}
      {way === "remote" && <TypedLink busy={recorder.status === "connecting"} onLink={(typed) => cameras?.link(typed)} />}
    </SettingsGroup>
  );
};
