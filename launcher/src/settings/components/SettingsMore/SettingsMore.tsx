import type { LucideIcon } from "lucide-preact";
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
  icon,
  openLabel,
  status,
  children,
}: {
  children: ComponentChildren;
  description: string;
  icon?: LucideIcon;
  id: string;
  /** On the button that shows it. */
  openLabel?: string;
  status?: string;
  title: string;
}) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <SettingsGroup>
        <SettingsField
          title={title}
          description={description}
          icon={icon ?? (open ? ChevronUp : ChevronDown)}
          status={status}
        >
          <ControlGroup id={id}>
            <ChoiceOption id={id + ":open"} inline expanded={open} onSelect={() => setOpen(!open)}>
              {open ? t("gear.less") : (openLabel ?? t("gear.more"))}
            </ChoiceOption>
          </ControlGroup>
        </SettingsField>
      </SettingsGroup>
      {open && children}
    </>
  );
};
