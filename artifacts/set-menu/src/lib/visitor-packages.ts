import type { MealPackage } from "@workspace/api-client-react";
import { normalizeDigits } from "@/lib/billing-format";
import type { AppLanguage } from "@/lib/i18n";

/** Matches owner activation rules: only real, finished, active packages are visible to visitors. */
export function isPopulatedPackage(pkg: MealPackage | null | undefined): pkg is MealPackage {
  if (!pkg || pkg.isActive !== true) return false;
  const hasTitle = !!(pkg.title?.trim() || pkg.titleEn?.trim());
  const price = Number(pkg.price);
  return hasTitle && !!pkg.imageUrl?.trim() && Number.isFinite(price) && price > 0;
}

/** All populated packages of a category, in stored order (never only the first). */
export function packagesForCategory(packages: MealPackage[] | null | undefined, mealType: string): MealPackage[] {
  return (packages ?? []).filter((p) => p.mealType === mealType && isPopulatedPackage(p));
}

/** Non-empty category groups in the given order. */
export function groupPackages(packages: MealPackage[] | null | undefined, order: readonly string[]) {
  const populated = (packages ?? []).filter(isPopulatedPackage);
  const categories = [...new Set([...order, ...populated.map((pkg) => pkg.mealType)])];
  return categories
    .map((mealType) => ({ mealType, packages: packagesForCategory(populated, mealType) }))
    .filter((g) => g.packages.length > 0);
}

export type PackageText = { title: string; description: string; components: string };

export function visitorText(ar: string | null | undefined, en: string | null | undefined, language: AppLanguage): string {
  const preferred = language === "en" ? en : ar;
  const fallback = language === "en" ? ar : en;
  return normalizeDigits(preferred?.trim() || fallback?.trim() || "");
}

/** Authored-language text for a package with Latin digits. Title falls back to the other language when blank. */
export function packageText(pkg: MealPackage, language: AppLanguage): PackageText {
  return {
    title: visitorText(pkg.title, pkg.titleEn, language),
    description: visitorText(pkg.shortDescription, pkg.shortDescriptionEn, language),
    components: visitorText(pkg.ingredients, pkg.ingredientsEn, language),
  };
}

export const SWIPE_THRESHOLD = 50;

/**
 * Converts a horizontal swipe into a step (-1 previous, 1 next, 0 none).
 * In RTL, content flows right-to-left so swiping right advances.
 */
export function swipeStep(dx: number, dy: number, dir: "rtl" | "ltr", threshold = SWIPE_THRESHOLD): -1 | 0 | 1 {
  if (Math.abs(dx) < threshold || Math.abs(dx) <= Math.abs(dy)) return 0;
  const forward = dir === "rtl" ? dx > 0 : dx < 0;
  return forward ? 1 : -1;
}

/** Arrow key to step, respecting reading direction. */
export function keyStep(key: string, dir: "rtl" | "ltr"): -1 | 0 | 1 {
  if (key === "ArrowRight") return dir === "rtl" ? -1 : 1;
  if (key === "ArrowLeft") return dir === "rtl" ? 1 : -1;
  return 0;
}

export function clampIndex(i: number, length: number) {
  return Math.max(0, Math.min(i, length - 1));
}
