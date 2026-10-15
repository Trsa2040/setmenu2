import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import express from "express";
import session from "express-session";
import pino from "pino";
import pinoHttp from "pino-http";
import { eq, inArray } from "drizzle-orm";
import { adminAccountsTable, agreementsTable, db, ownerAccountsTable } from "@workspace/db";
import { retiredRegistrationFields } from "../lib/pendingOwnerRegistration";

vi.mock("../lib/setMenuSeed", () => ({ ensureSetMenuSeeded: vi.fn(async () => {}) }));
vi.mock("../lib/adminAuditLog", () => ({ logAudit: vi.fn(async () => {}) }));
vi.mock("../lib/ownerEmailVerification", async (original) => ({
  ...await original<typeof import("../lib/ownerEmailVerification")>(),
  sendOwnerRegistrationDecisionEmail: vi.fn(async () => {}),
}));
vi.mock("../lib/ipRateLimiter", async (original) => ({
  ...await original<typeof import("../lib/ipRateLimiter")>(),
  allowRequest: vi.fn(() => true),
}));

import adminRouter from "../routes/admin";
import ownerAccountsRouter from "../routes/ownerAccounts";

const suffix = randomUUID();
const ownerIds: number[] = [];
const adminIds: number[] = [];
const fixtures: Record<string, { ownerId: number; agreementId: number }> = {};
let server: Server;
let base: string;
let adminCookie: string;
let supportCookie: string;

