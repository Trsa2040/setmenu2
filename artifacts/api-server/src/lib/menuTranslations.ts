/** Optional authored menu text: omission preserves PATCH values; blank/null clears. */
export const PACKAGE_TEXT_LIMITS = {
  titleEn: 100, shortDescriptionEn: 300, ingredients: 1000, ingredientsEn: 1000,
} as const;
export const MENU_TEXT_LIMITS = {
  nameEn: 100, description: 500, descriptionEn: 500, ingredients: 1000, ingredientsEn: 1000,
} as const;

export function parseOptionalMenuText<T extends Record<string, number>>(
  body: Record<string, unknown>, limits: T,
): { data: Partial<Record<keyof T, string | null>>; error?: never } | { error: string; data?: never } {
  const data: Partial<Record<keyof T, string | null>> = {};
  for (const key of Object.keys(limits) as (keyof T & string)[]) {
    const value = body[key];
    if (value === undefined) continue;
    if (value !== null && typeof value !== "string") return { error: `الحقل ${key} يجب أن يكون نصاً` };
    const text = typeof value === "string" ? value.trim() : null;
    if (text && text.length > limits[key]) return { error: `الحقل ${key} لا يتجاوز ${limits[key]} حرف` };
    data[key] = text || null;
  }
  return { data };
}
