import { Cast } from "lucide-preact";
import { useEffect, useState } from "preact/hooks";

import { useTranslation } from "../../../shared/i18n/useTranslation";
import { type CastingState, type CastKind, tvSystem } from "../../../shared/tvSystem";
import { SettingsField } from "../../components/SettingsField/SettingsField";
import { SettingsGroup } from "../../components/SettingsGroup/SettingsGroup";
import { SettingsToggle } from "../../components/SettingsToggle/SettingsToggle";

const KINDS = [
  { kind: "phone", title: "sadu.castPhone", hint: "sadu.castPhoneHint" },
  { kind: "iphone", title: "sadu.castIphone", hint: "sadu.castIphoneHint" },
] as const;

// Phone and iPhone casting, off by default to keep the TV light. The state lives on the TV (receiver apps on or
// off), so the page reads it again while it is open.
export const CastingSettings = ({ active }: { active: boolean }) => {
  const { t } = useTranslation();
  const casting = tvSystem().casting;
  const [state, setState] = useState<CastingState>(() => casting?.read() ?? {});
  useEffect(() => {
    if (!casting || !active) {
      return;
    }
    setState(casting.read());
    const timer = window.setInterval(() => !document.hidden && setState(casting.read()), 1500);
    return () => window.clearInterval(timer);
  }, [active, casting]);
  if (!casting) {
    return null;
  }
  const status = (kind: CastKind) => {
    if (state.busy === kind) {
      return t("sadu.castBusy");
    }
    if (state.error === "notAllowed") {
      return t("sadu.castNotAllowed");
    }
    return state.error === "failed" ? t("sadu.castFailed") : "";
  };
  return (
    <SettingsGroup pairs>
      {KINDS.filter(({ kind }) => state[kind] !== undefined).map(({ kind, title, hint }) => (
        <SettingsField
          key={kind}
          title={t(title)}
          description={t(hint)}
          icon={Cast}
          on={state[kind] === true}
          status={status(kind) || undefined}
        >
          <SettingsToggle
            focusKey={"cast-" + kind}
            label={t(title)}
            checked={state[kind] === true}
            onChange={(on) => {
              casting.set(kind, on);
              setState({ ...state, busy: kind, error: undefined });
            }}
          />
        </SettingsField>
      ))}
    </SettingsGroup>
  );
};
