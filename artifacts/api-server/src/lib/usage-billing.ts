import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { billingSessionsTable, branchBillingPreferencesTable, db, monthlyBillingInvoicesTable, pool, restaurantsTable, subscriptionInvoicesTable, subscriptionPlanTable } from "@workspace/db";
import { billingAsset } from "./billing-assets";
import { addDays, businessDate, DAILY_RATE_USD, monthEnd, monthStart, nextMonth, usageForPeriod } from "./billing-calendar";
import { subscriptionRequirementsError } from "./subscriptionRequirements";

export class BillingError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export type PricingKind = "standard" | "free";
type BillingSession = typeof billingSessionsTable.$inferSelect;
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
const priced = (sessions: BillingSession[]) => sessions.map(session => ({
  ...session,
  dailyRateUsd: session.pricingKind === "standard" ? session.dailyRate ?? session.dailyRateUsd : 0,
}));
export async function subscriptionPlan() {
  const [plan] = await db.select().from(subscriptionPlanTable).where(eq(subscriptionPlanTable.id, 1));
  if (!plan) throw new BillingError(503, "Subscription billing settings are unavailable");
  return plan;
}
const runningOn = (session: BillingSession, day: string) =>
  !session.stoppedOn && session.startsOn <= day && (!session.plannedEndsOn || session.plannedEndsOn >= day);

export function billingPricingSql(today = businessDate()) {
  return sql<PricingKind | "legacy" | null>`CASE
    WHEN ${restaurantsTable.subscriptionStatus} = 'active' AND ${restaurantsTable.subscriptionEndsAt} >= ${today}::date
      AND (${restaurantsTable.startDate} IS NULL OR ${restaurantsTable.startDate} <= ${today}::date) THEN
      COALESCE((SELECT s.pricing_kind FROM set_menu_billing_sessions s
        WHERE s.branch_id = ${restaurantsTable.id} AND s.stopped_on IS NULL
        AND s.starts_on <= ${today}::date AND (s.planned_ends_on IS NULL OR s.planned_ends_on >= ${today}::date)
        ORDER BY s.id DESC LIMIT 1), 'legacy')
    ELSE NULL END`;
}
export const subscriptionAutomaticSql = sql<boolean>`(
  ${restaurantsTable.subscriptionStatus} = 'active' AND EXISTS (
    SELECT 1 FROM set_menu_billing_sessions s WHERE s.branch_id = ${restaurantsTable.id}
    AND s.stopped_on IS NULL AND s.mode = 'monthly_auto'
  )
)`;
export async function ensureBillingSchema(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(74912804)");
    await client.query((await billingAsset("billing-schema.sql")).toString("utf8"));
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}

export async function branchBilling(branchId: number, today = businessDate()) {
  const plan = await subscriptionPlan();
  const [preferences] = await db.select().from(branchBillingPreferencesTable).where(eq(branchBillingPreferencesTable.branchId, branchId));
  const sessions = await db.select().from(billingSessionsTable).where(eq(billingSessionsTable.branchId, branchId)).orderBy(asc(billingSessionsTable.id));
  const [branch] = await db.select({ status: restaurantsTable.subscriptionStatus, endsOn: restaurantsTable.subscriptionEndsAt })
    .from(restaurantsTable).where(eq(restaurantsTable.id, branchId));
  const eligible = branch?.status === "active" && branch.endsOn >= today;
  const active = eligible ? sessions.filter(s => runningOn(s, today)).at(-1) : undefined;
  const scheduled = eligible ? sessions.find(s => !s.stoppedOn && s.startsOn > today) : undefined;
  const normalized = priced(sessions);
  const currency = active?.currency ?? plan.currency;
  const usage = usageForPeriod(normalized, monthStart(today), today, currency);
  const allUsage = usageForPeriod(normalized, monthStart(today), today);
  const currentMonthAmounts = [...new Set(normalized.map(s => s.currency))].map(currency => ({
    currency, amount: usageForPeriod(normalized, monthStart(today), today, currency).amount,
  })).filter(total => total.amount > 0);
  const upcomingMonth = nextMonth(today);
  const forecast = usageForPeriod(normalized, monthStart(today), monthEnd(today));
  const currentPricingKind = eligible && !scheduled ? active?.pricingKind ?? "legacy" : null;
  const nextInvoiceOn = forecast.billableDays > 0 ? upcomingMonth
    : scheduled?.pricingKind === "standard" ? nextMonth(scheduled.startsOn)
    : currentPricingKind === "standard" && usageForPeriod(normalized, upcomingMonth, monthEnd(upcomingMonth)).billableDays > 0
      ? nextMonth(upcomingMonth) : null;
  return {
    branchId, mode: preferences?.mode ?? "monthly_auto", customDays: preferences?.customDays ?? null,
    scheduledStartsOn: scheduled?.startsOn ?? null,
    dailyRateUsd: DAILY_RATE_USD, dailyRate: plan.dailyRate, currency: plan.currency, taxInclusive: plan.taxInclusive, nextInvoiceOn,
    currentMonthCurrency: currency, currentMonthAmounts,
    currentPricingKind, currentMonthDays: allUsage.days, currentMonthBillableDays: allUsage.billableDays, currentMonthAmount: usage.amount,
    currentEndsOn: eligible ? (active ? active.plannedEndsOn : scheduled ? scheduled.plannedEndsOn : branch.endsOn) : null,
    activeSession: active ? {
      id: active.id, mode: active.mode, startsOn: active.startsOn, endsOn: active.plannedEndsOn,
      dailyRateUsd: active.pricingKind === "standard" ? active.dailyRateUsd : 0,
      dailyRate: active.pricingKind === "standard" ? active.dailyRate ?? active.dailyRateUsd : 0,
      currency: active.currency, taxInclusive: active.taxInclusive,
      daysUsed: usageForPeriod([active], active.startsOn, today).days,
    } : null,
  };
}

