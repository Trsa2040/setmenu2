export type DiscountDraft = { method: "fixed" | "percentage"; value: string } | null;

export function calculateDiscountDraft(subtotal: number, draft: DiscountDraft) {
  const baseValid = Number.isInteger(subtotal) && subtotal > 0 && subtotal <= 1_000_000;
  if (!draft) return { valid: baseValid, total: baseValid ? subtotal : null, deducted: 0, discount: undefined };
  const match = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(draft.value);
  const minor = match ? Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0")) : NaN;
  const subtotalMinor = Math.round(subtotal * 100);
  const valid = baseValid && Number.isSafeInteger(minor) && Number.isSafeInteger(subtotalMinor * minor)
    && minor <= (draft.method === "fixed" ? subtotalMinor : 10_000);
  const deduction = valid ? draft.method === "fixed" ? minor : Math.floor((subtotalMinor * minor + 5000) / 10_000) : 0;
  return {
    valid, total: valid ? (subtotalMinor - deduction) / 100 : null, deducted: deduction / 100,
    discount: valid ? { method: draft.method, value: minor / 100 } : undefined,
  };
}