async function request(path: string, body?: unknown, cookie = adminCookie) {
  return fetch(`${base}/api${path}`, {
    method: body ? "PATCH" : "GET",
    headers: { Cookie: cookie, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

beforeAll(async () => {
  for (const role of ["super_admin", "support_agent"]) {
    const [admin] = await db.insert(adminAccountsTable).values({
      name: `Review test ${role}`, email: `review-${role}-${suffix}@test.invalid`,
      passwordHash: "not-a-login-credential", role,
    }).returning();
    adminIds.push(admin.id);
  }
  for (const kind of ["pending", "unverified", "inactive", "approved", "rejected", "legacy", "superseded"]) {
    const [owner] = await db.insert(ownerAccountsTable).values({
      name: `Review fixture ${kind} ${suffix}`, email: `review-${kind}-${suffix}@test.invalid`,
      passwordHash: "not-a-login-credential", isActive: kind !== "inactive",
      requiresEmailVerification: kind !== "legacy",
      emailVerifiedAt: kind === "unverified" || kind === "legacy" ? null : new Date(),
    }).returning();
    ownerIds.push(owner.id);
    const [agreement] = await db.insert(agreementsTable).values({
      ownerAccountId: owner.id, agreementNumber: `review-${kind}-${suffix}`,
      agreementType: "registration_acceptance",
      status: kind === "approved" ? "active" : kind === "rejected" ? "cancelled" : "pending_signature",
      partyName: owner.name, startDate: "2026-10-01",
      endDate: "2026-10-02", representativeName: "Historical representative",
      partyVatNumber: "Historical VAT", billingTerms: "Historical billing",
      notes: "Historical note", acceptedTermsVersion: "review-test",
      acceptedTermsText: "Immutable acceptance evidence", acceptedAt: new Date(),
    }).returning();
    fixtures[kind] = { ownerId: owner.id, agreementId: agreement.id };
    if (kind === "superseded") {
      await db.insert(agreementsTable).values({
        ownerAccountId: owner.id, agreementNumber: `review-new-${suffix}`,
        agreementType: "registration_acceptance", status: "active",
        partyName: owner.name, startDate: "2026-10-01",
      });
    }
  }
  const app = express();
  app.use(express.json());
  app.use(pinoHttp({ logger: pino({ enabled: false }) }));
  app.use(session({ secret: "isolated-review-tests-only", resave: false, saveUninitialized: false }));
  app.post("/test/session/:id", (req, res) => {
    req.session.adminAccountId = Number(req.params.id);
    req.session.save(() => res.json({ ok: true }));
  });
  app.use("/api", adminRouter, ownerAccountsRouter);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No test server");
  base = `http://127.0.0.1:${address.port}`;
  const cookies: string[] = [];
  for (const id of adminIds) {
    const response = await fetch(`${base}/test/session/${id}`, { method: "POST" });
    cookies.push(response.headers.get("set-cookie")!.split(";")[0]);
  }
  [adminCookie, supportCookie] = cookies;
}, 30_000);

describe("Pending owner approval queue", () => {
  it("includes verified account-only registrations and excludes unready/decided/superseded records", async () => {
    const response = await request(`/admin/owner-accounts?pendingApproval=true&search=${suffix}`);
    expect(response.status).toBe(200);
    const owners = await response.json() as { id: number }[];
    expect(owners.map((owner: { id: number }) => owner.id).sort()).toEqual(
      [fixtures.pending.ownerId, fixtures.legacy.ownerId].sort(),
    );
    expect(owners.find((owner: { id: number }) => owner.id === fixtures.pending.ownerId)).toMatchObject({
      restaurantCount: 0, pendingRegistrationApproval: true,
      registrationAgreementId: fixtures.pending.agreementId,
    });
    expect(response.headers.get("X-Total-Count")).toBe("2");
  });

  it("filters before pagination and validates the filter", async () => {
    const response = await request(`/admin/owner-accounts?pendingApproval=true&search=${suffix}&limit=1&offset=1`);
    expect((await response.json() as unknown[]).length).toBe(1);
    expect(response.headers.get("X-Total-Count")).toBe("2");
    expect((await request("/admin/owner-accounts?pendingApproval=invalid")).status).toBe(400);
  });

  it("updates eligibility immediately after email verification", async () => {
    await db.update(ownerAccountsTable).set({ emailVerifiedAt: new Date() })
      .where(eq(ownerAccountsTable.id, fixtures.unverified.ownerId));
    const response = await request(`/admin/owner-accounts?pendingApproval=true&search=${suffix}`);
    expect((await response.json() as { id: number }[]).map((owner) => owner.id)).toContain(fixtures.unverified.ownerId);
  });

  it("denies non-admin list access and retains agreement-review role restrictions", async () => {
    expect((await request("/admin/owner-accounts?pendingApproval=true", undefined, "")).status).toBe(401);
    expect((await request(`/admin/agreements/${fixtures.pending.agreementId}`, { status: "active" }, supportCookie)).status).toBe(403);
  });

  it.each(retiredRegistrationFields)("rejects retired registration field %s without mutating history", async (field) => {
    const response = await request(`/admin/agreements/${fixtures.pending.agreementId}`, { [field]: null });
    expect(response.status).toBe(400);
  });

  it("rejects changing the registration record type", async () => {
    expect((await request(`/admin/agreements/${fixtures.pending.agreementId}`, { agreementType: "subscription" })).status).toBe(400);
  });

  it("approves a zero-branch owner without retired fields, preserves history, and removes it from count/list", async () => {
    const before = await request("/admin/overview");
    expect(before.status).toBe(200);
    const beforeCount = (await before.json() as { pendingOwnerApprovals: number }).pendingOwnerApprovals;
    expect(beforeCount).toBeGreaterThanOrEqual(3);
    const response = await request(`/admin/agreements/${fixtures.pending.agreementId}`, {
      status: "active", representativeEmail: "company@test.invalid",
      representativePhone: "0500000000", startDate: "2026-10-15",
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      status: "active", representativeEmail: "company@test.invalid",
      representativeName: "Historical representative", partyVatNumber: "Historical VAT",
      billingTerms: "Historical billing", notes: "Historical note",
      endDate: "2026-10-02", acceptedTermsText: "Immutable acceptance evidence",
    });
    const queue = await request(`/admin/owner-accounts?pendingApproval=true&search=${suffix}`);
    expect((await queue.json() as { id: number }[]).map((owner) => owner.id)).not.toContain(fixtures.pending.ownerId);
    const after = await request("/admin/overview");
    expect((await after.json() as { pendingOwnerApprovals: number }).pendingOwnerApprovals).toBe(beforeCount - 1);
  });

  it("does not approve an unverified registration", async () => {
    await db.update(ownerAccountsTable).set({ emailVerifiedAt: null })
      .where(eq(ownerAccountsTable.id, fixtures.unverified.ownerId));
    expect((await request(`/admin/agreements/${fixtures.unverified.agreementId}`, { status: "active" })).status).toBe(403);
  });

  it("keeps commercial agreement fields editable", async () => {
    const [agreement] = await db.insert(agreementsTable).values({
      ownerAccountId: fixtures.legacy.ownerId, agreementNumber: `commercial-${suffix}`,
      agreementType: "subscription", partyName: "Commercial test", startDate: "2026-10-01",
    }).returning();
    const response = await request(`/admin/agreements/${agreement.id}`, {
      representativeName: "Commercial representative", partyVatNumber: "123",
      billingTerms: "Commercial billing", endDate: "2026-12-31",
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ representativeName: "Commercial representative", billingTerms: "Commercial billing" });
  });
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  if (ownerIds.length) {
    await db.delete(agreementsTable).where(inArray(agreementsTable.ownerAccountId, ownerIds));
    await db.delete(ownerAccountsTable).where(inArray(ownerAccountsTable.id, ownerIds));
  }
  if (adminIds.length) await db.delete(adminAccountsTable).where(inArray(adminAccountsTable.id, adminIds));
});
