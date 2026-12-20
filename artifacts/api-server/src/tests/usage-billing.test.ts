import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import { writeFile } from "node:fs/promises";
import { and, eq } from "drizzle-orm";
import { adminAccountsTable, adminAuditLogTable, adInvoicesTable, adsTable, billingSessionsTable, branchMessagesTable, citiesTable, db, monthlyBillingInvoicesTable, ownerAccountsTable, restaurantsTable, subscriptionInvoicesTable } from "@workspace/db";
import { addDays, businessDate, monthEnd, nextMonth, usageForPeriod } from "../lib/billing-calendar";
import { branchBilling, changeUsageSubscription, ensureBillingSchema, settleUsageBilling, updateUsageSubscription } from "../lib/usage-billing";
import { subscriptionRequirementsError } from "../lib/subscriptionRequirements";
import ownerBillingRouter from "../routes/owner-billing";
import ownerInvoicePdfRouter from "../routes/owner-invoice-pdf";
import adminRouter from "../routes/admin";
import adsRouter from "../routes/ads";
import ownerRouter from "../routes/owner";
import restaurantRouter from "../routes/restaurants";
import { validPublicationDate } from "../lib/venue-publication";
import { createInvoicePdf } from "../lib/invoice-pdf";
import { calculateInvoiceDiscount, ensureInvoiceDiscountSchema, paidInvoiceCurrencyTotals } from "../lib/invoice-discounts";
import { logger } from "../lib/logger";

vi.mock("../lib/subscriptionRequirements", () => ({ subscriptionRequirementsError: vi.fn(async () => null) }));
vi.mock("../lib/ipRateLimiter", () => ({ allowRequest: () => true, ipKey: (scope: string) => scope }));
vi.mock("../lib/setMenuSeed", () => ({ ensureSetMenuSeeded: async () => undefined }));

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
    expect(result).toEqual({ days: 6, billableDays: 6, amount: 60 });
  });
  it("splits custom sessions across months and clips to actual stop", () => {
    const sessions = [{ startsOn: "2024-02-28", stoppedOn: "2024-03-02", plannedEndsOn: "2024-03-10", dailyRateUsd: 10 }];
    expect(usageForPeriod(sessions, "2024-02-01", "2024-02-29")).toEqual({ days: 2, billableDays: 2, amount: 20 });
    expect(usageForPeriod(sessions, "2024-03-01", "2024-03-31")).toEqual({ days: 2, billableDays: 2, amount: 20 });
  });
});

