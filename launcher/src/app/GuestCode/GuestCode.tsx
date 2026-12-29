import type { Translate } from "../../shared/i18n/createTranslations";
import { wifiCode } from "../../shared/ownTiles/wifiCode";
import { QrCode } from "../../shared/qr/QrCode";
import { GlassSurface } from "../../shared/turaif/GlassSurface/GlassSurface";
import frame from "../Question/Question.module.css";

import styles from "./GuestCode.module.css";

/** The network for guests: a code for the camera of a phone, and the same in words for one that reads none. */
export const GuestCode = ({
  name,
  onClose,
  password,
  translate: t,
}: {
  name: string;
  onClose: () => void;
  password: string;
  translate: Translate;
}) => (
  <div class={frame.frame} onClick={onClose}>
    <div
      class={frame.card}
      role="dialog"
      aria-modal="true"
      aria-labelledby="guest-code"
      tabIndex={-1}
      data-guest-code=""
    >
      <GlassSurface depth={0.16} />
      <h2 id="guest-code" class={frame.title}>
        {t("guests.title")}
      </h2>
      <div class={styles.rows}>
        <div class={styles.code}>
          <QrCode text={wifiCode(name, password)} label={t("guests.title")} />
        </div>
        <div class={styles.words}>
          <p>{t("guests.how")}</p>
          <dl>
            <dt>{t("guests.name")}</dt>
            <dd>
              <bdi>{name}</bdi>
            </dd>
            {password ? <dt>{t("guests.password")}</dt> : null}
            {password ? (
              <dd dir="ltr">
                <bdi>{password}</bdi>
              </dd>
            ) : null}
          </dl>
        </div>
      </div>
      <p class={frame.later}>{t("guests.close")}</p>
    </div>
  </div>
);
