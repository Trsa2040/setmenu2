import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import { writeFile } from "node:fs/promises";
import { and, eq } from "drizzle-orm";
import { billingSessionsTable, citiesTable, db, monthlyBillingInvoicesTable, ownerAccountsTable, restaurantsTable, subscriptionInvoicesTable } from "@workspace/db";
import { addDays, businessDate, monthEnd, nextMonth, usageForPeriod } from "../lib/billing-calendar";
import { branchBilling, ensureBillingSchema, settleUsageBilling, updateUsageSubscription } from "../lib/usage-billing";
import { subscriptionRequirementsError } from "../lib/subscriptionRequirements";
import ownerBillingRouter from "../routes/owner-billing";
import ownerInvoicePdfRouter from "../routes/owner-invoice-pdf";
import { createInvoicePdf } from "../lib/invoice-pdf";

vi.mock("../lib/subscriptionRequirements", () => ({ subscriptionRequirementsError: vi.fn(async () => null) }));
vi.mock("../lib/ipRateLimiter", () => ({ allowRequest: () => true, ipKey: (scope: string) => scope }));

describe("Billing calendar and daily usage", () => {
  it("uses Riyadh calendar dates and Gregorian month boundaries", () => {
    expect(businessDate(new Date("2026-10-31T21:00:00Z"))).toBe("2026-11-01");
    expect(nextMonth("2026-12-15")).toBe("2027-01-01");
    expect(monthEnd("2024-02-03")).toBe("2024-02-29");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("counts activation/stop day once and never double-bills a same-day restart", () => {
    const result = usageForPeriod([
      { startsOn: "2026-10-10", stoppedOn: "2026-10-12", plannedEndsOn: null, dailyRateUsd: 10 },
      { startsOn: "2026-10-12", stoppedOn: null, plannedEndsOn: "2026-10-15", dailyRateUsd: 10 },
    ], "2026-10-01", "2026-10-31");
    expect(result).toEqual({ days: 6, amount: 60 });
  });
  it("splits custom sessions across months and clips to actual stop", () => {
    const sessions = [{ startsOn: "2024-02-28", stoppedOn: "2024-03-02", plannedEndsOn: "2024-03-10", dailyRateUsd: 10 }];
    expect(usageForPeriod(sessions, "2024-02-01", "2024-02-29")).toEqual({ days: 2, amount: 20 });
    expect(usageForPeriod(sessions, "2024-03-01", "2024-03-31")).toEqual({ days: 2, amount: 20 });
  });
});

describe("Persisted arrears billing and authorization", () => {
  let ownerId: number, branchId: number, cityId: number;
  let server: Server, base: string;
  beforeAll(async () => {
    await ensureBillingSchema();
    const [city] = await db.select({ id: citiesTable.id }).from(citiesTable).limit(1);
    cityId = city.id;
    const [owner] = await db.insert(ownerAccountsTable).values({
      name: "Billing integration fixture", email: `billing-unit-${crypto.randomUUID()}@example.test`, passwordHash: "not-a-login",
    }).returning();
    ownerId = owner.id;
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      req.session = { ownerAccountId: req.headers["x-foreign-owner"] ? 2147483000 : ownerId } as typeof req.session;
      next();
    });
    app.use("/api", ownerBillingRouter);
    app.use("/api", ownerInvoicePdfRouter);
    server = app.listen(0, "127.0.0.1");
    await new Promise<void>(resolve => server.once("listening", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Test server unavailable");
    base = `http://127.0.0.1:${address.port}/api`;
  });
  beforeEach(async () => {
    vi.mocked(subscriptionRequirementsError).mockResolvedValue(null);
    const [branch] = await db.insert(restaurantsTable).values({
      ownerAccountId: ownerId, cityId, name: "Billing fixture", logoUrl: "/fixture.webp", summary: "",
      phone: "0500000000", googleMapsUrl: "", approvalStatus: "approved", subscriptionStatus: "expired", subscriptionEndsAt: "2020-01-01",
    }).returning();
    branchId = branch.id;
  });
  afterEach(async () => {
    await db.delete(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.restaurantId, branchId));
    await db.delete(restaurantsTable).where(eq(restaurantsTable.id, branchId));
  });
  afterAll(async () => {
    await new Promise<void>(resolve => server.close(() => resolve()));
    await db.delete(ownerAccountsTable).where(eq(ownerAccountsTable.id, ownerId));
  });
  it("defaults to automatic; activation creates a usage session, not an upfront invoice", async () => {
    expect((await branchBilling(branchId)).mode).toBe("monthly_auto");
    await updateUsageSubscription(branchId, ownerId, "extend", "monthly_auto");
    expect(await db.select().from(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.restaurantId, branchId))).toHaveLength(0);
    const billing = await branchBilling(branchId);
    expect(billing.activeSession).toMatchObject({ mode: "monthly_auto", endsOn: null, daysUsed: 1 });
    expect(billing).toMatchObject({ dailyRateUsd: 0, currentMonthAmount: 0, nextInvoiceOn: null });
    const [session] = await db.select().from(billingSessionsTable).where(eq(billingSessionsTable.branchId, branchId));
    expect(session.dailyRateUsd).toBe(0);
  });
  it("serializes concurrent activation requests so only one session is created", async () => {
    const results = await Promise.allSettled([
      updateUsageSubscription(branchId, ownerId, "extend", "monthly_auto"),
      updateUsageSubscription(branchId, ownerId, "extend", "monthly_auto"),
    ]);
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
    expect(await db.select().from(billingSessionsTable).where(eq(billingSessionsTable.branchId, branchId))).toHaveLength(1);
  });
  it("never invents a custom duration and retains the mandatory attachments gate", async () => {
    await expect(updateUsageSubscription(branchId, ownerId, "extend", "custom_days")).rejects.toThrow();
    vi.mocked(subscriptionRequirementsError).mockResolvedValue("missing attachments");
    await expect(updateUsageSubscription(branchId, ownerId, "extend", "monthly_auto")).rejects.toThrow("missing attachments");
  });
  it("ends custom sessions on the chosen inclusive date; stopping does not create an invoice", async () => {
    const updated = await updateUsageSubscription(branchId, ownerId, "extend", "custom_days", 5);
    expect(updated.subscriptionEndsAt).toBe(addDays(businessDate(), 4));
    await updateUsageSubscription(branchId, ownerId, "stop");
    expect((await branchBilling(branchId)).activeSession).toBeNull();
    expect(await db.select().from(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.restaurantId, branchId))).toHaveLength(0);
  });
  it("never bills free subscriptions, even for older paid-rate sessions or concurrent catch-up", async () => {
    await db.update(restaurantsTable).set({ subscriptionStatus: "active" }).where(eq(restaurantsTable.id, branchId));
    await db.insert(billingSessionsTable).values({ branchId, mode: "custom_days", startsOn: "2024-01-30", plannedEndsOn: "2024-02-02", stoppedOn: "2024-02-02", dailyRateUsd: 10 });
    await settleUsageBilling("2024-01-31", [branchId]);
    expect(await db.select().from(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.restaurantId, branchId))).toHaveLength(0);
    await Promise.all([settleUsageBilling("2024-03-01", [branchId]), settleUsageBilling("2024-03-01", [branchId])]);
    const invoices = await db.select().from(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.restaurantId, branchId));
    expect(invoices).toHaveLength(0);
    const periods = await db.select().from(monthlyBillingInvoicesTable).where(eq(monthlyBillingInvoicesTable.branchId, branchId));
    expect(periods).toHaveLength(0);
    expect(await branchBilling(branchId, "2024-02-01")).toMatchObject({ dailyRateUsd: 0, currentMonthAmount: 0, nextInvoiceOn: null });
  });
  it("carries automatic usage across a month boundary without expiring it", async () => {
    await db.update(restaurantsTable).set({ subscriptionStatus: "active", subscriptionEndsAt: "2024-01-31" }).where(eq(restaurantsTable.id, branchId));
    await db.insert(billingSessionsTable).values({ branchId, mode: "monthly_auto", startsOn: "2024-01-31", dailyRateUsd: 10 });
    await settleUsageBilling("2024-02-01", [branchId]);
    const [branch] = await db.select().from(restaurantsTable).where(eq(restaurantsTable.id, branchId));
    expect(branch.subscriptionStatus).toBe("active");
    expect(branch.subscriptionEndsAt).toBe("2024-03-31");
    expect(await db.select().from(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.restaurantId, branchId))).toHaveLength(0);
  });
  it("preserves historical invoices and their amounts when free maintenance runs", async () => {
    await db.update(restaurantsTable).set({ subscriptionStatus: "active" }).where(eq(restaurantsTable.id, branchId));
    await db.insert(billingSessionsTable).values({ branchId, mode: "monthly_auto", startsOn: "2024-01-01", dailyRateUsd: 10 });
    const [original] = await db.insert(subscriptionInvoicesTable).values({
      restaurantId: branchId, amount: 310, dueDate: "2024-02-01", status: "pending", notes: "Historical invoice",
    }).returning();
    await settleUsageBilling("2024-03-01", [branchId]);
    const invoices = await db.select().from(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.restaurantId, branchId));
    expect(invoices).toHaveLength(1);
    expect(invoices[0]).toMatchObject({ id: original.id, amount: 310, status: "pending", notes: "Historical invoice" });
  });
  it("persists preferences, validates custom days, and denies foreign owner access", async () => {
    const url = `${base}/owner/branches/${branchId}/billing`;
    const save = await fetch(url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: "custom_days", customDays: 12 }) });
    expect(save.status).toBe(200);
    expect(await (await fetch(url)).json()).toMatchObject({ mode: "custom_days", customDays: 12 });
    expect((await fetch(url, { headers: { "x-foreign-owner": "1" } })).status).not.toBe(200);
    expect((await fetch(url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: "custom_days" }) })).status).toBe(400);
  });
  it("returns a real invoice PDF and denies a different owner", async () => {
    const [invoice] = await db.insert(subscriptionInvoicesTable).values({ restaurantId: branchId, amount: 20, dueDate: "2024-02-01", notes: "fixture" }).returning();
    const url = `${base}/owner/invoices/subscription/${invoice.id}/pdf?language=ar`;
    const response = await fetch(url);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/pdf");
    expect(Buffer.from(await response.arrayBuffer()).subarray(0, 5).toString()).toBe("%PDF-");
    expect((await fetch(url, { headers: { "x-foreign-owner": "1" } })).status).not.toBe(200);
  });
});

it("generates an Arabic PDF with Western invoice numbers and an embedded Arabic font", async () => {
  const bytes = await createInvoicePdf({ number: "SM-SUB-000123", branchName: "مطعم الاختبار", amount: 30, status: "paid", issueDate: "2026-11-01", dueDate: "2026-11-01", periodStart: "2026-10-01", periodEnd: "2026-10-31", usageDays: 3, dailyRateUsd: 10, notes: null }, "ar");
  await writeFile("/tmp/set-menu-billing-preview.pdf", bytes);
  expect(bytes.length).toBeGreaterThan(5000);
});
