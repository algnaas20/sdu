import {
  Cast,
  Clapperboard,
  Feather,
  Gamepad2,
  Megaphone,
  Mic,
  MonitorSmartphone,
  Radio,
  Smartphone,
  Tv,
} from "lucide-preact";
import { useEffect } from "preact/hooks";

import type { SettingsSnapshot } from "../../contracts/preferences";
import { useStore } from "../../shared/hooks/useStore";
import { useTranslation } from "../../shared/i18n/useTranslation";
import {
  askLighten,
  choosePart,
  heavyParts,
  lightenState,
  lookAtParts,
  prepareTv,
  setUp,
} from "../../shared/lighten/lighten";
import { PART_IDS, PART_NAMES, type PartId } from "../../shared/lighten/parts";
import { tvSystem } from "../../shared/tvSystem";
import { ChoiceOption } from "../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../components/ControlGroup/ControlGroup";
import { SettingsField } from "../components/SettingsField/SettingsField";
import { SettingsGroup } from "../components/SettingsGroup/SettingsGroup";
import { SettingsMore } from "../components/SettingsMore/SettingsMore";
import { SettingsToggle } from "../components/SettingsToggle/SettingsToggle";
import { useSettingsEnvironment } from "../hooks/useSettingsEnvironment";

const ROWS = {
  ads: { focusKey: "part:ads", icon: Megaphone, hint: "parts.adsHint" },
  voice: { focusKey: "part:voice", icon: Mic, hint: "parts.voiceHint" },
  phone: { focusKey: "cast-phone", icon: Cast, hint: "sadu.castPhoneHint" },
  iphone: { focusKey: "cast-iphone", icon: Cast, hint: "sadu.castIphoneHint" },
  control: { focusKey: "part:control", icon: Smartphone, hint: "parts.controlHint" },
  extras: { focusKey: "part:extras", icon: Clapperboard, hint: "parts.extrasHint" },
  channels: { focusKey: "part:channels", icon: Radio, hint: "parts.channelsHint" },
  things: { focusKey: "part:things", icon: Tv, hint: "parts.thingsHint" },
  tvplus: { focusKey: "part:tvplus", icon: Clapperboard, hint: "parts.tvplusHint" },
  games: { focusKey: "part:games", icon: Gamepad2, hint: "parts.gamesHint" },
  computer: { focusKey: "part:computer", icon: MonitorSmartphone, hint: "parts.computerHint" },
} as const satisfies Record<PartId, unknown>;

const BUTTON = { done: "parts.now", later: "parts.setUp", unfinished: "parts.goOn" } as const;

/**
 * What the maker put on the TV beside what makes it a TV, off or on by name. SDU does it itself at the first start; here it is
 * done again when that did not come through, and here he gets back what he wants.
 */
export const LightenSettings = ({ active, settings }: { active: boolean; settings: SettingsSnapshot }) => {
  const { t } = useTranslation();
  const { settings: store } = useSettingsEnvironment();
  const { busy, failed, now } = useStore(lightenState);
  const { parts, permission } = tvSystem();
  useEffect(() => {
    // Once before he comes, so that the row is there with the others, and anew each time he does.
    if (parts && (active || !lightenState.getSnapshot().now)) {
      void lookAtParts();
    }
  }, [active, parts]);
  const there = PART_IDS.filter((id) => now?.[id] !== undefined);
  if (!parts || !there.length) {
    return null;
  }
  // Begun and not finished, put off until he comes here, or done: then only what is still on is left.
  const stage = setUp();
  const something = stage !== "done" || now?.ads === true || heavyParts(settings).length > 0;
  const off = there.filter((id) => now?.[id] === false).length;
  const status = () => {
    if (busy) {
      return t("sadu.castBusy");
    }
    if (failed) {
      return t(permission && !permission.allowed() ? "sadu.castNotAllowed" : "sadu.castFailed");
    }
    return t("parts.count", { all: there.length, off });
  };
  return (
    <>
      <SettingsGroup>
        <SettingsField title={t("parts.title")} description={t("parts.hint")} icon={Feather} status={status()}>
          <ControlGroup id="lighten">
            <ChoiceOption
              id="lighten:now"
              inline
              busy={busy}
              disabled={busy || !something}
              onSelect={() => (stage === "unfinished" ? void prepareTv(store) : askLighten())}
            >
              {t(BUTTON[stage])}
            </ChoiceOption>
          </ControlGroup>
        </SettingsField>
      </SettingsGroup>
      <SettingsMore id="lighten-parts" title={t("parts.choose")} description={t("parts.chooseHint")}>
        <SettingsGroup>
          {there.map((id) => {
            const { focusKey, hint, icon } = ROWS[id];
            const title = PART_NAMES[id];
            return (
              <SettingsField key={id} title={t(title)} description={t(hint)} icon={icon} on={now?.[id] === true}>
                <SettingsToggle
                  focusKey={focusKey}
                  label={t(title)}
                  checked={now?.[id] === true}
                  onChange={(on) => void choosePart(store, id, on)}
                />
              </SettingsField>
            );
          })}
        </SettingsGroup>
      </SettingsMore>
    </>
  );
};