export async function closeBillingSessions(tx: Transaction, branchId: number, today = businessDate()) {
  const sessions = await tx.select().from(billingSessionsTable).where(and(eq(billingSessionsTable.branchId, branchId), isNull(billingSessionsTable.stoppedOn)));
  for (const session of sessions) {
    const end = session.plannedEndsOn && session.plannedEndsOn < today ? session.plannedEndsOn : today;
    await tx.update(billingSessionsTable).set({ stoppedOn: end }).where(eq(billingSessionsTable.id, session.id));
  }
  return sessions;
}

type SubscriptionChange = {
  branchId: number;
  actor: { ownerId: number } | { adminRole: string; explicitPricingChoice: boolean };
  action: "extend" | "stop";
  requestedMode?: string;
  requestedDays?: number;
  requestedEndsOn?: string;
  pricing?: PricingKind;
  acceptedDailyRate?: number;
  acceptedCurrency?: string;
  today?: string;
  audit?: (tx: Transaction, branch: typeof restaurantsTable.$inferSelect, details: string) => Promise<void>;
};

export async function changeUsageSubscription({
  branchId, actor, action, requestedMode, requestedDays, requestedEndsOn, pricing = "standard", today = businessDate(), audit, acceptedDailyRate, acceptedCurrency,
}: SubscriptionChange) {
  const isOwner = "ownerId" in actor;
  if (pricing === "free" && (isOwner || actor.adminRole !== "super_admin")) {
    throw new BillingError(403, "التفعيل المجاني متاح للإدارة العليا فقط");
  }
  return db.transaction(async tx => {
    const [branch] = await tx.select().from(restaurantsTable).where(eq(restaurantsTable.id, branchId)).for("update");
    if (isOwner && (!branch || branch.deletedAt || branch.ownerAccountId !== actor.ownerId)) throw new BillingError(403, "لا تملك صلاحية إدارة هذا الفرع");
    if (!branch || branch.deletedAt) throw new BillingError(404, "الفرع غير موجود");
    if (action === "extend") {
      const [plan] = await tx.select().from(subscriptionPlanTable).where(eq(subscriptionPlanTable.id, 1)).for("share");
      if (!plan) throw new BillingError(503, "Subscription billing settings are unavailable");
      if (isOwner && acceptedDailyRate !== undefined && (acceptedDailyRate !== plan.dailyRate || acceptedCurrency !== plan.currency)) {
        throw new BillingError(409, "راجع السعر والعملة وأعد التأكيد / Review the current rate and currency before activation");
      }
      if (branch.approvalStatus !== "approved") throw new BillingError(409, "لا يمكن تفعيل الاشتراك قبل الموافقة على المنشأة");
      const activationDay = branch.startDate && branch.startDate > today ? branch.startDate : today;
      const isActive = branch.subscriptionStatus === "active" && branch.subscriptionEndsAt >= today;
      const open = await tx.select().from(billingSessionsTable).where(and(eq(billingSessionsTable.branchId, branchId), isNull(billingSessionsTable.stoppedOn)))
        .orderBy(asc(billingSessionsTable.id));
      const current = open.filter(s => runningOn(s, today)).at(-1);
      if (isActive && (isOwner || !actor.explicitPricingChoice || current?.pricingKind === pricing)) throw new BillingError(409, "الاشتراك نشط بالفعل");
      const attachmentsError = await subscriptionRequirementsError(branch);
      if (attachmentsError) throw new BillingError(400, attachmentsError);
      const [preferences] = await tx.select().from(branchBillingPreferencesTable).where(eq(branchBillingPreferencesTable.branchId, branchId));
      const mode = requestedMode ?? (requestedDays !== undefined || requestedEndsOn ? "custom_days" : preferences?.mode ?? "monthly_auto");
      const days = requestedEndsOn
        ? Math.round((Date.parse(`${requestedEndsOn}T00:00:00Z`) - Date.parse(`${activationDay}T00:00:00Z`)) / 86_400_000) + 1
        : requestedDays ?? preferences?.customDays;
      if (mode !== "monthly_auto" && mode !== "custom_days") throw new BillingError(400, "نمط الفوترة غير صحيح");
      if (mode === "custom_days" && (!days || !Number.isInteger(days) || days < 1 || days > 365)) throw new BillingError(400, "حدد عدد الأيام من 1 إلى 365");
      await closeBillingSessions(tx, branchId, today);
        if (isActive && !current && !open.some(s => s.startsOn > today)) {
        // Keep the already-served part of today grandfathered, even when the
        // pre-existing entitlement had no usage session.
        await tx.insert(billingSessionsTable).values({
          branchId, mode: "custom_days", startsOn: today, plannedEndsOn: today,
          stoppedOn: today, dailyRateUsd: 0,
        });
      }
      const plannedEndsOn = mode === "custom_days" ? addDays(activationDay, days! - 1) : null;
      const dailyRate = pricing === "standard" ? plan.dailyRate : 0;
      const dailyRateUsd = 0; // Deprecated legacy field; SAR is never represented as a USD rate.
      await tx.insert(billingSessionsTable).values({ branchId, mode, startsOn: activationDay, plannedEndsOn, dailyRateUsd, dailyRate,
        currency: plan.currency, taxInclusive: plan.taxInclusive, pricingKind: pricing });
      if (isOwner) await tx.insert(branchBillingPreferencesTable).values({ branchId, mode, customDays: mode === "custom_days" ? days : null })
        .onConflictDoUpdate({ target: branchBillingPreferencesTable.branchId, set: { mode, customDays: mode === "custom_days" ? days : null, updatedAt: new Date() } });
      const [updated] = await tx.update(restaurantsTable).set({
        subscriptionStatus: "active",
        // Compatibility horizon only; recurring sessions have no contractual end date.
        subscriptionEndsAt: plannedEndsOn ?? monthEnd(nextMonth(activationDay)),
        updatedAt: new Date(),
      }).where(eq(restaurantsTable.id, branchId)).returning();
      await audit?.(tx, updated, JSON.stringify({ pricing, dailyRate, currency: plan.currency, taxInclusive: plan.taxInclusive, mode, startsOn: activationDay, endsOn: plannedEndsOn }));
      return updated;
    }
    const sessions = await closeBillingSessions(tx, branchId, today);
    if (sessions.length === 0 && branch.subscriptionStatus === "active" && branch.subscriptionEndsAt >= today) {
      await tx.insert(billingSessionsTable).values({
        branchId, mode: "custom_days", startsOn: today, plannedEndsOn: today, stoppedOn: today, dailyRateUsd: 0,
      });
    }
    const [updated] = await tx.update(restaurantsTable).set({ subscriptionStatus: "expired", subscriptionEndsAt: today, updatedAt: new Date() }).where(eq(restaurantsTable.id, branchId)).returning();
    await audit?.(tx, updated, `stoppedOn=${today}`);
    return updated;
  });
}

