import { BookOpen, Wifi } from "lucide-preact";
import { useState } from "preact/hooks";

import { rowWith, SADU_HOME_LIMIT, saduAppOrder } from "../../../home/saduApps";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { GUESTS_TILE, QURAN_TILE } from "../../../shared/ownTiles/ownTiles";
import { ChoiceOption } from "../../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../../components/ControlGroup/ControlGroup";
import { SettingsField } from "../../components/SettingsField/SettingsField";
import { SettingsGroup } from "../../components/SettingsGroup/SettingsGroup";
import { SettingsHint } from "../../components/SettingsHint/SettingsHint";
import { SettingsTextInput } from "../../components/SettingsTextInput/SettingsTextInput";
import { SettingsToggle } from "../../components/SettingsToggle/SettingsToggle";
import { useSettingsEnvironment } from "../../hooks/useSettingsEnvironment";
import type { SettingsSectionProps } from "../../types";
import styles from "../cameras/CameraSettings.module.css";

/** What a network's name and its password may be long, by their own rules. */
const NAME_MAX = 32;
const PASSWORD_MAX = 63;
const PASSWORD_MIN = 8;

/** Two buttons of SDU's own that he may want on Home: the Quran radio, and the network for his guests. */
export const OwnButtons = ({
  rowCount,
  settings,
}: Pick<SettingsSectionProps, "settings"> & {
  /** How many places of the row on Home are taken. */
  rowCount: number;
}) => {
  const { t } = useTranslation();
  const change = useSettingsEnvironment().settings.update;
  const wifi = settings.saduGuestWifi;
  const outside = (id: string) => rowCount >= SADU_HOME_LIMIT && !saduAppOrder(settings).includes(id);
  const [draft, setDraft] = useState<{ name: string; password: string }>();
  const short = !!draft?.password && draft.password.length < PASSWORD_MIN;
  const field = (name: "name" | "password") => (
    <SettingsTextInput
      focusKey={"guest-" + name}
      label={t(`guests.${name}`)}
      placeholder={t(`guests.${name}`)}
      maxLength={name === "name" ? NAME_MAX : PASSWORD_MAX}
      value={draft?.[name] ?? ""}
      onCommit={(value) => setDraft((before) => ({ name: "", password: "", ...before, [name]: value }))}
    />
  );
  return (
    <SettingsGroup>
      <SettingsField
        title={t("quran.title")}
        description={t("quran.hint")}
        icon={BookOpen}
        on={settings.saduQuranRadio}
        status={settings.saduQuranRadio && outside(QURAN_TILE) ? t("gear.rowFull") : undefined}
      >
        <SettingsToggle
          focusKey="quran-radio"
          label={t("quran.title")}
          checked={settings.saduQuranRadio}
          onChange={(on) => change({ saduQuranRadio: on, ...rowWith(settings, QURAN_TILE, on, rowCount) })}
        />
      </SettingsField>
      <SettingsField
        title={t("guests.title")}
        description={t("guests.hint")}
        icon={Wifi}
        on={wifi !== null}
        status={wifi && (outside(GUESTS_TILE) ? wifi.name + " · " + t("gear.rowFull") : wifi.name)}
      >
        <ControlGroup id="guest-wifi">
          <ChoiceOption
            id="guest-wifi:write"
            inline
            expanded={draft !== undefined}
            onSelect={() => setDraft(draft ? undefined : { name: "", password: "", ...wifi })}
          >
            {draft ? t("cameras.cancel") : t(wifi ? "guests.change" : "guests.write")}
          </ChoiceOption>
          {wifi && !draft && (
            <ChoiceOption
              id="guest-wifi:remove"
              inline
              onSelect={() => change({ saduGuestWifi: null, ...rowWith(settings, GUESTS_TILE, false, rowCount) })}
            >
              {t("guests.remove")}
            </ChoiceOption>
          )}
        </ControlGroup>
      </SettingsField>
      {draft && (
        <div class={styles.typed}>
          {field("name")}
          {field("password")}
          {short && <SettingsHint>{t("guests.short")}</SettingsHint>}
          <ControlGroup id="guest-wifi-save" loose>
            <ChoiceOption
              id="guest-wifi:save"
              inline
              disabled={!draft.name.trim() || short}
              onSelect={() => {
                const name = draft.name.trim();
                change({
                  saduGuestWifi: { name, password: draft.password },
                  ...(wifi ? {} : rowWith(settings, GUESTS_TILE, true, rowCount)),
                });
                setDraft(undefined);
              }}
            >
              {t("guests.save")}
            </ChoiceOption>
          </ControlGroup>
        </div>
      )}
    </SettingsGroup>
  );
};
