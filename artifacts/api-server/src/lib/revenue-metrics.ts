import { and, asc, eq, gte, isNull, lte, ne, sql } from "drizzle-orm";
import {
  adInvoicesTable,
  adsTable,
  billingSessionsTable,
  db,
  monthlyBillingInvoicesTable,
  restaurantsTable,
  subscriptionInvoicesTable,
} from "@workspace/db";
import { businessDate, monthStart, usageForPeriod } from "./billing-calendar";
import { effectiveInvoiceAmount, paidInvoiceCurrencyTotals } from "./invoice-discounts";

export interface CurrencyTotal {
  currency: string;
  amount: number;
}

export interface AdminRevenueMetrics {
  dailySubscriptionRevenueByCurrency: CurrencyTotal[];
  dailyAdRevenueByCurrency: CurrencyTotal[];
  uninvoicedSubscriptionRevenueByCurrency: CurrencyTotal[];
  paidByCurrency: CurrencyTotal[];
  revenueByCurrency: CurrencyTotal[];
  subscriptionRevenueByCurrency: CurrencyTotal[];
  adRevenueByCurrency: CurrencyTotal[];
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function mapToSortedTotals(map: Map<string, number>): CurrencyTotal[] {
  return [...map.entries()]
    .map(([currency, amount]) => ({ currency, amount: roundMoney(amount) }))
    .filter((item) => item.amount > 0)
    .sort((a, b) => a.currency.localeCompare(b.currency));
}

function addToMap(map: Map<string, number>, currency: string, amount: number) {
  if (!Number.isFinite(amount) || amount <= 0) return;
  const key = (currency || "SAR").toUpperCase();
  map.set(key, (map.get(key) ?? 0) + amount);
}

function inclusiveDaysBetween(startDate: string, endDate: string): number {
  const startMs = Date.parse(`${startDate.slice(0, 10)}T00:00:00Z`);
  const endMs = Date.parse(`${endDate.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) return 1;
  return Math.max(1, Math.floor((endMs - startMs) / 86_400_000) + 1);
}

/**
 * Computes live, non-duplicated admin revenue KPIs for the given Riyadh business date:
 * 1. Daily Subscription Revenue: today's active standard billing sessions across active
 *    approved non-deleted branches (+ any non-monthly legacy subscription invoice paid today).
 * 2. Daily Ad Revenue: today's daily share (effective total / inclusive duration days)
 *    of all currently active non-complimentary ads running today.
 * 3. Total Revenue: all paid subscription & ad invoices + accrued current-month
 *    subscription usage not yet invoiced in `set_menu_monthly_billing_invoices`.
 */
export async function computeAdminRevenueMetrics(today = businessDate()): Promise<AdminRevenueMetrics> {
  const currentMonthStart = monthStart(today);

  const [
    paidByCurrency,
    paidSubRows,
    paidAdRows,
    legacySubPaidTodayRows,
    activeBranchRows,
    monthSessionRows,
    invoicedMonthRows,
    activeAdsTodayRows,
  ] = await Promise.all([
    paidInvoiceCurrencyTotals(),
    db.select({
      currency: subscriptionInvoicesTable.currency,
      amount: sql<number>`COALESCE(SUM(${effectiveInvoiceAmount(subscriptionInvoicesTable)}), 0)`.mapWith(Number),
    }).from(subscriptionInvoicesTable)
      .where(eq(subscriptionInvoicesTable.status, "paid"))
      .groupBy(subscriptionInvoicesTable.currency),
    db.select({
      currency: adInvoicesTable.currency,
      amount: sql<number>`COALESCE(SUM(${effectiveInvoiceAmount(adInvoicesTable)}), 0)`.mapWith(Number),
    }).from(adInvoicesTable)
      .where(eq(adInvoicesTable.status, "paid"))
      .groupBy(adInvoicesTable.currency),
    // Only non-monthly legacy subscription invoices paid today (monthly invoices are already represented by usage sessions)
    db.select({
      currency: subscriptionInvoicesTable.currency,
      amount: sql<number>`COALESCE(SUM(${effectiveInvoiceAmount(subscriptionInvoicesTable)}), 0)`.mapWith(Number),
    }).from(subscriptionInvoicesTable)
      .where(and(
        eq(subscriptionInvoicesTable.status, "paid"),
        sql`(${subscriptionInvoicesTable.paidAt} AT TIME ZONE 'Asia/Riyadh')::date = ${today}::date`,
        sql`NOT EXISTS (SELECT 1 FROM ${monthlyBillingInvoicesTable} m WHERE m.invoice_id = ${subscriptionInvoicesTable.id})`,
      ))
      .groupBy(subscriptionInvoicesTable.currency),
    // Active approved non-deleted branches eligible for today's subscription revenue
    db.select({
      id: restaurantsTable.id,
    }).from(restaurantsTable)
      .where(and(
        isNull(restaurantsTable.deletedAt),
        eq(restaurantsTable.approvalStatus, "approved"),
        eq(restaurantsTable.subscriptionStatus, "active"),
        sql`(${restaurantsTable.startDate} IS NULL OR ${restaurantsTable.startDate} <= ${today}::date)`,
        sql`(${restaurantsTable.subscriptionEndsAt} IS NULL OR ${restaurantsTable.subscriptionEndsAt}::date >= ${today}::date)`,
      )),
    // All billing sessions that could overlap the current month up to today
    db.select()
      .from(billingSessionsTable)
      .where(and(
        lte(billingSessionsTable.startsOn, today),
        sql`(${billingSessionsTable.stoppedOn} IS NULL OR ${billingSessionsTable.stoppedOn} >= ${currentMonthStart}::date)`,
        sql`(${billingSessionsTable.plannedEndsOn} IS NULL OR ${billingSessionsTable.plannedEndsOn} >= ${currentMonthStart}::date)`,
      ))
      .orderBy(asc(billingSessionsTable.startsOn), asc(billingSessionsTable.id)),
    // Already-invoiced (branch, currency) pairs for the current month so we never double-count
    db.select({
      branchId: monthlyBillingInvoicesTable.branchId,
      currency: monthlyBillingInvoicesTable.currency,
    }).from(monthlyBillingInvoicesTable)
      .where(eq(monthlyBillingInvoicesTable.periodStart, currentMonthStart)),
    // Currently active ads running today with their latest non-deleted invoice (if any)
    db.execute<{
      ad_id: number;
      start_date: string;
      end_date: string;
      ad_price: string;
      ad_currency: string;
      inv_amount: string | null;
      inv_currency: string | null;
      inv_complimentary: boolean | null;
    }>(sql`
      SELECT
        a.id AS ad_id,
        a.start_date::text AS start_date,
        a.end_date::text AS end_date,
        a.price::text AS ad_price,
        a.currency AS ad_currency,
        inv.effective_amount::text AS inv_amount,
        inv.currency AS inv_currency,
        inv.is_complimentary AS inv_complimentary
      FROM ${adsTable} a
      LEFT JOIN LATERAL (
        SELECT
          COALESCE((i.discount->>'total')::numeric, i.amount) AS effective_amount,
          i.currency,
          i.is_complimentary
        FROM ${adInvoicesTable} i
        WHERE i.ad_id = a.id AND i.status <> 'deleted'
        ORDER BY i.id DESC
        LIMIT 1
      ) inv ON true
      WHERE a.status = 'active'
        AND a.is_active = true
        AND a.start_date <= ${today}::date
        AND a.end_date >= ${today}::date
    `),
  ]);

  // Group billing sessions by branchId
  const sessionsByBranch = new Map<number, typeof monthSessionRows>();
  for (const session of monthSessionRows) {
    const list = sessionsByBranch.get(session.branchId) ?? [];
    list.push(session);
    sessionsByBranch.set(session.branchId, list);
  }

  const activeBranchIds = new Set(activeBranchRows.map((b) => b.id));
  const invoicedKeys = new Set(
    invoicedMonthRows.map((row) => `${row.branchId}:${(row.currency || "SAR").toUpperCase()}`),
  );

  // 1. Daily Subscription Revenue (active standard sessions running today + any legacy sub invoice paid today)
  const dailySubMap = new Map<string, number>();
  for (const row of legacySubPaidTodayRows) {
    addToMap(dailySubMap, row.currency, Number(row.amount));
  }
  for (const branchId of activeBranchIds) {
    const sessions = sessionsByBranch.get(branchId);
    if (!sessions || sessions.length === 0) continue;
    const priced = sessions.map((s) => ({
      ...s,
      currency: (s.currency || "SAR").toUpperCase(),
      dailyRateUsd: s.pricingKind === "standard" ? (s.dailyRate ?? s.dailyRateUsd) : 0,
    }));
    const currencies = [...new Set(priced.map((s) => (s.currency || "SAR").toUpperCase()))];
    for (const currency of currencies) {
      const todayUsage = usageForPeriod(priced, today, today, currency);
      addToMap(dailySubMap, currency, todayUsage.amount);
    }
  }

  // 2. Daily Ad Revenue (daily share of active non-complimentary ads running today)
  const dailyAdMap = new Map<string, number>();
  for (const row of activeAdsTodayRows.rows) {
    if (row.inv_complimentary) continue;
    const effectiveTotal = row.inv_amount !== null ? Number(row.inv_amount) : Number(row.ad_price);
    const currency = row.inv_currency ?? row.ad_currency ?? "SAR";
    if (!Number.isFinite(effectiveTotal) || effectiveTotal <= 0) continue;
    const days = inclusiveDaysBetween(row.start_date, row.end_date);
    addToMap(dailyAdMap, currency, effectiveTotal / days);
  }

  // 3. Uninvoiced current-month subscription usage (never double-counts already-invoiced monthly periods)
  const uninvoicedSubMap = new Map<string, number>();
  for (const [branchId, sessions] of sessionsByBranch.entries()) {
    const priced = sessions.map((s) => ({
      ...s,
      currency: (s.currency || "SAR").toUpperCase(),
      dailyRateUsd: s.pricingKind === "standard" ? (s.dailyRate ?? s.dailyRateUsd) : 0,
    }));
    const currencies = [...new Set(priced.map((s) => (s.currency || "SAR").toUpperCase()))];
    for (const currency of currencies) {
      if (invoicedKeys.has(`${branchId}:${currency}`)) continue;
      const monthUsage = usageForPeriod(priced, currentMonthStart, today, currency);
      addToMap(uninvoicedSubMap, currency, monthUsage.amount);
    }
  }

  // 4. Combined totals (paid invoices + uninvoiced accrued subscription usage)
  const totalRevenueMap = new Map<string, number>();
  for (const item of paidByCurrency) {
    addToMap(totalRevenueMap, item.currency, item.amount);
  }
  for (const [currency, amount] of uninvoicedSubMap.entries()) {
    addToMap(totalRevenueMap, currency, amount);
  }

  const subTotalMap = new Map<string, number>();
  for (const row of paidSubRows) {
    addToMap(subTotalMap, row.currency, Number(row.amount));
  }
  for (const [currency, amount] of uninvoicedSubMap.entries()) {
    addToMap(subTotalMap, currency, amount);
  }

  const adTotalMap = new Map<string, number>();
  for (const row of paidAdRows) {
    addToMap(adTotalMap, row.currency, Number(row.amount));
  }

  return {
    dailySubscriptionRevenueByCurrency: mapToSortedTotals(dailySubMap),
    dailyAdRevenueByCurrency: mapToSortedTotals(dailyAdMap),
    uninvoicedSubscriptionRevenueByCurrency: mapToSortedTotals(uninvoicedSubMap),
    paidByCurrency,
    revenueByCurrency: mapToSortedTotals(totalRevenueMap),
    subscriptionRevenueByCurrency: mapToSortedTotals(subTotalMap),
    adRevenueByCurrency: mapToSortedTotals(adTotalMap),
  };
}
