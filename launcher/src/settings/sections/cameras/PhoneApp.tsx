import { ListChecks, Smartphone } from "lucide-preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";

import type { PhonePair } from "../../../shared/cameras/cameras";
import { phoneCode } from "../../../shared/cameras/phoneCode";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { QrCode } from "../../../shared/qr/QrCode";
import { tvSystem } from "../../../shared/tvSystem";
import { ChoiceGroup } from "../../components/ChoiceGroup";
import { ChoiceOption } from "../../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../../components/ControlGroup/ControlGroup";
import { SettingsField } from "../../components/SettingsField/SettingsField";

import styles from "./PhoneApp.module.css";
import { PhoneNumbers } from "./PhoneNumbers";

/** Hikvision's own app, from the shops of both kinds of phone. */
const SHOPS = {
  iphone: "https://apps.apple.com/sa/app/hik-connect-for-end-user/id1087803190",
  android: "https://play.google.com/store/apps/details?id=com.connect.enduser",
} as const;
type Phone = keyof typeof SHOPS;
const PHONES = [
  { value: "iphone", labelKey: "cameras.appIphone" },
  { value: "android", labelKey: "cameras.appAndroid" },
] as const;

const STEPS = [
  { name: "install", title: "cameras.pairInstall", text: "cameras.pairInstallText", next: "cameras.pairInstalled" },
  { name: "account", title: "cameras.pairAccount", text: "cameras.pairAccountText", next: "cameras.pairSigned" },
  { name: "recorder", title: "cameras.pairRecorder", text: "cameras.pairRecorderText", next: "cameras.pairLinked" },
  { name: "outside", title: "cameras.pairOutside", text: "cameras.pairOutsideText", next: "cameras.pairDone" },
] as const;

const ANNOUNCES_MS = 5000;

type Turning = "busy" | "idle" | "refused";

/**
 * The cameras on his phone away from home, one step after the other: everything the app asks for stands here to be scanned
 * or typed, and nothing has to be looked up on the recorder or a computer.
 */
export const PhoneApp = ({
  seen,
  onDone,
  onTurned,
}: {
  onDone(): void;
  /** The recorder was opened to the app: what it says of itself is another now. */
  onTurned(): void;
  seen: number;
}) => {
  const { t } = useTranslation();
  const [at, setAt] = useState(0);
  const [phone, setPhone] = useState<Phone>("iphone");
  /** Null when no answer came, undefined while it is asked. The word in it is here only as long as its step is. */
  const [pair, setPair] = useState<PhonePair | null>();
  const [turning, setTurning] = useState<Turning>("idle");
  const [asked, setAsked] = useState(0);
  const way = useRef<HTMLDivElement>(null);
  const step = STEPS[at];
  const linking = step.name === "recorder";

  useEffect(() => {
    if (!linking) {
      return;
    }
    let here = true;
    void tvSystem()
      .cameras?.pair()
      .then((answer) => {
        if (here) {
          setPair(answer ?? null);
        }
      });
    return () => {
      here = false;
      setPair(undefined);
    };
  }, [linking, asked]);
  // Opened a moment ago it still has to announce itself outside; until then it is asked again.
  useEffect(() => {
    if (!linking || !pair?.on || pair.online) {
      return;
    }
    let here = true;
    const timer = setTimeout(() => {
      void tvSystem()
        .cameras?.pair()
        .then((answer) => {
          if (here && answer) {
            setPair(answer);
          }
        });
    }, ANNOUNCES_MS);
    return () => {
      here = false;
      clearTimeout(timer);
    };
  }, [linking, pair]);
  // Nothing in it can be stood on, so no arrow would ever bring all of it up.
  useLayoutEffect(() => way.current?.scrollIntoView({ block: "nearest" }), [at, pair, phone]);

  const turnOn = async () => {
    setTurning("busy");
    const taken = await tvSystem().cameras?.pairOn();
    setTurning(taken ? "idle" : "refused");
    setAsked((before) => before + 1);
    onTurned();
  };
  const ready = !linking || pair?.on === true;
  const link = linking && pair?.on && pair.serial ? phoneCode(pair, pair.serial) : "";
  const code = step.name === "install" ? SHOPS[phone] : link;
  const said = () => {
    if (!linking || pair?.on) {
      return t(linking && !code ? "cameras.pairNoNumber" : step.text, { count: seen });
    }
    if (!pair) {
      return t(pair === undefined ? "cameras.asking" : "cameras.noAnswer");
    }
    return t(turning === "refused" ? "cameras.motionRefused" : "cameras.pairOff");
  };
  const next = () => {
    if (at === STEPS.length - 1) {
      onDone();
    } else {
      setAt(at + 1);
    }
  };
  return (
    <div ref={way}>
      {step.name === "install" && (
        <SettingsField title={t("cameras.pairPhone")} icon={Smartphone}>
          <ChoiceGroup<Phone>
            id="phone-kind"
            label={t("cameras.pairPhone")}
            value={phone}
            options={PHONES}
            onSelect={setPhone}
          />
        </SettingsField>
      )}
      <div class={styles.way} aria-live="polite">
        {code && (
          <div class={styles.code}>
            <QrCode text={code} label={t(step.title)} />
          </div>
        )}
        <div class={styles.words}>
          <strong>{t(step.title)}</strong>
          <p>{said()}</p>
          {linking && pair?.on && <PhoneNumbers pair={pair} />}
        </div>
      </div>
      <SettingsField title={t("cameras.pairStep", { at: at + 1, all: STEPS.length })} icon={ListChecks}>
        <ControlGroup id="phone-step">
          {ready ? (
            <ChoiceOption id="phone:next" inline onSelect={next}>
              {t(step.next)}
            </ChoiceOption>
          ) : (
            <ChoiceOption
              id="phone:next"
              inline
              busy={turning === "busy" || pair === undefined}
              disabled={turning === "busy" || pair === undefined}
              onSelect={() => {
                if (pair) {
                  void turnOn();
                } else {
                  setPair(undefined);
                  setAsked(asked + 1);
                }
              }}
            >
              {t(pair ? "cameras.pairTurn" : "cameras.lookAgain")}
            </ChoiceOption>
          )}
          {at > 0 && (
            <ChoiceOption id="phone:back" inline onSelect={() => setAt(at - 1)}>
              {t("cameras.pairBack")}
            </ChoiceOption>
          )}
        </ControlGroup>
      </SettingsField>
    </div>
  );
};
