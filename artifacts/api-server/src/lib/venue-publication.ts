import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { billingSessionsTable, branchBillingPreferencesTable, db, restaurantsTable, subscriptionPlanTable } from "@workspace/db";
import { addDays, businessDate, monthEnd, nextMonth } from "./billing-calendar";
import { BillingError, closeBillingSessions } from "./usage-billing";
import { subscriptionRequirementsError } from "./subscriptionRequirements";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Branch = typeof restaurantsTable.$inferSelect;

export const publicationStartedSql = () =>
  sql`(${restaurantsTable.startDate} IS NULL OR ${restaurantsTable.startDate} <= ${businessDate()}::date)`;

export function validPublicationDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= "2000-01-01" && value <= "9998-12-31"
    && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
    && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

/**
 * Caller holds the branch row lock. Approval, publication date, and its immutable
 * billing snapshot are committed together. Repeated approval must not restart billing.
 */
export async function approvePublication(tx: Transaction, branch: Branch, startDate: string, today = businessDate()) {
  if (!validPublicationDate(startDate)) throw new BillingError(400, "تاريخ البدء غير صالح / Invalid start date");
  const sessions = await tx.select().from(billingSessionsTable)
    .where(and(eq(billingSessionsTable.branchId, branch.id), isNull(billingSessionsTable.stoppedOn)))
    .orderBy(asc(billingSessionsTable.id));
  const entitled = branch.subscriptionStatus === "active" && branch.subscriptionEndsAt >= today;
  const served = entitled && (sessions.length === 0 || sessions.some(s => s.startsOn <= today && (!s.plannedEndsOn || s.plannedEndsOn >= today)));
  const unchanged = entitled && branch.startDate === startDate;
  if (startDate < today && !unchanged) {
    throw new BillingError(400, "لا يمكن تأريخ رسوم جديدة بأثر رجعي / New charges cannot be backdated");
  }
  if (served && startDate !== (branch.startDate ?? today)) {
    throw new BillingError(409, "لا يمكن تغيير تاريخ اشتراك بدأ بالفعل. أوقف الاشتراك أولاً / Stop the running subscription before scheduling a new start");
  }
  if (!unchanged && !served) {
    const error = await subscriptionRequirementsError(branch);
    if (error) throw new BillingError(400, error);
    const [plan] = await tx.select().from(subscriptionPlanTable).where(eq(subscriptionPlanTable.id, 1)).for("share");
    if (!plan) throw new BillingError(503, "Subscription billing settings are unavailable");
    const [preferences] = await tx.select().from(branchBillingPreferencesTable).where(eq(branchBillingPreferencesTable.branchId, branch.id));
    const mode = preferences?.mode ?? "monthly_auto";
    if (mode === "custom_days" && (!preferences?.customDays || preferences.customDays < 1 || preferences.customDays > 365)) {
      throw new BillingError(400, "حدد مدة الاشتراك المخصصة قبل الاعتماد / Set a valid custom subscription duration before approval");
    }
    const endsOn = mode === "custom_days" ? addDays(startDate, preferences!.customDays! - 1) : null;
    await closeBillingSessions(tx, branch.id, today);
    await tx.insert(billingSessionsTable).values({
      branchId: branch.id, mode, startsOn: startDate, plannedEndsOn: endsOn,
      pricingKind: "standard", dailyRateUsd: 0, dailyRate: plan.dailyRate,
      currency: plan.currency, taxInclusive: plan.taxInclusive,
    });
    await tx.update(restaurantsTable).set({
      subscriptionStatus: "active", subscriptionEndsAt: endsOn ?? monthEnd(nextMonth(startDate)),
    }).where(eq(restaurantsTable.id, branch.id));
  }
  const [updated] = await tx.update(restaurantsTable).set({
    startDate, approvalStatus: "approved", requiresReApproval: false, rejectionReason: null, updatedAt: new Date(),
  }).where(eq(restaurantsTable.id, branch.id)).returning();
  return updated;
}
