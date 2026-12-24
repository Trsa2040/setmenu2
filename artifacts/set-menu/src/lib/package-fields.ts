import { minIngredientsFor, splitIngredients } from "@/lib/ingredients";

export type PackageFieldValues = {
  title: string;
  titleEn: string;
  ingredients: string;
  ingredientsEn: string;
  price: string;
  imageUrl: string;
};
export type PackageField = keyof PackageFieldValues;

/** Every package field is mandatory, in both languages. Mirrored by the API. */
export function missingPackageFields(values: PackageFieldValues, kind: string): PackageField[] {
  const min = minIngredientsFor(kind);
  const price = Number(values.price);
  const missing: PackageField[] = [];
  if (!values.title.trim()) missing.push("title");
  if (!values.titleEn.trim()) missing.push("titleEn");
  if (splitIngredients(values.ingredients).length < min) missing.push("ingredients");
  if (splitIngredients(values.ingredientsEn).length < min) missing.push("ingredientsEn");
  if (!values.price || !Number.isFinite(price) || price <= 0 || price > 99999) missing.push("price");
  if (!values.imageUrl) missing.push("imageUrl");
  return missing;
}

export function packageFieldLabels(fields: PackageField[], kind: string, en: boolean): string {
  const min = minIngredientsFor(kind);
  const labels: Record<PackageField, string> = {
    title: en ? "Package name (Arabic)" : "اسم الباقة بالعربية",
    titleEn: en ? "Package name (English)" : "اسم الباقة بالإنجليزية",
    ingredients: en ? `Arabic ingredients (at least ${min})` : `المكونات بالعربية (${min} على الأقل)`,
    ingredientsEn: en ? `English ingredients (at least ${min})` : `المكونات بالإنجليزية (${min} على الأقل)`,
    price: en ? "Price (above 0, up to 99999)" : "السعر (أكبر من 0 وحتى 99999)",
    imageUrl: en ? "Package image" : "صورة الباقة",
  };
  return fields.map((field) => labels[field]).join(" • ");
}
