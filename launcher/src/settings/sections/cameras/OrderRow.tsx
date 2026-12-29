import { ArrowLeftRight } from "lucide-preact";

import { type Camera, cameraName } from "../../../shared/cameras/cameras";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { ChoiceOption } from "../../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../../components/ControlGroup/ControlGroup";
import { SettingsField } from "../../components/SettingsField/SettingsField";

/** Which camera stands where, from the right to the left: two change places, of more he presses the one that comes first. */
export const OrderRow = ({
  cameras,
  names,
  onOrder,
}: {
  /** As they stand now. */
  cameras: readonly Camera[];
  names: Readonly<Record<string, string>>;
  onOrder(channels: readonly number[]): void;
}) => {
  const { t } = useTranslation();
  const channels = cameras.map((camera) => camera.channel);
  const first = (channel: number) => onOrder([channel, ...channels.filter((other) => other !== channel)]);
  return (
    <SettingsField
      title={t("cameras.order")}
      description={t(cameras.length > 2 ? "cameras.orderFirst" : "cameras.orderHint")}
      icon={ArrowLeftRight}
      status={t("cameras.orderNow", {
        names: cameras.map((camera) => cameraName(camera, names)).join(t("sadu.listComma")),
      })}
    >
      <ControlGroup id="cameras-order" label={t("cameras.order")}>
        {cameras.length > 2 ? (
          cameras.map((camera) => (
            <ChoiceOption
              key={camera.channel}
              id={"cameras-order:" + camera.channel}
              inline
              onSelect={() => first(camera.channel)}
            >
              {cameraName(camera, names)}
            </ChoiceOption>
          ))
        ) : (
          <ChoiceOption id="cameras-order:swap" inline onSelect={() => first(channels[1])}>
            {t("cameras.swap")}
          </ChoiceOption>
        )}
      </ControlGroup>
    </SettingsField>
  );
};
