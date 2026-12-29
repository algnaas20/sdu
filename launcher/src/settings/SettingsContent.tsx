import { memo } from "preact/compat";

import { saduAppOrder } from "../home/saduApps";
import { useStore } from "../shared/hooks/useStore";
import { useTranslation } from "../shared/i18n/useTranslation";
import { tvSystem } from "../shared/tvSystem";

import { SettingsGroup } from "./components/SettingsGroup/SettingsGroup";
import { SettingsMore } from "./components/SettingsMore/SettingsMore";
import { SettingsNavigation } from "./components/SettingsNavigation";
import { useSettingsEnvironment } from "./hooks/useSettingsEnvironment";
import { SettingsDrawer } from "./layout/SettingsDrawer/SettingsDrawer";
import { AboutSettings } from "./sections/AboutSettings/AboutSettings";
import { AppearanceSettings } from "./sections/AppearanceSettings";
import { HomeAppsSettings } from "./sections/apps/HomeAppsSettings/HomeAppsSettings";
import { CopySettings } from "./sections/CopySettings";
import { FinishUpdate } from "./sections/FinishUpdate";
import { HomeSettings } from "./sections/HomeSettings";
import { IdlePermission } from "./sections/IdlePermission";
import { IdleSettings } from "./sections/IdleSettings";
import { DockInputs } from "./sections/inputs/DockInputs";
import { InputSettings } from "./sections/inputs/InputSettings";
import { LanguageSettings } from "./sections/LanguageSettings";
import { LightenSettings } from "./sections/LightenSettings";
import { MakerHome } from "./sections/MakerHome";
import { RemoteSettings } from "./sections/RemoteSettings";
import { SystemSettings } from "./sections/SystemSettings";

// Memoised: opening re-renders the root, and the first frame of the drop must not re-render every form.
export const SettingsContent = memo(({ active }: { active: boolean }) => {
  const { settings: store, inventory, services, actions } = useSettingsEnvironment();
  const { t } = useTranslation();
  const settings = useStore(store);
  const dock = services.dockSelection?.() ?? { apps: saduAppOrder(settings), ports: [] };
  const slotsUsed = dock.apps.length + dock.ports.length;
  const { apps, inputs, continueSources, continueMessage } = useStore(inventory);
  const layout = {
    apps,
    inputs,
    continueSources,
    continueMessage,
    continueEnabled: false,
    animated: false,
    weatherEnabled: settings.showWeather,
    timeEnabled: settings.showTime,
    matchesEnabled: settings.saduShowMatches,
    dateEnabled: settings.showDate,
    hdmiExceptionsEnabled: settings.hideDisconnectedHdmi,
  };
  return (
    <>
      <SettingsDrawer
        active={active}
        panes={{
          home: (live) => (
            <HomeSettings
              settings={settings}
              actions={actions}
              active={live}
              rowCount={slotsUsed}
              row={
                <>
                  <DockInputs
                    settings={settings}
                    actions={actions}
                    inputs={inputs}
                    selectedPorts={dock.ports}
                    slotsUsed={slotsUsed}
                  />
                  <HomeAppsSettings
                    home={dock.apps}
                    slotsUsed={slotsUsed}
                    apps={apps}
                    actions={actions}
                    active={live}
                    describeApp={services.describeApp}
                    fireplaceId={services.config.FIREPLACE_ID}
                  />
                </>
              }
            />
          ),
          look: () => <AppearanceSettings settings={settings} actions={actions} />,
          idle: () => <IdleSettings settings={settings} actions={actions} />,
          system: (live) => (
            <>
              <AboutSettings active={live} />
              <FinishUpdate />
              {/* Android lets SDU hear the remote's keys over other apps only once the owner has allowed it. */}
              {tvSystem().configureRemote && !tvSystem().samsungFeatures && (
                <IdlePermission titleKey="sadu.keysAllow" />
              )}
              <LightenSettings settings={settings} active={live} />
              <CopySettings active={live} rowCount={slotsUsed} />
              <MakerHome actions={actions} />
              <SettingsMore id="gear-advanced" title={t("gear.advanced")} description={t("gear.advancedHint")}>
                <RemoteSettings settings={settings} />
                <InputSettings settings={settings} actions={actions} inputs={inputs} />
                <SystemSettings settings={settings} actions={actions} active={live} />
                <SettingsGroup>
                  <LanguageSettings language={settings.language} />
                </SettingsGroup>
              </SettingsMore>
            </>
          ),
        }}
      />
      <SettingsNavigation active={active} layout={layout} />
    </>
  );
});