describe("Persisted arrears billing and authorization", () => {
  let ownerId: number, branchId: number, cityId: number;
  const admins = new Map<string, number>();
  let server: Server, base: string;
  beforeAll(async () => {
    await ensureBillingSchema();
    await ensureInvoiceDiscountSchema();
    const [city] = await db.select({ id: citiesTable.id }).from(citiesTable).limit(1);
    cityId = city.id;
    const [owner] = await db.insert(ownerAccountsTable).values({
      name: "Billing integration fixture", email: `billing-unit-${crypto.randomUUID()}@example.test`, passwordHash: "not-a-login",
    }).returning();
    ownerId = owner.id;
    for (const role of ["super_admin", "finance_manager", "support_agent", "verifier", "ads_specialist"]) {
      const [admin] = await db.insert(adminAccountsTable).values({
        name: `Billing test ${role}`, email: `test-billing-${crypto.randomUUID()}@example.test`, passwordHash: "not-a-login", role,
      }).returning();
      admins.set(role, admin.id);
    }
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      const adminRole = typeof req.headers["x-billing-test-role"] === "string" ? req.headers["x-billing-test-role"] : "";
      req.session = (req.headers["x-public-test"] ? {} : adminRole ? { adminAccountId: admins.get(adminRole), adminRole }
        : { ownerAccountId: req.headers["x-foreign-owner"] ? 2147483000 : ownerId }) as typeof req.session;
      req.log = logger;
      next();
    });
    app.use("/api", ownerBillingRouter);
    app.use("/api", ownerInvoicePdfRouter);
    app.use("/api", ownerRouter);
    app.use("/api", adsRouter);
    app.use("/api", restaurantRouter);
    app.use("/api", adminRouter);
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
    vi.useRealTimers();
    await db.delete(adInvoicesTable).where(eq(adInvoicesTable.restaurantId, branchId));
    await db.delete(adsTable).where(eq(adsTable.restaurantId, branchId));
    await db.delete(branchMessagesTable).where(eq(branchMessagesTable.restaurantId, branchId));
    await db.delete(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.restaurantId, branchId));
    await db.delete(restaurantsTable).where(eq(restaurantsTable.id, branchId));
  });
  afterAll(async () => {
    await new Promise<void>(resolve => server.close(() => resolve()));
    for (const adminId of admins.values()) {
      await db.delete(adminAuditLogTable).where(eq(adminAuditLogTable.adminId, adminId));
      await db.delete(adminAccountsTable).where(eq(adminAccountsTable.id, adminId));
    }
    await db.delete(ownerAccountsTable).where(eq(ownerAccountsTable.id, ownerId));
  });
  const mutate = (path: string, body: object, role?: string, method = "PATCH") => fetch(`${base}${path}`, {
    method, headers: { "Content-Type": "application/json", ...(role ? { "x-billing-test-role": role } : {}) }, body: JSON.stringify(body),
  });
  const pendingAd = async (endDate = businessDate()) => {
    const [ad] = await db.insert(adsTable).values({
      restaurantId: branchId, cityId, imageUrl: "/fixture-ad.webp", title: "Discount approval fixture",
      status: "paused", isActive: false, startDate: addDays(businessDate(), -2), endDate,
    }).returning();
    return ad.id;
  };
  const adInvoice = (adId: number, extra: object = {}, role = "super_admin") => mutate("/admin/ad-invoices", {
    adId, restaurantId: branchId, amount: 100, dueDate: nextMonth(businessDate()), ...extra,
  }, role, "POST");
  it("defaults new ad invoices to SAR, retains USD invoices, and separates paid currency totals", async () => {
    const adId = await pendingAd();
    const [legacy] = await db.insert(adInvoicesTable).values({
      adId, restaurantId: branchId, amount: 125, currency: "USD", status: "paid", dueDate: nextMonth(businessDate()),
    }).returning();
    const response = await adInvoice(adId, { approveAd: true, discount: { method: "percentage", value: 10 } });
    expect(response.status).toBe(201);
    const created = await response.json() as { id: number };
    expect(created).toMatchObject({ status: "pending", currency: "SAR", amount: 90, discount: { subtotal: 100, total: 90 } });
    // Before payment is settled, only the legacy paid USD invoice appears in paid totals
    expect(await paidInvoiceCurrencyTotals(branchId)).toEqual([
      { currency: "USD", amount: 125 },
    ]);
    await db.update(adInvoicesTable).set({ status: "paid", paidAt: new Date() }).where(eq(adInvoicesTable.id, created.id));
    expect(await paidInvoiceCurrencyTotals(branchId)).toEqual([
      { currency: "SAR", amount: 90 }, { currency: "USD", amount: 125 },
    ]);
    const ownerResponse = await fetch(`${base}/owner/invoices?type=ad`);
    expect(ownerResponse.status).toBe(200);
    expect(await ownerResponse.json()).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: legacy.id, currency: "USD", amount: 125 }),
      expect.objectContaining({ id: created.id, currency: "SAR", amount: 90 }),
    ]));
    await ensureBillingSchema();
    const [retained] = await db.select().from(adInvoicesTable).where(eq(adInvoicesTable.id, legacy.id));
    expect(retained).toMatchObject({ currency: "USD", amount: 125 });
    const csvResponse = await fetch(`${base}/admin/export/invoices`, { headers: { "x-billing-test-role": "super_admin" } });
    expect(csvResponse.status).toBe(200);
    const csvBytes = new Uint8Array(await csvResponse.arrayBuffer());
    expect([...csvBytes.slice(0, 3)]).toEqual([239, 187, 191]);
    const rows = new TextDecoder().decode(csvBytes).split(/\r?\n/);
    expect(rows[0]).toContain("currency");
    const sarRow = rows.find(row => row.includes(`SM-AD-${String(created.id).padStart(6, "0")}`));
    const usdRow = rows.find(row => row.includes(`SM-AD-${String(legacy.id).padStart(6, "0")}`));
    expect(sarRow).toContain("SAR"); expect(sarRow).not.toContain("$");
    expect(usdRow).toContain("USD"); expect(usdRow).not.toContain("$");
  });
  it.each([{ method: "fixed", value: 5.5, total: 94.5 }, { method: "percentage", value: 12.5, total: 87.5 }, { method: "percentage", value: 100, total: 0 }])(
    "applies $method $value before atomic ad approval and invoice issuance", async ({ method, value, total }) => {
      const adId = await pendingAd();
      const response = await adInvoice(adId, { approveAd: true, discount: { method, value } });
      expect(response.status).toBe(201);
      expect(await response.json()).toMatchObject({ status: "pending", currency: "SAR", amount: total, discount: { method, value, subtotal: 100, total } });
      const [ad] = await db.select().from(adsTable).where(eq(adsTable.id, adId));
      const [invoice] = await db.select().from(adInvoicesTable).where(eq(adInvoicesTable.adId, adId));
      expect(ad).toMatchObject({ status: "active", isActive: true });
      expect(invoice.amount).toBe(100);
      expect(invoice.discount?.total).toBe(total);
      expect(invoice.paidAt).toBeNull();
      expect((await adInvoice(adId, { approveAd: true })).status).toBe(409);
      expect(await db.select().from(adInvoicesTable).where(eq(adInvoicesTable.adId, adId))).toHaveLength(1);
    },
  );
  it("preserves paused ads when issuing a discounted pending invoice, and blocks duplicate approval", async () => {
    const adId = await pendingAd();
    const response = await adInvoice(adId, { discount: { method: "fixed", value: 10 } });
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ status: "pending", amount: 90, discount: { subtotal: 100, total: 90 } });
    expect((await adInvoice(adId, { approveAd: true })).status).toBe(409);
    const [ad] = await db.select().from(adsTable).where(eq(adsTable.id, adId));
    expect(ad.status).toBe("paused");
    expect(ad.isActive).toBe(false);
  });
  it("rejects unauthorized, excessive, and expired-ad discounts without approving or invoicing", async () => {
    const adId = await pendingAd(addDays(businessDate(), -1));
    expect((await adInvoice(adId, { approveAd: true, discount: { method: "fixed", value: 10 } }, "ads_specialist")).status).toBe(403);
    expect((await adInvoice(adId, { approveAd: true, discount: { method: "fixed", value: 101 } })).status).toBe(400);
    expect((await adInvoice(adId, { approveAd: true, discount: { method: "percentage", value: 101 } })).status).toBe(400);
    expect((await adInvoice(adId, { approveAd: true, discount: { method: "fixed", value: 10 } })).status).toBe(409);
    const [ad] = await db.select().from(adsTable).where(eq(adsTable.id, adId));
    expect(ad.status).toBe("paused");
    expect(await db.select().from(adInvoicesTable).where(eq(adInvoicesTable.adId, adId))).toHaveLength(0);
  });
  it("validates real ISO start dates with Western digits", () => {
    expect(validPublicationDate("2028-02-29")).toBe(true);
    for (const invalid of ["2027-02-29", "2026-02-30", "2026-13-01", "٢٠٢٦-١٢-٠١", "2026-12-01T00:00:00Z", ""]) {
      expect(validPublicationDate(invalid)).toBe(false);
    }
  });
  it("saves approval and its future paid session atomically, publishes at Riyadh midnight, and charges from that date only", async () => {
    const today = businessDate();
    const startDate = addDays(today, 3);
    await db.update(restaurantsTable).set({ approvalStatus: "pending" }).where(eq(restaurantsTable.id, branchId));
    const path = `/admin/restaurants/${branchId}/approval`;
    expect((await mutate(path, { approvalStatus: "approved" }, "super_admin")).status).toBe(400);
    expect((await mutate(path, { approvalStatus: "approved", startDate }, "verifier")).status).toBe(403);
    expect((await mutate(path, { approvalStatus: "approved", startDate: addDays(today, -1) }, "super_admin")).status).toBe(400);
    expect((await mutate(path, { approvalStatus: "approved", startDate: "2027-02-30" }, "super_admin")).status).toBe(400);
    const approval = await mutate(path, { approvalStatus: "approved", startDate }, "super_admin");
    expect(approval.status).toBe(200);
    expect(await approval.json()).toMatchObject({ approvalStatus: "approved", startDate, subscriptionStatus: "active" });
    expect((await mutate(path, { approvalStatus: "approved", startDate }, "super_admin")).status).toBe(200);
    const sessions = await db.select().from(billingSessionsTable).where(eq(billingSessionsTable.branchId, branchId));
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({ startsOn: startDate, dailyRate: 37.5, currency: "SAR", pricingKind: "standard", taxInclusive: true });
    expect(await branchBilling(branchId, today)).toMatchObject({ scheduledStartsOn: startDate, currentEndsOn: null, currentMonthAmount: 0, currentMonthDays: 0 });
    const full = await fetch(`${base}/admin/restaurants/${branchId}/full`, { headers: { "x-billing-test-role": "super_admin" } });
    expect((await full.json() as { startDate: string }).startDate).toBe(startDate);
    const owner = await fetch(`${base}/owner/branches`);
    expect((await owner.json() as { id: number; startDate: string }[]).find(b => b.id === branchId)?.startDate).toBe(startDate);
    const visitor = () => fetch(`${base}/restaurants/${branchId}`, { headers: { "x-public-test": "1" } });
    expect((await visitor()).status).toBe(404);
    await db.insert(adsTable).values({
      restaurantId: branchId, cityId, imageUrl: "/fixture-ad.webp", title: "Scheduled fixture ad",
      startDate: today, endDate: addDays(startDate, 10),
    });
    const publicAds = () => fetch(`${base}/ads?restaurantId=${branchId}`, { headers: { "x-public-test": "1" } });
    expect(await (await publicAds()).json()).toEqual([]);
    const publicMenu = () => fetch(`${base}/restaurants/${branchId}/menu-items`, { headers: { "x-public-test": "1" } });
    expect((await publicMenu()).status).toBe(404);
    await settleUsageBilling(today, [branchId]);
    expect(await db.select().from(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.restaurantId, branchId))).toHaveLength(0);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${startDate}T00:00:00+03:00`).getTime() - 1);
    expect((await visitor()).status).toBe(404);
    vi.setSystemTime(new Date(`${startDate}T00:00:00+03:00`));
    expect((await visitor()).status).toBe(200);
    expect((await (await publicAds()).json() as unknown[])).toHaveLength(1);
    expect((await publicMenu()).status).toBe(200);
    const billing = await branchBilling(branchId, startDate);
    expect(billing.currentMonthAmount).toBe(37.5);
    expect(billing.activeSession?.startsOn).toBe(startDate);
    expect(billing.scheduledStartsOn).toBeNull();
  });
  it("cancels a future approval without charging even one day after its original start", async () => {
    const today = businessDate(), startDate = nextMonth(nextMonth(today));
    const path = `/admin/restaurants/${branchId}/approval`;
    expect((await mutate(path, { approvalStatus: "approved", startDate }, "super_admin")).status).toBe(200);
    await settleUsageBilling(today, [branchId]);
    const [futureBranch] = await db.select().from(restaurantsTable).where(eq(restaurantsTable.id, branchId));
    expect(futureBranch.subscriptionEndsAt >= startDate).toBe(true);
    expect((await branchBilling(branchId, today)).scheduledStartsOn).toBe(startDate);
    expect((await mutate(path, { approvalStatus: "hidden" }, "super_admin")).status).toBe(200);
    await settleUsageBilling(nextMonth(nextMonth(startDate)), [branchId]);
    expect(await db.select().from(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.restaurantId, branchId))).toHaveLength(0);
    const sessions = await db.select().from(billingSessionsTable).where(eq(billingSessionsTable.branchId, branchId));
    expect(usageForPeriod(sessions.map(s => ({ ...s, dailyRateUsd: s.dailyRate ?? 0 })), today, addDays(startDate, 10)).amount).toBe(0);
  });
  it("moves an unstarted schedule safely and refuses moving already-served usage", async () => {
    const today = businessDate(), original = addDays(today, 5), next = addDays(today, 7);
    const path = `/admin/restaurants/${branchId}/approval`;
    expect((await mutate(path, { approvalStatus: "approved", startDate: original }, "super_admin")).status).toBe(200);
    expect((await mutate(path, { approvalStatus: "approved", startDate: next }, "super_admin")).status).toBe(200);
    expect((await branchBilling(branchId, today)).scheduledStartsOn).toBe(next);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${next}T12:00:00+03:00`));
    expect((await mutate(path, { approvalStatus: "approved", startDate: addDays(next, 1) }, "super_admin")).status).toBe(409);
    expect((await branchBilling(branchId, next)).currentMonthAmount).toBe(37.5);
  });
  it("enforces real endpoint permissions, defaults to standard and keeps invoices separate from activation", async () => {
    const path = `/admin/restaurants/${branchId}/subscription`;
    expect((await mutate(path, { subscriptionStatus: "active", pricingKind: "free" }, "finance_manager")).status).toBe(403);
    expect((await mutate(path, { subscriptionStatus: "active" }, "support_agent")).status).toBe(403);
    expect((await mutate(path, { subscriptionStatus: "active" }, "finance_manager")).status).toBe(200);
    expect((await branchBilling(branchId)).currentPricingKind).toBe("standard");
    expect((await mutate(path, { subscriptionStatus: "active", pricingKind: "free" }, "super_admin")).status).toBe(200);
    expect((await branchBilling(branchId)).currentPricingKind).toBe("free");
    expect((await mutate("/admin/subscription-invoices", {}, "super_admin", "POST")).status).toBe(409);
    const [legacy] = await db.insert(subscriptionInvoicesTable).values({ restaurantId: branchId, amount: 30, status: "pending", dueDate: "2024-01-01" }).returning();
    const [before] = await db.select().from(restaurantsTable).where(eq(restaurantsTable.id, branchId));
    expect((await mutate(`/admin/subscription-invoices/${legacy.id}`, { status: "paid", expectedAmount: 30 }, "finance_manager")).status).toBe(200);
    expect((await branchBilling(branchId)).currentPricingKind).toBe("free");
    const [after] = await db.select().from(restaurantsTable).where(eq(restaurantsTable.id, branchId));
    expect(after.subscriptionEndsAt).toBe(before.subscriptionEndsAt);
  });
  it("requires an owner's rate confirmation and rejects attempts to select free billing", async () => {
    const path = `/owner/branches/${branchId}/subscription`;
    expect((await mutate(path, { action: "extend", pricingKind: "free", acceptedDailyRateUsd: 10 })).status).toBe(403);
    expect((await mutate(path, { action: "extend" })).status).toBe(409);
    expect((await mutate(path, { action: "extend", acceptedDailyRate: 10, acceptedCurrency: "USD" })).status).toBe(409);
    expect((await mutate(path, { action: "extend", acceptedDailyRate: 37.5, acceptedCurrency: "SAR" })).status).toBe(200);
    expect((await branchBilling(branchId)).currentPricingKind).toBe("standard");
  });
  it("defaults to automatic; activation creates a usage session, not an upfront invoice", async () => {
    expect((await branchBilling(branchId)).mode).toBe("monthly_auto");
    await updateUsageSubscription(branchId, ownerId, "extend", "monthly_auto");
    expect(await db.select().from(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.restaurantId, branchId))).toHaveLength(0);
    const billing = await branchBilling(branchId);
    expect(billing.activeSession).toMatchObject({ mode: "monthly_auto", endsOn: null, daysUsed: 1 });
    expect(billing).toMatchObject({ dailyRate: 37.5, currency: "SAR", taxInclusive: true, currentMonthAmount: 37.5, currentPricingKind: "standard", nextInvoiceOn: nextMonth(businessDate()) });
    const [session] = await db.select().from(billingSessionsTable).where(eq(billingSessionsTable.branchId, branchId));
    expect(session).toMatchObject({ dailyRate: 37.5, currency: "SAR", taxInclusive: true, pricingKind: "standard" });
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
    expect(await branchBilling(branchId, "2024-02-01")).toMatchObject({ dailyRateUsd: 10, currentMonthAmount: 0, nextInvoiceOn: null });
  });
  it("restricts free activation to Super Admin and never bills explicitly free use", async () => {
    const change = { branchId, action: "extend", today: "2024-01-30", pricing: "free" } as const;
    await expect(changeUsageSubscription({ ...change, actor: { ownerId } })).rejects.toMatchObject({ status: 403 });
    await expect(changeUsageSubscription({ ...change, actor: { adminRole: "finance_manager", explicitPricingChoice: true } })).rejects.toMatchObject({ status: 403 });
    await changeUsageSubscription({ ...change, actor: { adminRole: "super_admin", explicitPricingChoice: true } });
    expect(await branchBilling(branchId, "2024-01-31")).toMatchObject({ currentPricingKind: "free", currentMonthBillableDays: 0, currentMonthAmount: 0, nextInvoiceOn: null });
    await settleUsageBilling("2024-03-01", [branchId]);
    expect(await db.select().from(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.restaurantId, branchId))).toHaveLength(0);
  });
  it("charges only the paid days across both plan switches, with no double charges or upfront invoice", async () => {
    const actor = { adminRole: "super_admin", explicitPricingChoice: true };
    await changeUsageSubscription({ branchId, actor, action: "extend", today: "2024-01-28", pricing: "free" });
    await changeUsageSubscription({ branchId, actor, action: "extend", today: "2024-01-30" });
    await changeUsageSubscription({ branchId, actor, action: "extend", today: "2024-02-01", pricing: "free" });
    await settleUsageBilling("2024-01-31", [branchId]);
    expect(await db.select().from(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.restaurantId, branchId))).toHaveLength(0);
    await Promise.all([settleUsageBilling("2024-03-01", [branchId]), settleUsageBilling("2024-03-01", [branchId])]);
    const invoices = await db.select().from(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.restaurantId, branchId)).orderBy(subscriptionInvoicesTable.dueDate);
    expect(invoices.map(invoice => [invoice.dueDate, invoice.amount, invoice.currency, invoice.taxInclusive])).toEqual([["2024-02-01", 37.5, "SAR", true], ["2024-03-01", 37.5, "SAR", true]]);
    const periods = await db.select().from(monthlyBillingInvoicesTable).where(eq(monthlyBillingInvoicesTable.branchId, branchId)).orderBy(monthlyBillingInvoicesTable.periodStart);
    expect(periods).toMatchObject([
      { periodStart: "2024-01-01", periodEnd: "2024-01-31", usageDays: 1, issueDate: "2024-02-01", dailyRate: 37.5, currency: "SAR" },
      { periodStart: "2024-02-01", periodEnd: "2024-02-29", usageDays: 1, issueDate: "2024-03-01", dailyRate: 37.5, currency: "SAR" },
    ]);
  });
  it("does not charge the switch day for an active legacy branch without a usage session", async () => {
    await db.update(restaurantsTable).set({ subscriptionStatus: "active", subscriptionEndsAt: "2024-01-31" }).where(eq(restaurantsTable.id, branchId));
    expect(await branchBilling(branchId, "2024-01-29")).toMatchObject({ currentPricingKind: "legacy", currentMonthAmount: 0 });
    await changeUsageSubscription({ branchId, actor: { adminRole: "super_admin", explicitPricingChoice: true }, action: "extend", today: "2024-01-30" });
    expect(await branchBilling(branchId, "2024-01-30")).toMatchObject({ currentPricingKind: "standard", currentMonthAmount: 0 });
    expect(await branchBilling(branchId, "2024-01-31")).toMatchObject({ currentPricingKind: "standard", currentMonthAmount: 37.5 });
  });
  it("invoices stored standard rates and retains cancelled usage records so they cannot be reissued", async () => {
    await db.insert(billingSessionsTable).values({
      branchId, pricingKind: "standard", mode: "custom_days", startsOn: "2024-02-28", plannedEndsOn: "2024-02-29",
      stoppedOn: "2024-02-29", dailyRateUsd: 15, currency: "USD", taxInclusive: false,
    });
    await settleUsageBilling("2024-03-01", [branchId]);
    const [invoice] = await db.select().from(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.restaurantId, branchId));
    expect(invoice).toMatchObject({ amount: 30, dueDate: "2024-03-01" });
    expect((await mutate(`/admin/subscription-invoices/${invoice.id}`, { status: "cancelled" }, "super_admin")).status).toBe(200);
    expect((await fetch(`${base}/admin/subscription-invoices/${invoice.id}`, {
      method: "DELETE", headers: { "x-billing-test-role": "super_admin" },
    })).status).toBe(409);
    await settleUsageBilling("2024-03-01", [branchId]);
    const rows = await db.select().from(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.restaurantId, branchId));
    expect(rows).toMatchObject([{ id: invoice.id, status: "cancelled", amount: 30 }]);
  });
  it("separates immutable USD and SAR usage, includes tax once, and discounts decimal SAR amounts", async () => {
    await db.insert(billingSessionsTable).values([
      { branchId, pricingKind: "standard", mode: "custom_days", startsOn: "2024-01-01", plannedEndsOn: "2024-01-02",
        stoppedOn: "2024-01-02", dailyRateUsd: 10, dailyRate: 10, currency: "USD", taxInclusive: false },
      { branchId, pricingKind: "standard", mode: "custom_days", startsOn: "2024-01-02", plannedEndsOn: "2024-01-03",
        stoppedOn: "2024-01-03", dailyRateUsd: 0, dailyRate: 37.5, currency: "SAR", taxInclusive: true },
    ]);
    await settleUsageBilling("2024-02-01", [branchId]);
    await settleUsageBilling("2024-02-01", [branchId]);
    const invoices = await db.select().from(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.restaurantId, branchId));
    expect(invoices).toHaveLength(2);
    expect(invoices.find(i => i.currency === "USD")).toMatchObject({ amount: 20, taxInclusive: false });
    const sar = invoices.find(i => i.currency === "SAR")!;
    expect(sar).toMatchObject({ amount: 37.5, taxInclusive: true });
    expect(calculateInvoiceDiscount(112.5, { method: "percentage", value: 10 })).toMatchObject({ subtotal: 112.5, deducted: 11.25, total: 101.25 });
    expect((await mutate(`/admin/invoices/subscription/${sar.id}/discount`, { method: "fixed", value: 7.5 }, "finance_manager")).status).toBe(403);
    const discount = await mutate(`/admin/invoices/subscription/${sar.id}/discount`, { method: "fixed", value: 7.5 }, "super_admin");
    expect(discount.status, await discount.clone().text()).toBe(200);
    expect(await discount.json()).toMatchObject({ amount: 30, discount: { subtotal: 37.5, deducted: 7.5, total: 30 } });
    const ownerInvoices = await (await fetch(`${base}/owner/invoices?type=subscription`)).json();
    expect(ownerInvoices).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: sar.id, currency: "SAR", taxInclusive: true, dailyRate: 37.5, amount: 30 }),
      expect.objectContaining({ currency: "USD", amount: 20 }),
    ]));
    const before = await db.select().from(billingSessionsTable).where(eq(billingSessionsTable.branchId, branchId));
    await ensureBillingSchema();
    expect(await db.select().from(billingSessionsTable).where(eq(billingSessionsTable.branchId, branchId))).toEqual(before);
    const [retained] = await db.select().from(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.id, sar.id));
    expect(retained).toMatchObject({ currency: "SAR", amount: 37.5, taxInclusive: true, discount: { total: 30 } });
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
