export type BranchTranslations = {
  nameEn?: string | null;
  summaryEn?: string | null;
  cuisineTypeEn?: string | null;
  cityEn?: string | null;
};

/** Undefined preserves stored text; null or blank explicitly clears it. */
export function parseBranchTranslations(body: Record<string, unknown>):
  { data: BranchTranslations; error?: never } | { error: string; data?: never } {
  const data: BranchTranslations = {};
  for (const [field, limit] of [["nameEn", 100], ["summaryEn", 500], ["cuisineTypeEn", 100], ["cityEn", 100]] as const) {
    if (!(field in body)) continue;
    const value = body[field];
    if (value !== null && typeof value !== "string") return { error: `${field}: يجب إدخال نص أو قيمة فارغة` };
    if (typeof value === "string" && value.length > limit) return { error: `${field}: الحد الأقصى ${limit} حرف` };
    data[field] = typeof value === "string" ? value.trim() || null : null;
  }
  return { data };
}
