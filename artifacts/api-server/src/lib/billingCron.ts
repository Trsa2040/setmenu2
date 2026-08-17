import cron from "node-cron";
import { eq, and, isNull, lt, sql } from "drizzle-orm";
import { db, restaurantsTable, subscriptionInvoicesTable, branchMessagesTable } from "@workspace/db";
import { logger } from "./logger";

export function firstOfNextMonth(): string {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + 1);
  return d.toISOString().slice(0, 10);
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

export async function generateMonthlyInvoices(): Promise<void> {
  // First, expire any subscriptions whose end date has already passed
  await expireOverdueSubscriptions();

  const dueDate = firstOfNextMonth();
  const monthLabel = new Date().toLocaleDateString("ar-SA", { year: "numeric", month: "long" });

  // All still-active, non-deleted restaurants
  const restaurants = await db
    .select({
      id: restaurantsTable.id,
      name: restaurantsTable.name,
      subscriptionEndsAt: restaurantsTable.subscriptionEndsAt,
    })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.subscriptionStatus, "active"), isNull(restaurantsTable.deletedAt)));

  if (restaurants.length === 0) {
    logger.info("billingCron: no active restaurants, skipping");
    return;
  }

  let created = 0;
  for (const r of restaurants) {
    const notes = `فاتورة اشتراك شهرية — ${monthLabel} | ينتهي الاشتراك: ${r.subscriptionEndsAt}`;

    // Create the invoice
    await db.insert(subscriptionInvoicesTable).values({
      restaurantId: r.id,
      amount: 0,
      dueDate,
      notes,
      status: "pending",
    });

    // Notify via in-app inbox
    await db.insert(branchMessagesTable).values({
      restaurantId: r.id,
      subject: `فاتورة اشتراك ${monthLabel}`,
      body: `مرحباً،\n\nتم إصدار فاتورة اشتراكك الشهرية لشهر ${monthLabel}.\nتاريخ الاستحقاق: ${dueDate}\n\nيرجى التواصل مع الإدارة لتسديد الفاتورة والإبقاء على اشتراكك نشطاً.\n\nشكراً — فريق سيت منيو`,
      isRead: false,
    });

    created++;
  }

  logger.info({ created, dueDate }, "billingCron: monthly invoices generated");
}

export function startBillingCron(): void {
  // Runs at 08:00 on the 1st of every month
  cron.schedule("0 8 1 * *", () => {
    logger.info("billingCron: starting monthly invoice generation");
    generateMonthlyInvoices().catch((err) =>
      logger.error({ err }, "billingCron: failed to generate monthly invoices")
    );
  }, { timezone: "Asia/Riyadh" });

  logger.info("billingCron: scheduled (1st of each month at 08:00 AST)");
}
