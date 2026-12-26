import { memo } from "preact/compat";

import { saduAppOrder } from "../home/saduApps";
import { useStore } from "../shared/hooks/useStore";

import { SettingsNavigation } from "./components/SettingsNavigation";
import { useSettingsEnvironment } from "./hooks/useSettingsEnvironment";
import { SettingsDrawer } from "./layout/SettingsDrawer/SettingsDrawer";
import { AboutSettings } from "./sections/AboutSettings/AboutSettings";
import { AppearanceSettings } from "./sections/AppearanceSettings";
import { HomeAppsSettings } from "./sections/apps/HomeAppsSettings/HomeAppsSettings";
import { CameraSettings } from "./sections/cameras/CameraSettings";
import { IdleSettings } from "./sections/IdleSettings";
import { CastingSettings } from "./sections/inputs/CastingSettings";
import { InputSettings } from "./sections/inputs/InputSettings";
import { MatchSettings } from "./sections/MatchSettings";
import { PrayerSettings } from "./sections/PrayerSettings";
import { RemoteSettings } from "./sections/RemoteSettings";
import { SystemSettings } from "./sections/SystemSettings";

// Memoised: opening re-renders the root, and the first frame of the drop must not re-render every form.
export const SettingsContent = memo(({ active }: { active: boolean }) => {
  const { settings: store, inventory, services, actions } = useSettingsEnvironment();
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
          appearance: () => <AppearanceSettings settings={settings} actions={actions} />,
          prayer: (live) => (
            <PrayerSettings
              settings={settings}
              actions={actions}
              active={live}
              apps={apps}
              describeApp={services.describeApp}
            />
          ),
          matches: (live) => <MatchSettings settings={settings} actions={actions} active={live} />,
          remote: () => <RemoteSettings settings={settings} />,
          apps: (live) => (
            <HomeAppsSettings
              home={dock.apps}
              slotsUsed={slotsUsed}
              apps={apps}
              actions={actions}
              active={live}
              describeApp={services.describeApp}
              fireplaceId={services.config.FIREPLACE_ID}
            />
          ),
          system: (live) => <SystemSettings settings={settings} actions={actions} active={live} />,
          about: (live) => <AboutSettings active={live} />,
          cameras: (live) => (
            <CameraSettings settings={settings} active={live} apps={apps} describeApp={services.describeApp} />
          ),
          idle: () => <IdleSettings settings={settings} actions={actions} />,
          sources: (live) => (
            <>
              <InputSettings
                settings={settings}
                actions={actions}
                inputs={inputs}
                selectedPorts={dock.ports}
                slotsUsed={slotsUsed}
              />
              <CastingSettings active={live} />
            </>
          ),
        }}
      />
      <SettingsNavigation active={active} layout={layout} />
    </>
  );
});
