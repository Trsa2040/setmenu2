import { and, eq, isNull, sql } from "drizzle-orm";
import { adInvoicesTable, db, subscriptionInvoicesTable, type StoredInvoiceDiscount } from "@workspace/db";

type InvoiceTable = typeof adInvoicesTable | typeof subscriptionInvoicesTable;
type DiscountInput = Pick<StoredInvoiceDiscount, "method" | "value">;

export function effectiveInvoiceAmount(table: InvoiceTable) {
  return sql<number>`COALESCE((${table.discount}->>'total')::numeric, ${table.amount})`.mapWith(Number);
}

export function invoiceAmount(row: { amount: number; discount: StoredInvoiceDiscount | null }) {
  return row.discount?.total ?? row.amount;
}

/** Report paid receipts without adding amounts from different currencies. */
export async function paidInvoiceCurrencyTotals(branchId?: number) {
  const rows = await db.execute<{ currency: string; amount: string }>(sql`
    SELECT currency, SUM(amount)::text AS amount FROM (
      SELECT ${subscriptionInvoicesTable.currency} AS currency, ${effectiveInvoiceAmount(subscriptionInvoicesTable)} AS amount
      FROM ${subscriptionInvoicesTable} WHERE ${subscriptionInvoicesTable.status} = 'paid'
      ${branchId === undefined ? sql`` : sql`AND ${subscriptionInvoicesTable.restaurantId} = ${branchId}`}
      UNION ALL
      SELECT ${adInvoicesTable.currency} AS currency, ${effectiveInvoiceAmount(adInvoicesTable)} AS amount
      FROM ${adInvoicesTable} WHERE ${adInvoicesTable.status} = 'paid'
      ${branchId === undefined ? sql`` : sql`AND ${adInvoicesTable.restaurantId} = ${branchId}`}
    ) receipts GROUP BY currency ORDER BY currency
  `);
  return rows.rows.map(row => ({ currency: row.currency, amount: Number(row.amount) }));
}

// The WHERE clause is rechecked after PostgreSQL acquires the row lock. A
// payment confirmation cannot succeed against a newer amount or closed invoice.
export function pendingInvoiceUpdate(table: InvoiceTable, id: number, status: string, expectedAmount?: number) {
  return and(eq(table.id, id), eq(table.status, "pending"), status !== "paid" ? undefined :
    expectedAmount === undefined ? isNull(table.discount) : eq(effectiveInvoiceAmount(table), expectedAmount));
}

// Parse decimal input into hundredths before doing any arithmetic. The base
// Monetary values are rounded to minor units before applying discounts.
export function calculateInvoiceDiscount(subtotal: number, { method, value }: DiscountInput): StoredInvoiceDiscount | null {
  const input = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(String(value));
  if (!input || !Number.isFinite(subtotal) || subtotal < 0) return null;
  const valueMinor = Number(input[1]) * 100 + Number((input[2] ?? "").padEnd(2, "0"));
  const subtotalMinor = Math.round(subtotal * 100);
  if (!Number.isSafeInteger(subtotalMinor) || !Number.isSafeInteger(subtotalMinor * valueMinor)) return null;
  if (method === "percentage" && valueMinor > 10_000) return null;
  const deductedMinor = method === "fixed" ? valueMinor : Math.floor((subtotalMinor * valueMinor + 5000) / 10_000);
  if (deductedMinor > subtotalMinor) return null;
  return { method, value: valueMinor / 100, subtotal, deducted: deductedMinor / 100, total: (subtotalMinor - deductedMinor) / 100 };
}

export async function ensureInvoiceDiscountSchema() {
  // Additive and fast: no defaults or backfill on already issued invoices.
  await db.execute(sql`
    ALTER TABLE set_menu_ad_invoices ADD COLUMN IF NOT EXISTS discount jsonb;
    ALTER TABLE set_menu_subscription_invoices ADD COLUMN IF NOT EXISTS discount jsonb
  `);
}
