import type { PhonePair } from "../../../shared/cameras/cameras";
import { useTranslation } from "../../../shared/i18n/useTranslation";

import styles from "./PhoneApp.module.css";

/** What the app may ask for while it takes the recorder in, large enough to be typed from the sofa. */
export const PhoneNumbers = ({ pair: { code, online, serial } }: { pair: PhonePair }) => {
  const { t } = useTranslation();
  const rows = [
    { label: "cameras.pairCode", value: code },
    { label: "cameras.pairNumber", value: serial },
  ] as const;
  return (
    <>
      <dl class={styles.numbers}>
        {rows.map(
          ({ label, value }) =>
            value && (
              <div key={label}>
                <dt>{t(label)}</dt>
                <dd dir="ltr">{value}</dd>
              </div>
            ),
        )}
      </dl>
      {!code && <p>{t("cameras.pairNoCode")}</p>}
      {!online && <p>{t("cameras.pairWaiting")}</p>}
      <p class={styles.note}>{t("cameras.pairOther")}</p>
      <p class={styles.note}>{t("cameras.appSecret")}</p>
    </>
  );
};
