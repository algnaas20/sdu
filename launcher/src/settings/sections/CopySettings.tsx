import { Copy } from "lucide-preact";
import { useEffect, useState } from "preact/hooks";

import type { SettingsPreferences } from "../../contracts/preferences";
import { rowWith } from "../../home/saduApps";
import { useCameras } from "../../shared/cameras/useCameras";
import {
  keepSettings,
  packSettings,
  readCode,
  type TvFamily,
  unpackSettings,
} from "../../shared/copySettings/copySettings";
import { useTranslation } from "../../shared/i18n/useTranslation";
import { OWN_TILES, ownTileIds } from "../../shared/ownTiles/ownTiles";
import { tvSystem } from "../../shared/tvSystem";
import { ChoiceOption } from "../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../components/ControlGroup/ControlGroup";
import { SettingsField } from "../components/SettingsField/SettingsField";
import { SettingsGroup } from "../components/SettingsGroup/SettingsGroup";
import { SettingsTextInput } from "../components/SettingsTextInput/SettingsTextInput";
import { useSettingsEnvironment } from "../hooks/useSettingsEnvironment";

import styles from "./CopySettings.module.css";

const CODE_MAX = 9;
type Way = "copied" | "give" | "missing" | "take";

/** One TV set as he likes it, and the others take it from there: a short code on the one is written on the other. */
export const CopySettings = ({ active, rowCount }: { active: boolean; rowCount: number }) => {
  const { t } = useTranslation();
  const { navigation, settings: store } = useSettingsEnvironment();
  const { copy, samsungFeatures } = tvSystem();
  const { old, status: service } = useCameras();
  /** Its service is still the one of before the update and knows nothing of this (FinishUpdate says what to do). */
  const waits = samsungFeatures && (old === true || service === "restart");
  const [way, setWay] = useState<Way>();
  /** Undefined until the TV has answered, empty when it could open no door. */
  const [code, setCode] = useState<string>();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [before, setBefore] = useState<Partial<SettingsPreferences>>();
  const family: TvFamily = samsungFeatures ? "samsung" : "android";
  const giving = way === "give" && active;
  useEffect(() => {
    if (!giving || !copy) {
      return;
    }
    let here = true;
    void copy.give(packSettings(store.getSnapshot(), family)).then((next) => here && setCode(next));
    return () => {
      here = false;
      setCode(undefined);
      copy.stop();
    };
  }, [copy, family, giving, store]);
  if (!copy) {
    return null;
  }
  const take = async () => {
    setBusy(true);
    const said = await copy.take(typed);
    setBusy(false);
    const patch = said && unpackSettings(said, family);
    if (!patch) {
      setWay("missing");
      return;
    }
    setBefore(keepSettings(store.getSnapshot()));
    store.update(patch);
    if (!patch.home) {
      // Another maker's row stayed there: the buttons that came along are placed in this one.
      const wanted: readonly string[] = ownTileIds(store.getSnapshot());
      let used = rowCount;
      OWN_TILES.forEach((id) => {
        const before = store.getSnapshot();
        const row = rowWith(before, id, wanted.includes(id), used);
        used += (row.home ?? before.home).length - before.home.length;
        store.update(row);
      });
    }
    setTyped("");
    setWay("copied");
  };
  const status = { copied: "copy.done", give: undefined, missing: "copy.missing", take: undefined } as const;
  const said = way && status[way];
  return (
    <SettingsGroup>
      <SettingsField
        title={t("copy.title")}
        description={t("copy.hint")}
        icon={Copy}
        status={waits ? t("copy.waits") : said && t(said)}
      >
        <ControlGroup id="copy-settings">
          <ChoiceOption
            id="copy-settings:give"
            inline
            disabled={waits}
            expanded={way === "give"}
            onSelect={() => setWay(way === "give" ? undefined : "give")}
          >
            {t(way === "give" ? "cameras.cancel" : "copy.give")}
          </ChoiceOption>
          <ChoiceOption
            id="copy-settings:take"
            inline
            disabled={waits}
            expanded={way === "take" || way === "missing"}
            onSelect={() => setWay(way === "take" || way === "missing" ? undefined : "take")}
          >
            {t(way === "take" || way === "missing" ? "cameras.cancel" : "copy.take")}
          </ChoiceOption>
          {before && (
            <ChoiceOption
              id="copy-settings:back"
              inline
              onSelect={() => {
                store.update(before);
                setBefore(undefined);
                setWay(undefined);
              }}
            >
              {t("copy.back")}
            </ChoiceOption>
          )}
        </ControlGroup>
      </SettingsField>
      {way === "give" && (
        <div class={styles.give}>
          <strong>
            <bdi dir="ltr">{code || (code === undefined ? "· · ·" : "—")}</bdi>
          </strong>
          <p>{t(code === "" ? "copy.none" : "copy.giveHow")}</p>
        </div>
      )}
      {(way === "take" || way === "missing") && (
        <div class={styles.take}>
          <SettingsTextInput
            focusKey="copy-code"
            autoFocus={way === "take"}
            label={t("copy.code")}
            placeholder={t("copy.code")}
            maxLength={CODE_MAX}
            value={typed}
            onCommit={setTyped}
            onValueChange={setTyped}
            onSubmit={() => navigation.select("copy-settings:go")}
          />
          <ControlGroup id="copy-take" loose>
            <ChoiceOption
              id="copy-settings:go"
              inline
              busy={busy}
              disabled={busy || !readCode(typed)}
              onSelect={() => void take()}
            >
              {t("copy.go")}
            </ChoiceOption>
          </ControlGroup>
        </div>
      )}
    </SettingsGroup>
  );
};
