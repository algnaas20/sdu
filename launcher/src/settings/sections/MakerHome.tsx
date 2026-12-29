import { House } from "lucide-preact";

import { pauseSamsungHomeCleanup } from "../../platform/tizen/saduSystem";
import { useTranslation } from "../../shared/i18n/useTranslation";
import { tvSystem } from "../../shared/tvSystem";
import { ChoiceOption } from "../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../components/ControlGroup/ControlGroup";
import { SettingsField } from "../components/SettingsField/SettingsField";
import { SettingsGroup } from "../components/SettingsGroup/SettingsGroup";
import type { SettingsActions } from "../types";

/**
 * The way to the maker's own Home. It stood in the header of ours, where nobody needed it every day. SDU first stops closing
 * what it leads to.
 */
export const MakerHome = ({ actions }: { actions: SettingsActions }) => {
  const { t } = useTranslation();
  return (
    <SettingsGroup>
      <SettingsField title={t("common.samsungHome")} description={t(tvSystem().ordinaryApp ? "gear.makerHintApp" : "gear.makerHint")} icon={House}>
        <ControlGroup id="maker-home">
          <ChoiceOption
            id="maker-home:open"
            inline
            onSelect={() => void pauseSamsungHomeCleanup().then(actions.useSamsungHome)}
          >
            {t("gear.makerOpen")}
          </ChoiceOption>
        </ControlGroup>
      </SettingsField>
    </SettingsGroup>
  );
};
