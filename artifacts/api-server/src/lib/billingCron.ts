import cron from "node-cron";
import { eq, and, isNull, lt, sql } from "drizzle-orm";
import { db, adsTable, restaurantsTable, branchMessagesTable } from "@workspace/db";
import { logger } from "./logger";
import { settleUsageBilling } from "./usage-billing";
import { businessDate, DAILY_RATE_USD, nextMonth } from "./billing-calendar";

/** Deprecated compatibility value for historical USD clients, not the active plan rate. */
export const DAILY_SUBSCRIPTION_PRICE_USD = DAILY_RATE_USD;

export function firstOfNextMonth(): string {
  return nextMonth(businessDate());
}

export async function expireOverdueSubscriptions(): Promise<void> {
  // Find and expire overdue subscriptions
  const expired = await db
    .update(restaurantsTable)
    .set({ subscriptionStatus: "expired" })
    .where(and(
      eq(restaurantsTable.subscriptionStatus, "active"),
      isNull(restaurantsTable.deletedAt),
      lt(restaurantsTable.subscriptionEndsAt, businessDate()),
    ))
    .returning({ id: restaurantsTable.id, name: restaurantsTable.name, subscriptionEndsAt: restaurantsTable.subscriptionEndsAt });

  if (expired.length === 0) return;

  logger.info({ count: expired.length }, "billingCron: expired overdue subscriptions");

  // Notify each affected restaurant via in-app inbox
  for (const r of expired) {
    await db.execute(sql`INSERT INTO ${branchMessagesTable} (restaurant_id, subject, body, is_read)
      VALUES (${r.id}, 'انتهى اشتراكك', ${`انتهى اشتراكك بتاريخ ${r.subscriptionEndsAt}. يمكنك مراجعة السعر وإعادة التفعيل من لوحة المنشأة.`}, false)`)
      .catch(err => logger.error({ err, restaurantId: r.id }, "Could not send subscription expiry notice"));
  }
}

export async function expireOverdueAds(): Promise<number> {
  const expired = await db
    .update(adsTable)
    .set({ status: "ended", isActive: false })
    .where(and(
      eq(adsTable.status, "active"),
      lt(adsTable.endDate, businessDate()),
    ))
    .returning({ id: adsTable.id });

  if (expired.length > 0) {
    logger.info({ count: expired.length }, "billingCron: expired overdue ads");
  }
  return expired.length;
}

export async function runDailySubscriptionMaintenance(): Promise<void> {
  // Monthly arrears invoices are emitted only for completed months.
  // Reentrant catch-up also covers downtime over a month boundary.
  await settleUsageBilling();
  await expireOverdueSubscriptions();
  await expireOverdueAds();
  logger.info("billingCron: daily subscription maintenance completed");
}

export function startBillingCron(): void {
  // Expire any overdue ads immediately on startup and hourly thereafter.
  expireOverdueAds().catch((err) =>
    logger.error({ err }, "billingCron: startup ad expiration failed")
  );
  cron.schedule("0 * * * *", () => {
    expireOverdueAds().catch((err) =>
      logger.error({ err }, "billingCron: hourly ad expiration failed")
    );
  }, { timezone: "Asia/Riyadh" });

  // Runs daily shortly after midnight in Riyadh.
  cron.schedule("5 0 * * *", () => {
    logger.info("billingCron: starting daily subscription maintenance");
    runDailySubscriptionMaintenance().catch((err) =>
      logger.error({ err }, "billingCron: daily subscription maintenance failed")
    );
  }, { timezone: "Asia/Riyadh" });

  logger.info("billingCron: scheduled daily at 00:05 AST and hourly ad expiry");
}
