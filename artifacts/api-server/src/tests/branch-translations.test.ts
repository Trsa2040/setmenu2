import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomInt, randomUUID } from "node:crypto";
import type { Server } from "node:http";
import express from "express";
import session from "express-session";
import pino from "pino";
import pinoHttp from "pino-http";
import { eq, inArray } from "drizzle-orm";
import {
  branchMessagesTable, citiesTable, db, mealPackagesTable, ownerAccountsTable, ownerToAdminMessagesTable,
  restaurantAnalyticsTable, restaurantsTable,
} from "@workspace/db";
import { parseBranchTranslations } from "../lib/branchTranslations";

vi.mock("../lib/adminAuditLog", () => ({ logAudit: vi.fn(async () => {}) }));
vi.mock("../lib/setMenuSeed", () => ({ ensureSetMenuSeeded: vi.fn(async () => {}) }));
vi.mock("../lib/ipRateLimiter", async (original) => ({
  ...await original<typeof import("../lib/ipRateLimiter")>(),
  allowRequest: vi.fn(() => true),
}));
import ownerRouter from "../routes/owner";
import restaurantsRouter from "../routes/restaurants";

const suffix = randomUUID();
const ownerIds: number[] = [];
const branchIds: number[] = [];
let server: Server;
let base: string;
let ownerCookie: string;
let strangerCookie: string;
let cityId: number;
let branchId: number;
let publicEtag: string;

async function request(path: string, method = "GET", data?: unknown, cookie = ownerCookie) {
  return fetch(`${base}/api${path}`, {
    method, headers: { Cookie: cookie, "Content-Type": "application/json" },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  });
}

describe("Translation input normalization", () => {
  it("distinguishes absent fields, explicit clearing and trimmed text", () => {
    expect(parseBranchTranslations({})).toEqual({ data: {} });
    expect(parseBranchTranslations({ nameEn: "   ", summaryEn: null, cuisineTypeEn: "  Arabic cuisine  " }))
      .toEqual({ data: { nameEn: null, summaryEn: null, cuisineTypeEn: "Arabic cuisine" } });
  });
  it.each(["nameEn", "summaryEn", "cuisineTypeEn"])("rejects non-text %s", (field) => {
    expect(parseBranchTranslations({ [field]: 123 }).error).toBeTruthy();
  });
  it.each([["nameEn", 100], ["summaryEn", 500], ["cuisineTypeEn", 100]] as const)(
    "enforces %s length", (field, max) => {
      expect(parseBranchTranslations({ [field]: "x".repeat(max) }).data).toBeDefined();
      expect(parseBranchTranslations({ [field]: "x".repeat(max + 1) }).error).toBeTruthy();
    },
  );
});

beforeAll(async () => {
  const [city] = await db.select({ id: citiesTable.id }).from(citiesTable).where(eq(citiesTable.isActive, true)).limit(1);
  if (!city) throw new Error("No active test city");
  cityId = city.id;
  for (let n = 0; n < 2; n++) {
    const [owner] = await db.insert(ownerAccountsTable).values({
      name: `Bilingual test ${suffix}`, email: `bilingual-${n}-${suffix}@test.invalid`,
      passwordHash: "not-a-login-credential", requiresEmailVerification: false,
    }).returning();
    ownerIds.push(owner.id);
  }
  const app = express();
  app.use(express.json());
  app.use(pinoHttp({ logger: pino({ enabled: false }) }));
  app.use(session({ secret: "isolated-bilingual-tests-only", resave: false, saveUninitialized: false }));
  app.post("/test/session/:id", (req, res) => {
    req.session.ownerAccountId = Number(req.params.id);
    req.session.save(() => res.json({ ok: true }));
  });
  app.use("/api", ownerRouter, restaurantsRouter);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No test server");
  base = `http://127.0.0.1:${address.port}`;
  const cookies: string[] = [];
  for (const id of ownerIds) {
    const response = await fetch(`${base}/test/session/${id}`, { method: "POST" });
    cookies.push(response.headers.get("set-cookie")!.split(";")[0]);
  }
  [ownerCookie, strangerCookie] = cookies;
}, 30_000);

