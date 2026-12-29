import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import bcrypt from "bcrypt";
import type { Server } from "node:http";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import { adminAccountsTable, adminAuditLogTable, agreementsTable, billingSessionsTable, pool,
  restaurantImagesTable, restaurantsTable } from "@workspace/db";
import { requireOwner } from "../middlewares/requireOwner";

async function connectIsolatedDatabase() { return pool.connect(); }
type PoolClient = Awaited<ReturnType<typeof connectIsolatedDatabase>>;
const state = vi.hoisted(() => ({
  database: null as NodePgDatabase<Record<string, unknown>> | null,
  connection: null as PoolClient | null,
  sessionFailure: null as "regenerate" | "save" | null,
  session: {} as Record<string, unknown>,
}));
vi.mock("@workspace/db", async (original) => {
  const actual = await original<typeof import("@workspace/db")>();
  return { ...actual,
    db: new Proxy({}, { get: (_target, key) => {
      const value = Reflect.get(state.database!, key);
      return typeof value === "function" ? value.bind(state.database) : value;
    } }),
  };
});
vi.mock("../middlewares/requireAdmin", () => ({
  requireAdmin: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock("../lib/ipRateLimiter", () => ({ allowRequest: () => true, ipKey: () => "test" }));
import adminRouter from "../routes/admin";
import adminAuthRouter from "../routes/adminAuth";
import staffRouter from "../routes/staff";
import restaurantsRouter from "../routes/restaurants";

const ADMIN_ID = 2_000_000_001;
const PASSWORD = "Current@Pass1";
const WEAK = ["Aa1!", "weakpass1!", "Weakpass!!", "Weakpass11"];
let server: Server;
let base: string;

const send = (method: string, path: string, body: object) =>
  fetch(`${base}${path}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

beforeAll(async () => {
  state.connection = await pool.connect();
  // Temporary copies shadow the real tables for this connection only.
  for (const name of ["admin_accounts", "admin_audit_log", "agreements", "owner_accounts", "restaurants",
    "restaurant_images", "billing_sessions", "branch_messages", "owner_to_admin_messages", "meal_packages", "restaurant_analytics"]) {
    await state.connection.query(`CREATE TEMP TABLE set_menu_${name} (LIKE public.set_menu_${name} INCLUDING DEFAULTS)`);
  }
  state.database = drizzle(state.connection);
  await state.database.insert(adminAccountsTable).values({
    id: ADMIN_ID, name: "مدير الاختبار", email: "regression@example.test",
    passwordHash: await bcrypt.hash(PASSWORD, 4), role: "super_admin",
  });
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const session: Record<string, unknown> = { ...state.session };
    session.regenerate = (done: (error?: Error) => void) => done(state.sessionFailure === "regenerate" ? new Error("store down") : undefined);
    session.save = (done: (error?: Error) => void) => done(state.sessionFailure === "save" ? new Error("store down") : undefined);
    Object.assign(req, { session, sessionID: "regression", log: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } });
    next();
  });
  app.use(adminAuthRouter, staffRouter, adminRouter, restaurantsRouter);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No test listener");
  base = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  state.connection?.release(true);
});

describe("staff password policy", () => {
  it.each(WEAK)("rejects %s on creation, update and self-service change", async (weak) => {
    state.session = { adminAccountId: ADMIN_ID, adminRole: "super_admin" };
    for (const response of [
      await send("POST", "/admin/staff", { name: "موظف", email: "new@example.test", password: weak, role: "verifier" }),
      await send("PATCH", `/admin/staff/${ADMIN_ID}`, { password: weak }),
      await send("PATCH", "/admin/auth/password", { currentPassword: PASSWORD, newPassword: weak, confirmPassword: weak }),
    ]) {
      expect(response.status).toBe(400);
      expect(((await response.json()) as { error: string }).error).toMatch(/كلمة المرور/);
    }
  });

  it("accepts a compliant password", async () => {
    const response = await send("POST", "/admin/staff", { name: "موظف", email: "new@example.test", password: "Strong@Pass1", role: "verifier" });
    expect(response.status).toBe(201);
  });
});

describe("admin authentication failures", () => {
  it("records a wrong current password", async () => {
    state.session = { adminAccountId: ADMIN_ID, adminRole: "super_admin" };
    const response = await send("PATCH", "/admin/auth/password", { currentPassword: "Wrong@Pass1", newPassword: "Other@Pass2", confirmPassword: "Other@Pass2" });
    expect(response.status).toBe(401);
    const rows = await state.database!.select().from(adminAuditLogTable).where(eq(adminAuditLogTable.actionType, "change_password_failed"));
    expect(rows).toMatchObject([{ targetId: ADMIN_ID }]);
  });

  it.each(["regenerate", "save"] as const)("fails login closed when session %s fails", async (failure) => {
    state.session = {};
    state.sessionFailure = failure;
    try {
      const response = await send("POST", "/admin/auth/login", { email: "regression@example.test", password: PASSWORD });
      expect(response.status).toBe(500);
      expect(response.headers.get("set-cookie")).toBeNull();
      expect(await response.text()).not.toContain("regression@example.test");
    } finally {
      state.sessionFailure = null;
    }
  });
});

describe("agreement status changes", () => {
  it("keeps the accepted terms and links unchanged", async () => {
    state.session = { adminAccountId: ADMIN_ID, adminRole: "super_admin" };
    await state.connection!.query("INSERT INTO set_menu_owner_accounts (id,name,email,password_hash) VALUES (5,'مالك','owner@example.test','x')");
    await state.connection!.query(`INSERT INTO set_menu_restaurants (id,city_id,name,logo_url,summary,phone,google_maps_url,subscription_ends_at)
      VALUES (6,1,'فرع','','','0500000000','https://maps.google.com','2030-01-01')`);
    const [accepted, manual] = await state.database!.insert(agreementsTable).values([
      { ownerAccountId: 5, agreementNumber: "T-ACCEPT", agreementType: "registration_acceptance", status: "pending_signature",
        partyName: "مالك", startDate: "2026-01-01", acceptedTermsVersion: "v1", acceptedTermsText: "نص ثابت" },
      { restaurantId: 6, agreementNumber: "T-MANUAL", partyName: "فرع", startDate: "2026-01-01" },
    ]).returning();
    for (const agreement of [accepted, manual]) {
      expect((await send("PATCH", `/admin/agreements/${agreement.id}`, { status: "expired" })).status).toBe(200);
    }
    const rows = await state.database!.select().from(agreementsTable).orderBy(agreementsTable.id);
    expect(rows).toMatchObject([
      { ownerAccountId: 5, restaurantId: null, status: "expired", acceptedTermsVersion: "v1", acceptedTermsText: "نص ثابت" },
      { restaurantId: 6, status: "expired" },
    ]);
    expect((await send("PATCH", `/admin/agreements/${manual.id}`, { restaurantId: null })).status).toBe(400);
  });
});

describe("venue route protections", () => {
  it("does not attach a venue to, or sign into, an existing account by email", async () => {
    state.session = {};
    await state.connection!.query("INSERT INTO set_menu_owner_accounts (id,name,email,password_hash) VALUES (8,'ضحية','victim@example.test','x')");
    const response = await send("POST", "/restaurants", {
      name: "منشأة غريبة", email: "victim@example.test", password: "Strong@Pass1", phone: "0511111111", cityId: 1, kind: "restaurant",
      commercialRegName: "سجل", commercialRegNumber: "1234567890", commercialRegImageUrl: "/api/storage/objects/uploads/1234567890.jpg",
    });
    expect(await response.text()).toContain("البريد الإلكتروني مسجّل مسبقاً");
    expect(response.status).toBe(409);
    expect((await state.database!.select().from(restaurantsTable).where(eq(restaurantsTable.ownerAccountId, 8)))).toEqual([]);
  });

  it.each([
    ["support_agent", "PUT", "/gallery", false], ["finance_manager", "PATCH", "/profile", false],
    ["verifier", "PATCH", "/profile", false], ["verifier", "DELETE", "/packages/1", false],
    ["verifier", "PUT", "/gallery", true], ["support_agent", "GET", "/daily-analytics", true],
    ["super_admin", "DELETE", "/packages/1", true],
  ])("limits the %s bypass on %s %s", async (role, method, path, allowed) => {
    await state.connection!.query("UPDATE set_menu_admin_accounts SET role = $1 WHERE id = $2", [role, ADMIN_ID]);
    const next = vi.fn();
    const status = vi.fn().mockReturnValue({ json: vi.fn() });
    await requireOwner()({ method, path: `/restaurants/6${path}`, params: {}, session: { adminAccountId: ADMIN_ID } } as never, { status } as never, next);
    expect(next.mock.calls.length).toBe(allowed ? 1 : 0);
    if (!allowed) expect(status).toHaveBeenCalledWith(403);
  });

  it("stops standard billing when a profile change sends a venue back to review", async () => {
    await state.connection!.query("UPDATE set_menu_admin_accounts SET role = 'super_admin' WHERE id = $1", [ADMIN_ID]);
    await state.connection!.query("UPDATE set_menu_restaurants SET approval_status = 'approved', subscription_status = 'active' WHERE id = 6");
    await state.database!.insert(billingSessionsTable).values({ branchId: 6, mode: "monthly_auto", startsOn: "2026-01-01", pricingKind: "standard", dailyRateUsd: 0, dailyRate: 37.5 });
    state.session = { adminAccountId: ADMIN_ID, adminRole: "super_admin" };
    await send("PATCH", "/restaurants/6/profile", { name: "اسم جديد" });
    const [venue] = await state.database!.select().from(restaurantsTable).where(eq(restaurantsTable.id, 6));
    expect(venue).toMatchObject({ approvalStatus: "pending", subscriptionStatus: "expired" });
    const [billing] = await state.database!.select().from(billingSessionsTable);
    expect(billing.stoppedOn).not.toBeNull();
  });

  it("keeps the gallery when a replacement cannot be saved", async () => {
    state.session = { adminAccountId: ADMIN_ID, adminRole: "super_admin" };
    await state.database!.insert(restaurantImagesTable).values({ restaurantId: 6, imageType: "venue", url: "https://example.com/old.jpg", alt: "", sortOrder: 0 });
    const image = { url: "https://example.com/new.jpg", alt: "", sortOrder: 3_000_000_000 };
    expect((await send("PUT", "/restaurants/6/gallery", { images: [image] })).status).toBe(400);
    // A database failure after the delete must roll the delete back.
    await state.connection!.query("ALTER TABLE set_menu_restaurant_images ADD CONSTRAINT reject_new CHECK (url NOT LIKE '%new.jpg')");
    expect((await send("PUT", "/restaurants/6/gallery", { images: [{ ...image, sortOrder: 0 }] })).status).toBe(500);
    expect(await state.database!.select().from(restaurantImagesTable)).toMatchObject([{ url: "https://example.com/old.jpg" }]);
  });
});
