import { boolean, date, index, integer, numeric, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { restaurantsTable, subscriptionInvoicesTable } from "./set-menu";

// Separate from legacy prepaid subscriptions: historical invoices are never reinterpreted.
export const subscriptionPlanTable = pgTable("set_menu_subscription_plan", {
  id: integer("id").primaryKey().default(1),
  currency: text("currency").notNull().default("SAR"),
  dailyRate: numeric("daily_rate", { precision: 14, scale: 2, mode: "number" }).notNull().default(37.5),
  taxInclusive: boolean("tax_inclusive").notNull().default(true),
});

export const branchBillingPreferencesTable = pgTable("set_menu_branch_billing_preferences", {
  branchId: integer("branch_id").primaryKey().references(() => restaurantsTable.id, { onDelete: "cascade" }),
  mode: text("mode").notNull().default("monthly_auto"),
  customDays: integer("custom_days"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const billingSessionsTable = pgTable("set_menu_billing_sessions", {
  id: serial("id").primaryKey(),
  branchId: integer("branch_id").notNull().references(() => restaurantsTable.id, { onDelete: "cascade" }),
  mode: text("mode").notNull(),
  startsOn: date("starts_on").notNull(),
  plannedEndsOn: date("planned_ends_on"),
  stoppedOn: date("stopped_on"),
  // NULL denotes sessions created before usage billing was enabled. Never bill them.
  pricingKind: text("pricing_kind").$type<"standard" | "free">(),
  dailyRateUsd: integer("daily_rate_usd").notNull(),
  dailyRate: numeric("daily_rate", { precision: 14, scale: 2, mode: "number" }),
  currency: text("currency").notNull().default("SAR"),
  taxInclusive: boolean("tax_inclusive").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [index("idx_billing_sessions_branch").on(t.branchId)]);

export const monthlyBillingInvoicesTable = pgTable("set_menu_monthly_billing_invoices", {
  invoiceId: integer("invoice_id").primaryKey().references(() => subscriptionInvoicesTable.id, { onDelete: "cascade" }),
  branchId: integer("branch_id").notNull().references(() => restaurantsTable.id, { onDelete: "cascade" }),
  periodStart: date("period_start").notNull(),
  periodEnd: date("period_end").notNull(),
  issueDate: date("issue_date").notNull(),
  usageDays: integer("usage_days").notNull(),
  dailyRateUsd: integer("daily_rate_usd").notNull(),
  dailyRate: numeric("daily_rate", { precision: 14, scale: 2, mode: "number" }),
  currency: text("currency").notNull().default("SAR"),
}, t => [uniqueIndex("uq_monthly_billing_branch_period_currency").on(t.branchId, t.periodStart, t.currency)]);
