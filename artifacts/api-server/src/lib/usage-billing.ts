import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { billingSessionsTable, branchBillingPreferencesTable, db, monthlyBillingInvoicesTable, pool, restaurantsTable, subscriptionInvoicesTable } from "@workspace/db";
import { billingAsset } from "./billing-assets";
import { addDays, businessDate, DAILY_RATE_USD, monthEnd, monthStart, nextMonth, usageForPeriod } from "./billing-calendar";
import { subscriptionRequirementsError } from "./subscriptionRequirements";

export class BillingError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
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
  const [preferences] = await db.select().from(branchBillingPreferencesTable).where(eq(branchBillingPreferencesTable.branchId, branchId));
  const sessions = await db.select().from(billingSessionsTable).where(eq(billingSessionsTable.branchId, branchId)).orderBy(asc(billingSessionsTable.id));
  const active = sessions.find(s => !s.stoppedOn && (!s.plannedEndsOn || s.plannedEndsOn >= today));
  const usage = usageForPeriod(sessions, monthStart(today), today);
  return {
    branchId, mode: preferences?.mode ?? "monthly_auto", customDays: preferences?.customDays ?? null,
    dailyRateUsd: DAILY_RATE_USD, currency: "USD" as const, nextInvoiceOn: DAILY_RATE_USD > 0 ? nextMonth(today) : null,
    currentMonthDays: usage.days, currentMonthAmount: DAILY_RATE_USD > 0 ? usage.amount : 0,
    activeSession: active ? {
      id: active.id, mode: active.mode, startsOn: active.startsOn, endsOn: active.plannedEndsOn,
      daysUsed: usageForPeriod([active], active.startsOn, today).days,
    } : null,
  };
}

