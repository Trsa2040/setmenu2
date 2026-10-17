import type { AppLanguage } from "@/lib/i18n";

/** Branch-authored bilingual fields. English values are optional and never auto-translated. */
export type LocalizableBranch = {
  name: string;
  nameEn?: string | null;
  summary?: string | null;
  summaryEn?: string | null;
  cuisineType?: string | null;
  cuisineTypeEn?: string | null;
};

function pick(ar: string | null | undefined, en: string | null | undefined, language: AppLanguage) {
  if (language === "en" && en && en.trim()) return { text: en.trim(), isAuthoredEn: true };
  return { text: ar ?? "", isAuthoredEn: false };
}

export function branchName(b: LocalizableBranch, language: AppLanguage) {
  return pick(b.name, b.nameEn, language).text;
}

export function branchSummary(b: LocalizableBranch, language: AppLanguage) {
  return pick(b.summary, b.summaryEn, language).text;
}

/** Returns the authored English cuisine when available; otherwise the Arabic value (caller may run it through the shared vocabulary translator). */
export function branchCuisine(b: LocalizableBranch, language: AppLanguage) {
  return pick(b.cuisineType, b.cuisineTypeEn, language);
}

/** Props that opt branch-authored text out of the DOM translation layer and browser translators. */
export const noTranslate = { "data-no-translate": "", translate: "no" } as const;

/** Trim a value; empty string becomes null (clears translations on PATCH). */
export function emptyToNull(v: string): string | null {
  const t = v.trim();
  return t ? t : null;
}

export function apiErrorMessage(err: unknown, fallback: string): string {
  const e = err as { data?: { error?: string; message?: string } | null; response?: { data?: { error?: string } } } | null;
  return e?.data?.error || e?.data?.message || e?.response?.data?.error || fallback;
}

/** Per-field authored-language pick: English only when authored, otherwise the Arabic value. Never machine-translated. */
export function localized(ar: string | null | undefined, en: string | null | undefined, language: AppLanguage) {
  return pick(ar, en, language).text;
}
