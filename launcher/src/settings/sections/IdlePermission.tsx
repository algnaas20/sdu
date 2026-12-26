import { ShieldCheck } from "lucide-preact";
import { useEffect, useState } from "preact/hooks";

import { useTranslation } from "../../shared/i18n/useTranslation";
import { tvSystem } from "../../shared/tvSystem";
import { ChoiceOption } from "../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../components/ControlGroup/ControlGroup";
import { SettingsField } from "../components/SettingsField/SettingsField";
import { SettingsGroup } from "../components/SettingsGroup/SettingsGroup";

const ALLOWED_LOOK_MS = 1500;

/**
 * Android shows SDU's idle screen over other apps, and lets it hear the remote's keys there, only once the owner has
 * allowed SDU: the page says so and asks.
 */
export const IdlePermission = ({ titleKey = "sadu.idleAllow" }: { titleKey?: "sadu.idleAllow" | "sadu.keysAllow" }) => {
  const { t } = useTranslation();
  const permission = tvSystem().permission;
  const [allowed, setAllowed] = useState(() => permission?.allowed() ?? true);
  const [refused, setRefused] = useState(() => permission?.refused() ?? false);
  useEffect(() => {
    if (!permission || allowed) {
      return;
    }
    const timer = window.setInterval(() => {
      setAllowed(permission.allowed());
      setRefused(permission.refused());
    }, ALLOWED_LOOK_MS);
    return () => window.clearInterval(timer);
  }, [allowed, permission]);
  if (!permission || allowed) {
    return null;
  }
  return (
    <SettingsGroup>
      <SettingsField
        title={t(titleKey)}
        icon={ShieldCheck}
        status={t(refused ? "sadu.castNotAllowed" : "sadu.idleAllowHint")}
      >
        <ControlGroup id="idle-permission">
          <ChoiceOption id="idle:allow" inline onSelect={() => permission.ask()}>
            {t("sadu.idleAllowPress")}
          </ChoiceOption>
        </ControlGroup>
      </SettingsField>
    </SettingsGroup>
  );
};