export async function updateUsageSubscription(branchId: number, ownerId: number, action: "extend" | "stop", requestedMode?: string, requestedDays?: number) {
  const today = businessDate();
  return db.transaction(async tx => {
    const [branch] = await tx.select().from(restaurantsTable).where(eq(restaurantsTable.id, branchId)).for("update");
    if (!branch || branch.deletedAt || branch.ownerAccountId !== ownerId) throw new BillingError(403, "لا تملك صلاحية إدارة هذا الفرع");
    if (action === "extend") {
      if (branch.approvalStatus !== "approved") throw new BillingError(409, "لا يمكن تفعيل الاشتراك قبل الموافقة على المنشأة");
      if (branch.subscriptionStatus === "active" && branch.subscriptionEndsAt >= today) throw new BillingError(409, "الاشتراك نشط بالفعل");
      const attachmentsError = await subscriptionRequirementsError(branch);
      if (attachmentsError) throw new BillingError(400, attachmentsError);
      const [preferences] = await tx.select().from(branchBillingPreferencesTable).where(eq(branchBillingPreferencesTable.branchId, branchId));
      const mode = requestedMode ?? (requestedDays !== undefined ? "custom_days" : preferences?.mode ?? "monthly_auto");
      const days = requestedDays ?? preferences?.customDays;
      if (mode !== "monthly_auto" && mode !== "custom_days") throw new BillingError(400, "نمط الفوترة غير صحيح");
      if (mode === "custom_days" && (!days || !Number.isInteger(days) || days < 1 || days > 365)) throw new BillingError(400, "حدد عدد الأيام من 1 إلى 365");
      // Close an elapsed custom session before a fresh activation.
      const oldSessions = await tx.select().from(billingSessionsTable).where(and(eq(billingSessionsTable.branchId, branchId), isNull(billingSessionsTable.stoppedOn)));
      for (const session of oldSessions) {
        await tx.update(billingSessionsTable).set({ stoppedOn: session.plannedEndsOn && session.plannedEndsOn < today ? session.plannedEndsOn : addDays(today, -1) }).where(eq(billingSessionsTable.id, session.id));
      }
      const plannedEndsOn = mode === "custom_days" ? addDays(today, days! - 1) : null;
      await tx.insert(billingSessionsTable).values({ branchId, mode, startsOn: today, plannedEndsOn, dailyRateUsd: DAILY_RATE_USD });
      await tx.insert(branchBillingPreferencesTable).values({ branchId, mode, customDays: mode === "custom_days" ? days : null })
        .onConflictDoUpdate({ target: branchBillingPreferencesTable.branchId, set: { mode, customDays: mode === "custom_days" ? days : null, updatedAt: new Date() } });
      const [updated] = await tx.update(restaurantsTable).set({
        subscriptionStatus: "active",
        // Compatibility horizon only; recurring sessions have no contractual end date.
        subscriptionEndsAt: plannedEndsOn ?? monthEnd(nextMonth(today)),
        updatedAt: new Date(),
      }).where(eq(restaurantsTable.id, branchId)).returning();
      return updated;
    }
    const sessions = await tx.select().from(billingSessionsTable).where(and(eq(billingSessionsTable.branchId, branchId), isNull(billingSessionsTable.stoppedOn)));
    for (const session of sessions) {
      const end = session.plannedEndsOn && session.plannedEndsOn < today ? session.plannedEndsOn : today;
      await tx.update(billingSessionsTable).set({ stoppedOn: end }).where(eq(billingSessionsTable.id, session.id));
    }
    const [updated] = await tx.update(restaurantsTable).set({ subscriptionStatus: "expired", subscriptionEndsAt: today, updatedAt: new Date() }).where(eq(restaurantsTable.id, branchId)).returning();
    return updated;
  });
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
      let sessions = await tx.select().from(billingSessionsTable).where(eq(billingSessionsTable.branchId, branchId)).orderBy(asc(billingSessionsTable.startsOn));
      for (const session of sessions.filter(s => !s.stoppedOn)) {
        let stoppedOn: string | null = session.plannedEndsOn && session.plannedEndsOn < today ? session.plannedEndsOn : null;
        if (branch.deletedAt || branch.subscriptionStatus !== "active") {
          const changedOn = businessDate(branch.deletedAt ?? branch.updatedAt);
          stoppedOn = [stoppedOn ?? today, changedOn, today].sort()[0];
        }
        if (stoppedOn) {
          stoppedOn = stoppedOn < session.startsOn ? session.startsOn : stoppedOn;
          await tx.update(billingSessionsTable).set({ stoppedOn }).where(eq(billingSessionsTable.id, session.id));
          session.stoppedOn = stoppedOn;
        }
      }
      const automatic = sessions.some(s => !s.stoppedOn && s.mode === "monthly_auto");
      if (automatic && !branch.deletedAt && branch.subscriptionStatus === "active") {
        await tx.update(restaurantsTable).set({ subscriptionEndsAt: monthEnd(nextMonth(today)) }).where(eq(restaurantsTable.id, branchId));
      }
      // Still maintain automatic renewal/expiry, but never bill free subscriptions,
      // including older sessions whose saved rate was nonzero.
      if (!sessions.length || DAILY_RATE_USD === 0) return;
      const currentMonth = monthStart(today);
      for (let from = monthStart(sessions[0].startsOn); from < currentMonth; from = nextMonth(from)) {
        const [issued] = await tx.select({ id: monthlyBillingInvoicesTable.invoiceId }).from(monthlyBillingInvoicesTable)
          .where(and(eq(monthlyBillingInvoicesTable.branchId, branchId), eq(monthlyBillingInvoicesTable.periodStart, from)));
        if (issued) continue;
        const until = monthEnd(from);
        const usage = usageForPeriod(sessions, from, until);
        if (usage.days === 0) continue;
        const issueDate = nextMonth(from);
        const [invoice] = await tx.insert(subscriptionInvoicesTable).values({
          restaurantId: branchId, amount: usage.amount, dueDate: issueDate, status: "pending",
          notes: `فوترة الاستخدام الفعلي للشهر السابق | الفترة: ${from} — ${until} | الأيام: ${usage.days} | السعر اليومي: ${DAILY_RATE_USD} USD | الإصدار: ${issueDate}`,
        }).returning({ id: subscriptionInvoicesTable.id });
        await tx.insert(monthlyBillingInvoicesTable).values({
          invoiceId: invoice.id, branchId, periodStart: from, periodEnd: until, issueDate,
          usageDays: usage.days, dailyRateUsd: DAILY_RATE_USD,
        });
      }
    });
  }
}
