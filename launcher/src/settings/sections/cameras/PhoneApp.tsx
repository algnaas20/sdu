import { useLayoutEffect, useRef } from "preact/hooks";

import type { RecorderAbout } from "../../../shared/cameras/cameras";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { QrCode } from "../../../shared/qr/QrCode";

import styles from "./PhoneApp.module.css";

/** Hikvision's own app, from the shops of both kinds of phone. */
const SHOPS = [
  { name: "cameras.appAndroid", address: "https://play.google.com/store/apps/details?id=com.connect.enduser" },
  { name: "cameras.appIphone", address: "https://apps.apple.com/sa/app/hik-connect-for-end-user/id1087803190" },
] as const;

const stateOf = (app: RecorderAbout["app"]) => {
  if (!app) {
    return "cameras.appUnknown";
  }
  if (!app.on) {
    return "cameras.appOff";
  }
  return app.online ? "cameras.appOnline" : "cameras.appWaiting";
};

/** How to see the cameras on the phone away from home: the app, and the steps on the recorder, one after the other. */
export const PhoneApp = ({ about, seen }: { about: RecorderAbout | undefined; seen: number }) => {
  const { t } = useTranslation();
  const serial = about?.serial;
  const way = useRef<HTMLDivElement>(null);
  // Nothing in it can be stood on, so no arrow would ever bring its last lines up.
  useLayoutEffect(() => way.current?.scrollIntoView({ block: "end" }), []);
  return (
    <div ref={way} class={styles.way}>
      <div class={styles.codes}>
        {SHOPS.map(({ name, address }) => (
          <figure key={name}>
            <QrCode text={address} label={t(name)} />
            <figcaption>{t(name)}</figcaption>
          </figure>
        ))}
      </div>
      <ol class={styles.steps}>
        <li>{t("cameras.appStep1")}</li>
        <li>{t("cameras.appStep2")}</li>
        <li>
          {t("cameras.appStep3")} <b>{t(stateOf(about?.app))}</b>
        </li>
        <li>
          {t("cameras.appStep4")} {serial && t("cameras.appSerial", { serial })}
        </li>
        <li>{t("cameras.appStep5", { count: seen })}</li>
      </ol>
      <p class={styles.note}>{t("cameras.appSecret")}</p>
    </div>
  );
};
