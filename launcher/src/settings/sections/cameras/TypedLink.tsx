import { useState } from "preact/hooks";

import { useTranslation } from "../../../shared/i18n/useTranslation";
import { ChoiceOption } from "../../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../../components/ControlGroup/ControlGroup";
import { SettingsTextInput } from "../../components/SettingsTextInput/SettingsTextInput";

import styles from "./CameraSettings.module.css";

const LONGEST = 128;
const EMPTY = { address: "", password: "", user: "" };

/** The same with the remote. What he types is handed to the TV once and forgotten with this form. */
export const TypedLink = ({ busy, onLink }: { busy: boolean; onLink(typed: typeof EMPTY): void }) => {
  const { t } = useTranslation();
  const [typed, setTyped] = useState(EMPTY);
  const field = (name: keyof typeof EMPTY, placeholder: string) => (
    <SettingsTextInput
      focusKey={"recorder-" + name}
      label={t(`cameras.${name}`)}
      placeholder={placeholder}
      maxLength={LONGEST}
      secret={name === "password"}
      value={typed[name]}
      onCommit={(value) => setTyped((before) => ({ ...before, [name]: value }))}
    />
  );
  return (
    <div class={styles.typed}>
      {field("user", t("cameras.user"))}
      {field("password", t("cameras.password"))}
      {field("address", t("cameras.address") + " · " + t("cameras.addressAuto"))}
      <ControlGroup id="recorder-link" loose>
        <ChoiceOption id="recorder:link" inline busy={busy} onSelect={() => onLink(typed)}>
          {t("cameras.link")}
        </ChoiceOption>
      </ControlGroup>
    </div>
  );
};