describe("Bilingual branch persistence", () => {
  it("creates a bilingual draft and returns stored translations in list and detail", async () => {
    const response = await request("/owner/branches", "POST", {
      name: `فرع اختبار ${suffix}`, nameEn: "  English branch  ", summary: "وصف عربي",
      summaryEn: "English description", cuisineType: "عربي", cuisineTypeEn: "Arabic cuisine",
      phone: `05${randomInt(10_000_000, 99_999_999)}`, venueType: "standalone", cityId,
    });
    expect(response.status).toBe(201);
    const created = await response.json() as { id: number };
    branchId = created.id;
    branchIds.push(branchId);
    const detail = await request(`/owner/branches/${branchId}`);
    expect(await detail.json()).toMatchObject({
      nameEn: "English branch", summaryEn: "English description", cuisineTypeEn: "Arabic cuisine",
      summary: "وصف عربي", approvalStatus: "draft",
    });
    const list = await request("/owner/branches");
    expect(await list.json()).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: branchId, nameEn: "English branch" }),
    ]));
  });

  it("persists edits and preserves translations omitted from PATCH", async () => {
    expect((await request(`/owner/branches/${branchId}`, "PATCH", { summaryEn: "Updated English" })).status).toBe(200);
    expect((await request(`/owner/branches/${branchId}`, "PATCH", { summary: "تحديث عربي" })).status).toBe(200);
    expect(await (await request(`/owner/branches/${branchId}`)).json()).toMatchObject({
      summary: "تحديث عربي", summaryEn: "Updated English", nameEn: "English branch",
    });
  });

  it("rejects overlong/malformed translations and cross-owner edits", async () => {
    expect((await request(`/owner/branches/${branchId}`, "PATCH", { nameEn: "x".repeat(101) })).status).toBe(400);
    expect((await request(`/owner/branches/${branchId}`, "PATCH", { summaryEn: [] })).status).toBe(400);
    expect((await request(`/owner/branches/${branchId}`, "PATCH", { nameEn: "Intruder" }, strangerCookie)).status).toBe(403);
  });

  it("marks English identity changes for reapproval without changing stored Arabic", async () => {
    await db.update(restaurantsTable).set({ approvalStatus: "approved", requiresReApproval: false }).where(eq(restaurantsTable.id, branchId));
    expect((await request(`/owner/branches/${branchId}`, "PATCH", { nameEn: "New English identity" })).status).toBe(200);
    const [stored] = await db.select().from(restaurantsTable).where(eq(restaurantsTable.id, branchId));
    expect(stored.requiresReApproval).toBe(true);
    expect(stored.name).toBe(`فرع اختبار ${suffix}`);
  });

  it("returns both languages to visitors without exposing private documents", async () => {
    await db.update(restaurantsTable).set({
      approvalStatus: "approved", requiresReApproval: false, subscriptionStatus: "active",
      subscriptionEndsAt: "2099-12-31",
    }).where(eq(restaurantsTable.id, branchId));
    const response = await request(`/restaurants/${branchId}`, "GET", undefined, "");
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("public, no-cache");
    publicEtag = response.headers.get("ETag")!;
    const publicDetail = await response.json();
    expect(publicDetail).toMatchObject({ nameEn: "New English identity", summaryEn: "Updated English" });
    expect(publicDetail).not.toHaveProperty("commercialRegImageUrl");
    const list = await request("/restaurants", "GET", undefined, "");
    expect(await list.json()).toEqual(expect.arrayContaining([expect.objectContaining({ id: branchId, nameEn: "New English identity" })]));
  });

  it("allows explicitly clearing English translations without erasing Arabic", async () => {
    expect((await request(`/owner/branches/${branchId}`, "PATCH", { nameEn: null, summaryEn: " ", cuisineTypeEn: null })).status).toBe(200);
    expect(await (await request(`/owner/branches/${branchId}`)).json()).toMatchObject({
      nameEn: null, summaryEn: null, cuisineTypeEn: null, summary: "تحديث عربي",
    });
  });

  it("revalidates an old visitor representation after translations are cleared", async () => {
    await db.update(restaurantsTable).set({
      approvalStatus: "approved", requiresReApproval: false, subscriptionStatus: "active",
    }).where(eq(restaurantsTable.id, branchId));
    const response = await fetch(`${base}/api/restaurants/${branchId}`, {
      headers: { "If-None-Match": publicEtag }, cache: "no-cache",
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("public, no-cache");
    expect(await response.json()).toMatchObject({
      nameEn: null, summaryEn: null, summary: "تحديث عربي",
    });
    expect(response.headers.get("ETag")).not.toBe(publicEtag);
  });
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  // Recover all owned fixtures even if a response assertion failed before IDs were captured.
  if (ownerIds.length) {
    const branches = await db.select({ id: restaurantsTable.id }).from(restaurantsTable)
      .where(inArray(restaurantsTable.ownerAccountId, ownerIds));
    const ids = branches.map((branch) => branch.id);
    if (ids.length) {
      await db.delete(ownerToAdminMessagesTable).where(inArray(ownerToAdminMessagesTable.restaurantId, ids));
      await db.delete(branchMessagesTable).where(inArray(branchMessagesTable.restaurantId, ids));
      await db.delete(mealPackagesTable).where(inArray(mealPackagesTable.restaurantId, ids));
      await db.delete(restaurantAnalyticsTable).where(inArray(restaurantAnalyticsTable.restaurantId, ids));
      await db.delete(restaurantsTable).where(inArray(restaurantsTable.id, ids));
    }
    await db.delete(ownerAccountsTable).where(inArray(ownerAccountsTable.id, ownerIds));
  }
});
