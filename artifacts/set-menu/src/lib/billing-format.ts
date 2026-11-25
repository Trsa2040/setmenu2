import type { OwnerInvoiceItem } from "@workspace/api-client-react";

export type Lang = "ar" | "en";
export const pick = (language: Lang, ar: string, en: string) => (language === "en" ? en : ar);
export const OWNER_INVOICE_PAGE_SIZE = 100;
export const FIRST_SUBSCRIPTION_INVOICE_PAGE = { type: "subscription", limit: OWNER_INVOICE_PAGE_SIZE, offset: 0 } as const;

/** Convert Arabic-Indic / Persian digits to Western digits 0-9. */
export function normalizeDigits(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/** Keep only digits (normalized), max 3 chars. */
export function sanitizeDaysInput(value: string): string {
  return normalizeDigits(value).replace(/[^0-9]/g, "").slice(0, 3);
}

/** Returns an integer 1-365 or null. */
export function parseDays(value: string): number | null {
  const clean = sanitizeDaysInput(value);
  if (!clean) return null;
  const n = Number(clean);
  return Number.isInteger(n) && n >= 1 && n <= 365 ? n : null;
}

export function usd(amount: number | string | null | undefined, currency = "USD"): string {
  if (amount == null || amount === "") return "—";
  const n = Number(amount);
  if (!Number.isFinite(n)) return "—";
  return new Intl.NumberFormat("en-US", { style: "currency", currency, currencyDisplay: "code",
    minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
}

/** Never add different currencies into a single financial total. */
export function moneyTotals(rows: ReadonlyArray<{ amount: number; currency?: string }>): string {
  const totals = new Map<string, number>();
  for (const row of rows) {
    const code = row.currency ?? "USD";
    totals.set(code, (totals.get(code) ?? 0) + Number(row.amount));
  }
  return [...totals].map(([code, amount]) => usd(amount, code)).join(" · ") || "—";
}

export type InvoiceDisplayStatus = "paid" | "pending" | "overdue" | "cancelled";

export function invoiceStatus(inv: Pick<OwnerInvoiceItem, "status" | "dueDate">, now = new Date()): InvoiceDisplayStatus {
  if (inv.status === "paid") return "paid";
  if (inv.status === "cancelled") return "cancelled";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(inv.dueDate ?? "");
  if (m) {
    const due = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    if (due < today) return "overdue";
  }
  return "pending";
}

export const STATUS_META: Record<InvoiceDisplayStatus, { ar: string; en: string; cls: string }> = {
  paid: { ar: "مدفوعة", en: "Paid", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  pending: { ar: "مستحقة", en: "Due", cls: "bg-amber-50 text-amber-700 border-amber-200" },
  overdue: { ar: "متأخرة", en: "Overdue", cls: "bg-red-50 text-red-700 border-red-200" },
  cancelled: { ar: "ملغاة", en: "Cancelled", cls: "bg-muted text-muted-foreground border-border" },
};

/** Inclusive day count between two YYYY-MM-DD dates. */
export function periodDays(start?: string | null, end?: string | null): number | null {
  const a = /^(\d{4})-(\d{2})-(\d{2})/.exec(start ?? "");
  const b = /^(\d{4})-(\d{2})-(\d{2})/.exec(end ?? "");
  if (!a || !b) return null;
  const d = (Date.UTC(+b[1], +b[2] - 1, +b[3]) - Date.UTC(+a[1], +a[2] - 1, +a[3])) / 86400000 + 1;
  return d > 0 ? Math.round(d) : null;
}

export function invoicePdfUrl(type: string, id: number, language: Lang): string {
  const base = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
  return `${base}/api/owner/invoices/${encodeURIComponent(type)}/${id}/pdf?language=${language}`;
}

export async function fetchInvoicePdf(type: string, id: number, language: Lang): Promise<Blob> {
  const res = await fetch(invoicePdfUrl(type, id, language), { credentials: "include" });
  if (!res.ok) throw new Error(`PDF ${res.status}`);
  return res.blob();
}
