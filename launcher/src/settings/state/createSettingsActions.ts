import type { SettingsStore, SettingsValues } from "../../contracts/preferences";
import { SADU_HOME_LIMIT, saduAppOrder } from "../../home/saduApps";
import { DEFAULT_SETTINGS } from "../../services/preferences/defaults";
import { SADU_TEAMS_MAX } from "../../services/preferences/normalizeSettings";
import type { SettingsActions, SettingsServices } from "../types";

const SUGGESTED_TEAMS = [
  { id: 929, ar: "الهلال", en: "Al Hilal" },
  { id: 817, ar: "النصر", en: "Al Nassr" },
  { id: 655, ar: "السعودية", en: "Saudi Arabia" },
  { id: 2276, ar: "الاتحاد", en: "Al Ittihad" },
];

export const createSettingsActions = (
  settings: SettingsStore,
  services: SettingsServices,
  transaction: (action: () => void) => void,
): SettingsActions => {
  const commit = (patch: Partial<SettingsValues>, after?: () => void) =>
    transaction(() => {
      settings.update(patch);
      after?.();
    });
  const selection = () =>
    services.dockSelection?.() ?? { apps: saduAppOrder(settings.getSnapshot()).slice(0, SADU_HOME_LIMIT), ports: [] };
  return {
    setSaduAppProfilesEnabled: (saduAppProfilesEnabled) => commit({ saduAppProfilesEnabled }),
    setSaduCity: (saduCity) => commit({ saduCity }),
    setSaduShowMatches: (saduShowMatches) => commit({ saduShowMatches }),
    setSaduShowPrayer: (saduShowPrayer) => commit({ saduShowPrayer }),
    setSaduTeam(slot, team) {
      const next = settings.getSnapshot().saduTeams.slice();
      next[slot] = team;
      commit({ saduTeams: next });
    },
    setSaduTeamCount(count) {
      const chosen = settings.getSnapshot().saduTeams;
      const more = SUGGESTED_TEAMS.filter((team) => !chosen.some((entry) => entry.id === team.id));
      commit({ saduTeams: [...chosen, ...more].slice(0, Math.max(1, Math.min(SADU_TEAMS_MAX, count))) });
    },
    setSaduIdleEnabled: (saduIdleEnabled) => commit({ saduIdleEnabled }),
    setSaduIdleMinutes: (saduIdleMinutes) => commit({ saduIdleMinutes }),
    setPerformanceMode: (performanceMode) => commit({ performanceMode }),
    setContinueWatching: (continueWatching) => commit({ continueWatching }),
    setContinueWatchingCoverArt: (continueWatchingCoverArt) => commit({ continueWatchingCoverArt }),
    setContinueWatchingHeadingVisible: (showContinueWatchingHeading) => commit({ showContinueWatchingHeading }),
    toggleContinueApp(id) {
      const selected = settings.getSnapshot().continueWatchingApps;
      commit({
        continueWatchingApps: selected.includes(id) ? selected.filter((app) => app !== id) : [...selected, id],
      });
    },
    setWeatherVisible: (showWeather) => commit({ showWeather }),
    setLocationVisible: (weatherShowLocation) => commit({ weatherShowLocation }),
    setTempUnit: (tempUnit) => commit({ tempUnit }),
    setClockLayout: (layout) =>
      commit(
        layout === "classic" ? { clockLayout: "classic" } : { clockLayout: "custom", aeroClockStyle: layout },
        services.applyClock,
      ),
    setClockPosition: (clockPosition) => commit({ clockPosition }),
    setDateFormat: (dateFormat) => commit({ dateFormat }, services.applyClock),
    setDateVisible(showDate) {
      const { dateFormat } = settings.getSnapshot();
      commit(
        { showDate, dateFormat: showDate && dateFormat === "none" ? DEFAULT_SETTINGS.dateFormat : dateFormat },
        services.applyClock,
      );
    },
    setNumerals: (numerals) => commit({ numerals }, services.applyClock),
    setNetworkVisible: (showNetwork) => commit({ showNetwork }),
    setInputsHeadingVisible: (showInputsHeading) => commit({ showInputsHeading }),
    setLiveTvVisible: (showLiveTv) => commit({ showLiveTv }),
    setHomeCardColumns: (homeCardColumns) => commit({ homeCardColumns }, services.applyCardSize),
    setHomeAppLayout: (homeAppLayout) => commit({ homeAppLayout }, services.applyCardSize),
    setHomeLayout: (homeLayout) => commit({ homeLayout }),
    setHdmiVisibility: (hideDisconnectedHdmi) => commit({ hideDisconnectedHdmi }),
    setSaduSourcePin(port, pinned) {
      const current = selection();
      if (pinned && !current.ports.includes(port) && current.apps.length + current.ports.length >= SADU_HOME_LIMIT) {
        return;
      }
      commit({ saduSourcePins: { ...settings.getSnapshot().saduSourcePins, [port]: pinned } });
    },
    setHdmiKeepVisible: (port, keep) =>
      commit({ hdmiKeepVisible: { ...settings.getSnapshot().hdmiKeepVisible, [port]: keep } }),
    setTimeFormat: (format) =>
      commit(format === "none" ? { showTime: false } : { showTime: true, timeFormat: format }, services.applyClock),
    setTimeVisible: (showTime) => commit({ showTime }, services.applyClock),
    setTimeZone: (timeZone) => commit({ timeZone }, services.applyClock),
    setLocation: (weatherLocation) => commit({ weatherLocation }),
    saveInputName(port, value) {
      if ((settings.getSnapshot().inputNames[port] || "") === value) {
        return;
      }
      const { [port]: previousName, ...otherNames } = settings.getSnapshot().inputNames;
      const inputNames = value ? { ...otherNames, [port]: value } : otherNames;
      commit({ inputNames });
    },
    toggleApp(id) {
      const current = selection();
      const home = current.apps;
      if (!home.includes(id) && home.length + current.ports.length >= SADU_HOME_LIMIT) {
        return;
      }
      commit({
        saduDockCustomized: true,
        home: home.includes(id) ? home.filter((item) => item !== id) : [...home, id],
      });
    },
    openStore: services.openStore,
    useSamsungHome: services.useSamsungHome,
  };
};
