import { ChevronDown, ChevronUp } from "lucide-preact";
import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";

import { useTranslation } from "../../../shared/i18n/useTranslation";
import { ChoiceOption } from "../ChoiceOption/ChoiceOption";
import { ControlGroup } from "../ControlGroup/ControlGroup";
import { SettingsField } from "../SettingsField/SettingsField";
import { SettingsGroup } from "../SettingsGroup/SettingsGroup";

/** What few need, one press away: a section shows what everybody comes for, and the rest under this row. */
export const SettingsMore = ({
  id,
  title,
  description,
  children,
}: {
  children: ComponentChildren;
  description: string;
  id: string;
  title: string;
}) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <SettingsGroup>
        <SettingsField title={title} description={description} icon={open ? ChevronUp : ChevronDown}>
          <ControlGroup id={id}>
            <ChoiceOption id={id + ":open"} inline expanded={open} onSelect={() => setOpen(!open)}>
              {t(open ? "gear.less" : "gear.more")}
            </ChoiceOption>
          </ControlGroup>
        </SettingsField>
      </SettingsGroup>
      {open && children}
    </>
  );
};
