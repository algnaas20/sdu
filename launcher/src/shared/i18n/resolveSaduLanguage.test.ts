import { describe, expect, it } from "vitest";

import { resolveSaduLanguage } from "./resolveSaduLanguage";

describe("Sadu language", () => {
  it("keeps an explicit Arabic or English choice whatever the TV says", () => {
    expect(resolveSaduLanguage("ar", ["en-US"])).toBe("ar");
    expect(resolveSaduLanguage("en", ["ar-SA"])).toBe("en");
  });

  it("follows the TV: any Arabic is Arabic, everything else is English", () => {
    expect(resolveSaduLanguage("auto", ["ar-SA", "en"])).toBe("ar");
    expect(resolveSaduLanguage("auto", ["ar_AE"])).toBe("ar");
    expect(resolveSaduLanguage("auto", ["ar"])).toBe("ar");
    expect(resolveSaduLanguage("auto", ["fr-FR", "ar"])).toBe("en");
    expect(resolveSaduLanguage("auto", ["arn-CL"])).toBe("en");
    expect(resolveSaduLanguage("de", [""])).toBe("en");
  });

  it("lets a stored language that is no longer offered follow the TV", () => {
    for (const language of ["de", "de-CH", "fr", "gsw", "it", "pt-BR", "ru"]) {
      expect(resolveSaduLanguage(language, ["ar-SA"])).toBe("ar");
      expect(resolveSaduLanguage(language, ["en-US"])).toBe("en");
      expect(resolveSaduLanguage(language, [language])).toBe("en");
    }
  });
});
