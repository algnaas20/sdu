/**
 * Sadu offers three choices: Arabic, English, or the TV's language. "System" means Arabic when the TV's
 * first language is any Arabic (ar, ar-SA, ar_AE...), and English for every other language.
 */
export type SaduLanguage = "ar" | "en";

export const resolveSaduLanguage = (preference: unknown, systemLanguages: readonly string[]): SaduLanguage => {
  if (preference === "ar" || preference === "en") {
    return preference;
  }
  const first = systemLanguages.find((language) => language.trim()) ?? "";
  return /^ar(?:[-_]|$)/i.test(first.trim()) ? "ar" : "en";
};
