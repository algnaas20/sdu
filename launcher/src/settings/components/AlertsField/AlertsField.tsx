import { BellRing } from "lucide-preact";
import type { ComponentChildren } from "preact";

import type { InstalledApp } from "../../../contracts/launcher";
import { ALERTS, type Alerts } from "../../../shared/alerts";
import { tvSystem } from "../../../shared/tvSystem";
import type { SettingsServices } from "../../types";
import { ChoiceGroup } from "../ChoiceGroup";
import { SettingsField } from "../SettingsField/SettingsField";
import { SettingsGroup } from "../SettingsGroup/SettingsGroup";

import { QuietApps } from "./QuietApps";

const OPTIONS = ALERTS.map((where) => ({ value: where, labelKey: `alerts.${where}` as const }));
/** An app that can say nothing over the others (LG) has two answers: while it is open, or never. */
const OWN_PAGES = OPTIONS.filter(({ value }) => value === "home" || value === "off");

/** Where a notice may come up, and the apps he leaves out; the same row for the cameras and for the prayers. */
export const AlertsField = ({
  id,
  label,
  title,
  description,
  value,
  quiet,
  apps,
  active,
  describeApp,
  onSelect,
  onQuiet,
  children,
}: {
  active: boolean;
  apps: readonly InstalledApp[];
  /** More rows that belong to the same notice. */
  children?: ComponentChildren;
  describeApp: SettingsServices["describeApp"];
  description: string;
  id: string;
  /** Over the rows. */
  label?: string;
  onQuiet(quiet: Record<string, boolean>): void;
  onSelect(where: Alerts): void;
  quiet: Readonly<Record<string, boolean>>;
  title: string;
  value: Alerts;
}) => {
  const alone = tvSystem().ordinaryApp === true;
  return (
    <SettingsGroup label={label}>
      <SettingsField title={title} description={description} icon={BellRing} on={value !== "off"}>
        <ChoiceGroup<Alerts>
          id={id}
          label={title}
          value={alone && value !== "off" ? "home" : value}
          options={alone ? OWN_PAGES : OPTIONS}
          onSelect={onSelect}
        />
      </SettingsField>
      {!alone && value === "except" && (
        <QuietApps
          id={id + "-except"}
          apps={apps}
          active={active}
          describeApp={describeApp}
          quiet={quiet}
          onChange={(app, on) => onQuiet({ ...quiet, [app]: on })}
        />
      )}
      {children}
    </SettingsGroup>
  );
};