export function updateUsageSubscription(branchId: number, ownerId: number, action: "extend" | "stop", requestedMode?: string, requestedDays?: number, audit?: SubscriptionChange["audit"], acceptedDailyRate?: number, acceptedCurrency?: string) {
  return changeUsageSubscription({ branchId, actor: { ownerId }, action, requestedMode, requestedDays, audit, acceptedDailyRate, acceptedCurrency });
}

/** Reentrant catch-up: lock per branch and insert invoice+period in one transaction. */
export async function settleUsageBilling(today = businessDate(), onlyBranchIds?: number[]): Promise<void> {
  if (onlyBranchIds?.length === 0) return;
  const branches = await db.selectDistinct({ branchId: billingSessionsTable.branchId }).from(billingSessionsTable)
    .where(onlyBranchIds ? inArray(billingSessionsTable.branchId, onlyBranchIds) : undefined);
  for (const { branchId } of branches) {
    await db.transaction(async tx => {
      const [branch] = await tx.select().from(restaurantsTable).where(eq(restaurantsTable.id, branchId)).for("update");
      if (!branch) return;
      const sessions = await tx.select().from(billingSessionsTable).where(eq(billingSessionsTable.branchId, branchId))
        .orderBy(asc(billingSessionsTable.startsOn), asc(billingSessionsTable.id));
      for (const session of sessions.filter(s => !s.stoppedOn)) {
        let stoppedOn: string | null = session.plannedEndsOn && session.plannedEndsOn < today ? session.plannedEndsOn : null;
        if (branch.deletedAt || branch.subscriptionStatus !== "active") {
          const changedOn = businessDate(branch.deletedAt ?? branch.updatedAt);
          stoppedOn = [stoppedOn ?? today, changedOn, today].sort()[0];
        }
        if (stoppedOn) {
          // A future session cancelled before it starts must remain zero-use.
          await tx.update(billingSessionsTable).set({ stoppedOn }).where(eq(billingSessionsTable.id, session.id));
          session.stoppedOn = stoppedOn;
        }
      }
      const automatic = sessions.some(s => !s.stoppedOn && s.mode === "monthly_auto");
      if (automatic && !branch.deletedAt && branch.subscriptionStatus === "active") {
        const horizon = sessions.filter(s => !s.stoppedOn && s.mode === "monthly_auto").reduce((day, s) => s.startsOn > day ? s.startsOn : day, today);
        await tx.update(restaurantsTable).set({ subscriptionEndsAt: monthEnd(nextMonth(horizon)) }).where(eq(restaurantsTable.id, branchId));
      }
      const chargeableSessions = priced(sessions);
      const firstPaid = chargeableSessions.find(s => s.dailyRateUsd > 0);
      if (!firstPaid) return;
      const currentMonth = monthStart(today);
      for (let from = monthStart(firstPaid.startsOn); from < currentMonth; from = nextMonth(from)) {
       for (const currency of new Set(chargeableSessions.filter(s => s.dailyRateUsd > 0).map(s => s.currency))) {
        const [issued] = await tx.select({ id: monthlyBillingInvoicesTable.invoiceId }).from(monthlyBillingInvoicesTable)
          .where(and(eq(monthlyBillingInvoicesTable.branchId, branchId), eq(monthlyBillingInvoicesTable.periodStart, from), eq(monthlyBillingInvoicesTable.currency, currency)));
        if (issued) continue;
        const until = monthEnd(from);
        const usage = usageForPeriod(chargeableSessions, from, until, currency);
        if (usage.billableDays === 0) continue;
        const issueDate = nextMonth(from);
        const rate = usage.amount / usage.billableDays; // One immutable standard price per billed day under the current policy.
        const [invoice] = await tx.insert(subscriptionInvoicesTable).values({
          restaurantId: branchId, amount: usage.amount, currency,
          taxInclusive: sessions.filter(s => s.currency === currency && s.pricingKind === "standard").every(s => s.taxInclusive),
          dueDate: issueDate, status: "pending",
          notes: `فوترة الاستخدام الفعلي للشهر السابق | الفترة: ${from} — ${until} | الأيام: ${usage.billableDays} | السعر اليومي: ${rate} ${currency} | الإصدار: ${issueDate}`,
        }).returning({ id: subscriptionInvoicesTable.id });
        await tx.insert(monthlyBillingInvoicesTable).values({
          invoiceId: invoice.id, branchId, periodStart: from, periodEnd: until, issueDate,
          usageDays: usage.billableDays, dailyRateUsd: currency === "USD" ? Math.round(rate) : 0, dailyRate: rate, currency,
        });
       }
      }
    });
  }
}
