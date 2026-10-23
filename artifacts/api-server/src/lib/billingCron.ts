import cron from "node-cron";
import { eq, and, isNull, lt, sql } from "drizzle-orm";
import { db, restaurantsTable, branchMessagesTable } from "@workspace/db";
import { logger } from "./logger";
import { settleUsageBilling } from "./usage-billing";
import { DAILY_RATE_USD } from "./billing-calendar";

/** Authoritative subscription price per calendar day in USD. */
export const DAILY_SUBSCRIPTION_PRICE_USD = DAILY_RATE_USD;

export function firstOfNextMonth(): string {
  // Use Riyadh local date (UTC+3) so invoice dueDate matches the business calendar
  const now = new Date();
  const riyadhNow = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Riyadh" }));
  riyadhNow.setDate(1);
  riyadhNow.setMonth(riyadhNow.getMonth() + 1);
  const y = riyadhNow.getFullYear();
  const m = String(riyadhNow.getMonth() + 1).padStart(2, "0");
  const d = String(riyadhNow.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export async function expireOverdueSubscriptions(): Promise<void> {
  // Find and expire overdue subscriptions
  const expired = await db
    .update(restaurantsTable)
    .set({ subscriptionStatus: "expired" })
    .where(and(
      eq(restaurantsTable.subscriptionStatus, "active"),
      isNull(restaurantsTable.deletedAt),
      sql`${restaurantsTable.subscriptionEndsAt}::date < CURRENT_DATE`,
    ))
    .returning({ id: restaurantsTable.id, name: restaurantsTable.name, subscriptionEndsAt: restaurantsTable.subscriptionEndsAt });

  if (expired.length === 0) return;

  logger.info({ count: expired.length }, "billingCron: expired overdue subscriptions");

  // Notify each affected restaurant via in-app inbox
  for (const r of expired) {
    await db.insert(branchMessagesTable).values({
      restaurantId: r.id,
      subject: "انتهى اشتراكك",
      body: `مرحباً،\n\nانتهى اشتراكك في منصة سيت منيو بتاريخ ${r.subscriptionEndsAt}.\n\nلإعادة تفعيل اشتراكك وإظهار منشأتك للزوار، يرجى التواصل مع الإدارة.\n\nشكراً — فريق سيت منيو`,
      isRead: false,
    });
  }
}

export async function runDailySubscriptionMaintenance(): Promise<void> {
  // Monthly arrears invoices are emitted only for completed months.
  // Reentrant catch-up also covers downtime over a month boundary.
  await settleUsageBilling();
  await expireOverdueSubscriptions();
  logger.info("billingCron: daily subscription maintenance completed");
}

export function startBillingCron(): void {
  // Runs daily shortly after midnight in Riyadh.
  cron.schedule("5 0 * * *", () => {
    logger.info("billingCron: starting daily subscription maintenance");
    runDailySubscriptionMaintenance().catch((err) =>
      logger.error({ err }, "billingCron: daily subscription maintenance failed")
    );
  }, { timezone: "Asia/Riyadh" });

  logger.info("billingCron: scheduled daily at 00:05 AST");
}
