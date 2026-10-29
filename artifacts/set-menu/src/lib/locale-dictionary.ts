import ar from "../locales/ar.json";
import en from "../locales/en.json";
import legacyTranslations from "./translations.json";
import { portalTranslations } from "../locales/portal-translations";

export type LocaleKey = keyof typeof ar;

// Existing Arabic-text callers and the DOM compatibility layer share these
// overrides with keyed React callers. Authored user content stays opted out.
export const localeTextEntries = (Object.keys(ar) as LocaleKey[]).map(
  (key) => [ar[key], en[key]] as const,
);

export const dictionary = new Map<string, string>([
  ...legacyTranslations.map(({ ar, en }) => [ar.trim(), en.trim()] as const),
  ...localeTextEntries,
  ...portalTranslations,
  // Punctuation/older labels still used outside the keyed branch components.
  [`${ar["branch.protectedFields"]}.`, en["branch.protectedFields"]],
  ["-- اختر المدينة --", en["branch.selectCity"]],
]);

export function translateLabel(value: string, language: "ar" | "en"): string {
  if (Object.prototype.hasOwnProperty.call(ar, value)) {
    const key = value as LocaleKey;
    return language === "en" ? en[key] : ar[key];
  }
  return language === "en" ? dictionary.get(value.trim()) ?? value : value;
}
