import type { Resource } from "i18next";
import { createInstance } from "i18next";

import { FIXED_NAMES } from "../fixedNames";
import type { Store } from "../state/createStore";
import { createStore } from "../state/createStore";
import { tvTextVariables } from "../tvSystem";

import type { MessageKey } from "./catalogues";
import { catalogues, fallbackLanguage } from "./catalogues";

export type Translate = (key: MessageKey, values?: Readonly<Record<string, string | number>>) => string;

interface TranslationSnapshot {
  readonly language: string;
  readonly t: Translate;
}

export type Translations = Store<TranslationSnapshot>;

export const createTranslations = (initialLanguage: string) => {
  const engine = createInstance();
  const resources: Resource = {};
  for (const [language, catalogue] of Object.entries(catalogues)) {
    resources[language] = { translation: catalogue.messages };
  }
  // Packaged resources allow synchronous initialization before either screen mounts.
  void engine.init({
    initAsync: false,
    lng: initialLanguage,
    fallbackLng: fallbackLanguage,
    keySeparator: false,
    // All consumers write text or Preact attributes.
    interpolation: { escapeValue: false, defaultVariables: FIXED_NAMES },
    resources,
  });
  const snapshot = (language: string): TranslationSnapshot => {
    const translate = engine.getFixedT(language);
    // {{brand}} and {{store}} name the TV this build runs on (shared/tvSystem.ts), read at each call.
    return { language, t: (key, values) => translate(key, { replace: { ...tvTextVariables(language), ...values } }) };
  };
  const store = createStore(snapshot(initialLanguage));
  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    setLanguage(language: string) {
      if (language !== store.getSnapshot().language) {
        store.set(snapshot(language));
      }
    },
  };
};
