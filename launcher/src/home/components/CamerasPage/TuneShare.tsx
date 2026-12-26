import { useTranslation } from "../../../shared/i18n/useTranslation";

import styles from "./CamerasPage.module.css";
import type { TuneValue } from "./tuneRows";

/** What a setting stands on: a word, or a share with its line. */
export const TuneShare = ({ value }: { value: TuneValue }) => {
  const { t } = useTranslation();
  if ("percent" in value) {
    return (
      <>
        <span class={styles.share}>
          <i style={{ width: value.percent + "%" }} />
        </span>
        <b>
          <bdi>{value.percent}</bdi>
        </b>
      </>
    );
  }
  return <b>{"key" in value ? t(value.key) : <bdi>{value.text}</bdi>}</b>;
};
