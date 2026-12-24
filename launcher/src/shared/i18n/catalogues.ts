import ar from "./ar.json";
import en from "./en.json";

export type MessageKey = keyof typeof en;

const arabic = { name: "العربية", messages: ar, direction: "rtl" as const };
const english = { name: "English", messages: en };

export const catalogues: Readonly<
  Record<string, { name: string; messages: Partial<Record<MessageKey, string>>; direction?: "rtl" }>
> = {
  ar: arabic,
  en: english,
};
export const fallbackLanguage = "en";
