import { useTranslation } from "../../../shared/i18n/useTranslation";
import { QrCode } from "../../../shared/qr/QrCode";

import styles from "./CameraSettings.module.css";

/** The code his phone reads; it leads to a page of this TV and carries the key what he types is locked with. */
export const PhoneLink = ({ url }: { url: string | undefined }) => {
  const { t } = useTranslation();
  return (
    <div class={styles.phone}>
      <div class={styles.code}>{url && <QrCode text={url} label={t("cameras.phoneTitle")} />}</div>
      <div>
        <strong>{t("cameras.phoneTitle")}</strong>
        <p>{t("cameras.phoneText")}</p>
      </div>
    </div>
  );
};
