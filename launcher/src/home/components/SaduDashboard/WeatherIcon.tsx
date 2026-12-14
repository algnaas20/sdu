import { Cloud, CloudFog, CloudLightning, CloudRain, Moon, Sun } from "lucide-preact";

import { Icon } from "../../../shared/icons/Icon/Icon";

import { saduLanguage, WEATHER_WORDS } from "./saduLanguage";

const word = (key: keyof typeof WEATHER_WORDS) => WEATHER_WORDS[key][saduLanguage()];

export const describeWeather = (code: number | undefined) => {
  if (code === undefined) {
    return word("pending");
  }
  if (code <= 1) {
    return word("clear");
  }
  if (code <= 3) {
    return word("cloudy");
  }
  if (code <= 48) {
    return word("fog");
  }
  if (code >= 95) {
    return word("storm");
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return word("snow");
  }
  return word("rain");
};

export const WeatherIcon = ({ code, day }: { code?: number; day?: boolean }) => {
  if (code === undefined) {
    return <Icon icon={Cloud} />;
  }
  if (code <= 1) {
    return <Icon icon={day === false ? Moon : Sun} />;
  }
  if (code <= 3) {
    return <Icon icon={Cloud} />;
  }
  if (code <= 48) {
    return <Icon icon={CloudFog} />;
  }
  if (code >= 95) {
    return <Icon icon={CloudLightning} />;
  }
  return <Icon icon={CloudRain} />;
};
