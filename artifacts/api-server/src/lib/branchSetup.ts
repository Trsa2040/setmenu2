import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

export async function ensureBranchSetupSchema() {
  await db.execute(sql`ALTER TABLE set_menu_restaurants ADD COLUMN IF NOT EXISTS agreement_file_url text`);
}

export const REQUIRED_BRANCH_TEXT_FIELDS = ["name", "nameEn", "summary", "summaryEn", "cuisineType", "cuisineTypeEn",
    "cityEn", "kind", "phone", "email", "googleMapsUrl", "commercialRegName", "commercialRegNumber",
    "logoUrl", "commercialRegImageUrl", "shopLicenseImageUrl", "agreementFileUrl"];

export function validateBranchSetup(data: Record<string, unknown>): string | null {
  const missing = REQUIRED_BRANCH_TEXT_FIELDS.filter((field) => typeof data[field] !== "string" || !String(data[field]).trim());
  if (!Number.isInteger(Number(data.cityId)) || Number(data.cityId) < 1) missing.push("cityId");
  if (!Array.isArray(data.imageUrls) || !data.imageUrls.length) missing.push("imageUrls");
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
