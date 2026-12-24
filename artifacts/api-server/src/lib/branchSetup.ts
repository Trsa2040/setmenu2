import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

export async function ensureBranchSetupSchema() {
  await db.execute(sql`ALTER TABLE set_menu_restaurants ADD COLUMN IF NOT EXISTS agreement_file_url text`);
  await db.execute(sql`ALTER TABLE set_menu_restaurants ADD COLUMN IF NOT EXISTS shop_license_number text`);
  // A branch's contact email is reusable after archival. Install the replacement
  // before removing the legacy constraint so active branches stay protected.
  await db.transaction(async (tx) => {
    await tx.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_restaurants_active_email_unique
      ON set_menu_restaurants (email) WHERE deleted_at IS NULL`);
    await tx.execute(sql`ALTER TABLE set_menu_restaurants
      DROP CONSTRAINT IF EXISTS set_menu_restaurants_email_unique`);
  });
}

export const REQUIRED_BRANCH_TEXT_FIELDS = ["name", "nameEn", "summary", "summaryEn", "cuisineType", "cuisineTypeEn",
    "cityEn", "kind", "phone", "email", "googleMapsUrl", "commercialRegName",
    "commercialRegImageUrl", "shopLicenseNumber", "shopLicenseImageUrl"];

export function validateBranchSetup(data: Record<string, unknown>): string | null {
  const missing = REQUIRED_BRANCH_TEXT_FIELDS.filter((field) => typeof data[field] !== "string" || !String(data[field]).trim());
  if (!Number.isInteger(Number(data.cityId)) || Number(data.cityId) < 1) missing.push("cityId");
  return missing.length ? `جميع بيانات الفرع بالعربية والإنجليزية والمرفقات مطلوبة / All branch fields and attachments are required: ${missing.join(", ")}` : null;
}

export function validatePackageIngredients(value: unknown, kind: string): string | null {
  const count = typeof value === "string"
    ? value.split(/[،,.۔;؛\n\r]+/u).map((part) => part.trim()).filter(Boolean).length : 0;
  const minimum = kind === "cafe" ? 3 : 4;
  return count < minimum
    ? `أدخل ${minimum} مكونات على الأقل، مفصولة بفاصلة أو نقطة / Enter at least ${minimum} ingredients separated by commas or periods.`
    : null;
}

/** Every owner package field is mandatory, in both languages. */
export function requiredPackageFieldsError(pkg: {
  title?: string | null; titleEn?: string | null; ingredients?: string | null;
  ingredientsEn?: string | null; price?: number | null; imageUrl?: string | null;
}, kind: string): string | null {
  if (!pkg.title?.trim() || !pkg.titleEn?.trim()) {
    return "اسم الباقة مطلوب بالعربية والإنجليزية / Package name is required in Arabic and English.";
  }
  const ingredientsError = validatePackageIngredients(pkg.ingredients, kind)
    ?? validatePackageIngredients(pkg.ingredientsEn, kind);
  if (ingredientsError) return ingredientsError;
  if (!pkg.price || pkg.price <= 0) return "سعر الباقة مطلوب / Package price is required.";
  if (!pkg.imageUrl?.trim()) return "صورة الباقة مطلوبة / Package image is required.";
  return null;
}
