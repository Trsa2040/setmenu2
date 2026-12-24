import { afterAll, beforeAll, describe, expect, it, vi, onTestFinished } from "vitest";
import { randomInt, randomUUID } from "node:crypto";
import type { Server } from "node:http";
import express from "express";
import session from "express-session";
import pino from "pino";
import pinoHttp from "pino-http";
import { eq, inArray } from "drizzle-orm";
import { adsTable, branchMessagesTable, citiesTable, db, mealPackagesTable, menuItemsTable, ownerAccountsTable, ownerToAdminMessagesTable,
  restaurantAnalyticsTable, restaurantImagesTable, restaurantsTable, subscriptionInvoicesTable, countriesTable } from "@workspace/db";
import { parseBranchTranslations } from "../lib/branchTranslations";
import { MENU_TEXT_LIMITS, PACKAGE_TEXT_LIMITS, parseOptionalMenuText } from "../lib/menuTranslations";
import { validateRegulatoryDocument } from "../lib/regulatoryDocuments";
import { GetRestaurantResponse, UpdateMealPackageResponse } from "@workspace/api-zod";
import { ObjectStorageService } from "../lib/objectStorage";
import { getUploadSessionFingerprint, hasUploadSessionCapability } from "../lib/uploadValidation";
import { ensureLocalizationSchema } from "../lib/localizationSchema";
import { ensurePriceCurrencySchema } from "../lib/priceCurrencySchema";
import { ensureBranchSetupSchema } from "../lib/branchSetup";

vi.mock("../lib/adminAuditLog", () => ({ logAudit: vi.fn(async () => {}) }));
vi.mock("../lib/setMenuSeed", () => ({ ensureSetMenuSeeded: vi.fn(async () => {}) }));
vi.mock("../lib/ipRateLimiter", async (original) => ({
  ...await original<typeof import("../lib/ipRateLimiter")>(),
  allowRequest: vi.fn(() => true),
}));
import { subscriptionPlan } from "../lib/usage-billing";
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
let packageId: number;
const pdfPaths = [1, 2, 3].map((n) => `/api/storage/objects/uploads/${Date.now()}${randomInt(100000, 999999)}${n}.pdf`);
let ownerUploadSessionId: string;

async function request(path: string, method = "GET", data?: unknown, cookie = ownerCookie) {
  if (path === "/owner/branches" && method === "POST") {
    data = {
      nameEn: "English branch", summary: "وصف", summaryEn: "Description",
      cuisineType: "عربي", cuisineTypeEn: "Arabic", cityEn: "Riyadh", kind: "restaurant",
      email: `branch-${randomUUID()}@test.invalid`, googleMapsUrl: "https://maps.google.com/?q=Riyadh",
      commercialRegName: "Test company", shopLicenseNumber: "LIC-2026-1234",
      logoUrl: "https://example.com/logo.jpg", imageUrls: ["https://example.com/venue.jpg"],
      commercialRegImageUrl: pdfPaths[0], shopLicenseImageUrl: pdfPaths[1], agreementFileUrl: pdfPaths[2],
      ...data as object,
    };
  }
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
  it.each(["nameEn", "summaryEn", "cuisineTypeEn", "cityEn"])("rejects non-text %s", (field) => {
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
  await ensureLocalizationSchema();
  await ensurePriceCurrencySchema();
  await ensureBranchSetupSchema();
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
    req.session.stagedCommercialRegisterObjectPaths = Number(req.params.id) === ownerIds[0] ? [...pdfPaths] : [];
    if (Number(req.params.id) === ownerIds[0]) ownerUploadSessionId = req.sessionID;
    req.session.save(() => res.json({ ok: true }));
  });
  // Simulate two valid object uploads even if a concurrent session save loses the staged array.
  vi.spyOn(ObjectStorageService.prototype, "getObjectEntityFile").mockImplementation(async (path) => {
    if (!pdfPaths.includes(`/api/storage${path}`)) throw new Error("Object not found");
    return { getMetadata: async () => [{
      contentType: "application/pdf",
      metadata: {
        setMenuUploadPurpose: "commercial_register",
        setMenuStagingSessionHash: getUploadSessionFingerprint(ownerUploadSessionId),
      },
    }] } as unknown as Awaited<ReturnType<ObjectStorageService["getObjectEntityFile"]>>;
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
  it("requires at least three venue photos before an owner can request approval", async () => {
    const created = await request("/owner/branches", "POST", {
      name: `Gallery requirement ${suffix}`, cityId, phone: "0500000003",
      imageUrls: ["https://example.com/venue-1.jpg", "https://example.com/venue-2.jpg"],
    });
    expect(created.status).toBe(201);
    const branch = await created.json() as { id: number };
    branchIds.push(branch.id);

    const twoPhotoApproval = await request(`/owner/branches/${branch.id}/request-approval`, "POST", {});
    expect(twoPhotoApproval.status).toBe(400);
    const twoPhotoError = await twoPhotoApproval.json() as { error: string };
    expect(twoPhotoError.error).toContain("3 صور للمكان على الأقل");

    const galleryUpdate = await request(`/restaurants/${branch.id}/gallery`, "PUT", {
      images: Array.from({ length: 3 }, (_, index) => ({
        url: `https://example.com/venue-${index + 1}.jpg`, alt: `Venue ${index + 1}`, sortOrder: index,
      })),
    });
    expect(galleryUpdate.status).toBe(200);
    const threePhotoApproval = await request(`/owner/branches/${branch.id}/request-approval`, "POST", {});
    expect(threePhotoApproval.status).toBe(400);
    const threePhotoError = await threePhotoApproval.json() as { error: string };
    expect(threePhotoError.error).not.toContain("3 صور للمكان على الأقل");
  });

  it("reuses an archived branch email and saves without logo, agreement or venue images", async () => {
    const sharedEmail = `archived-contact-${suffix}@test.invalid`;
    const first = await request("/owner/branches", "POST", {
      name: `Archived contact ${suffix}`, cityId, phone: "0500000000", email: sharedEmail,
    });
    expect(first.status).toBe(201);
    const archived = await first.json() as { id: number };
    branchIds.push(archived.id);
    await db.update(restaurantsTable).set({ deletedAt: new Date() }).where(eq(restaurantsTable.id, archived.id));
    const second = await request("/owner/branches", "POST", {
      name: `Replacement contact ${suffix}`, cityId, phone: "0500000001", email: sharedEmail,
      logoUrl: undefined, agreementFileUrl: undefined, imageUrls: undefined,
    });
    expect(second.status).toBe(201);
    const replacement = await second.json() as { id: number };
    branchIds.push(replacement.id);
    const detailResponse = await request(`/owner/branches/${replacement.id}`);
    expect(detailResponse.status).toBe(200);
    expect(await detailResponse.json()).toMatchObject({
      email: sharedEmail, logoUrl: "", agreementFileUrl: null,
    });
    expect(await db.select({ id: restaurantImagesTable.id }).from(restaurantImagesTable)
      .where(eq(restaurantImagesTable.restaurantId, replacement.id))).toHaveLength(0);
    const [historical] = await db.select({ deletedAt: restaurantsTable.deletedAt }).from(restaurantsTable)
      .where(eq(restaurantsTable.id, archived.id));
    expect(historical.deletedAt).not.toBeNull();
    const duplicate = await request("/owner/branches", "POST", {
      name: `Duplicate active contact ${suffix}`, cityId, phone: "0500000002", email: sharedEmail,
    });
    expect(duplicate.status).toBe(409);
  });

  it("creates a bilingual draft and returns stored translations in list and detail", async () => {
    const response = await request("/owner/branches", "POST", {
      name: `فرع اختبار ${suffix}`, nameEn: "  English branch  ", summary: "وصف عربي",
      summaryEn: "English description", cuisineType: "عربي", cuisineTypeEn: "Arabic cuisine", cityEn: "  Branch city  ",
      phone: `05${randomInt(10_000_000, 99_999_999)}`, cityId,
    });
    expect(response.status).toBe(201);
    const created = await response.json() as { id: number };
    expect(created).not.toHaveProperty("venueType");
    branchId = created.id;
    branchIds.push(branchId);
    expect(await db.select({ id: branchMessagesTable.id }).from(branchMessagesTable).where(eq(branchMessagesTable.restaurantId, branchId))).toHaveLength(0);
    // Central administration still receives the new-branch review notification.
    expect(await db.select({ id: ownerToAdminMessagesTable.id }).from(ownerToAdminMessagesTable).where(eq(ownerToAdminMessagesTable.restaurantId, branchId))).toHaveLength(1);
    const detail = await request(`/owner/branches/${branchId}`);
    const branchDetail = await detail.json();
    expect(branchDetail).not.toHaveProperty("venueType");
    expect(branchDetail).toMatchObject({
      nameEn: "English branch", summaryEn: "English description", cuisineTypeEn: "Arabic cuisine",
      summary: "وصف عربي", approvalStatus: "draft", cityEn: "Branch city", cityNameEn: "Branch city",
      shopLicenseNumber: "LIC-2026-1234",
    });
    const list = await request("/owner/branches");
    expect(await list.json()).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: branchId, nameEn: "English branch", cityEn: "Branch city", cityNameEn: "Branch city" }),
    ]));
  });

  it("persists edits and preserves translations omitted from PATCH", async () => {
    // New drafts already include all required setup fields and a logo.
    expect((await request(`/owner/branches/${branchId}`, "PATCH", { summaryEn: "Updated" })).status).toBe(200);
    expect((await request(`/owner/branches/${branchId}`, "PATCH", { logoUrl: "https://example.com/logo.jpg" })).status).toBe(200);
    expect((await request(`/owner/branches/${branchId}`, "PATCH", { logoUrl: "" })).status).toBe(200);
    expect((await request(`/owner/branches/${branchId}`, "PATCH", { summaryEn: "Updated English" })).status).toBe(200);
    expect((await request(`/owner/branches/${branchId}`, "PATCH", { summary: "تحديث عربي" })).status).toBe(200);
    expect((await request(`/owner/branches/${branchId}`, "PATCH", { shopLicenseNumber: "LIC-2026-UPDATED" })).status).toBe(200);
    expect(await (await request(`/owner/branches/${branchId}`)).json()).toMatchObject({
      summary: "تحديث عربي", summaryEn: "Updated English", nameEn: "English branch",
      shopLicenseNumber: "LIC-2026-UPDATED",
    });
  });

  it("validates, normalizes and preserves required branch email without changing the owner login", async () => {
    expect((await request(`/owner/branches/${branchId}`, "PATCH", { email: "not-email" })).status).toBe(400);
    expect((await request(`/owner/branches/${branchId}`, "PATCH", { email: 123 })).status).toBe(400);
    const email = `venue-${suffix}@test.invalid`;
    expect((await request(`/owner/branches/${branchId}`, "PATCH", { email: `  ${email.toUpperCase()}  ` })).status).toBe(200);
    expect(await (await request(`/owner/branches/${branchId}`)).json()).toMatchObject({ email });
    const [owner] = await db.select().from(ownerAccountsTable).where(eq(ownerAccountsTable.id, ownerIds[0]));
    expect(owner.email).toBe(`bilingual-0-${suffix}@test.invalid`);
    expect((await request(`/owner/branches/${branchId}`, "PATCH", { email: null })).status).toBe(400);
    expect(await (await request(`/owner/branches/${branchId}`)).json()).toMatchObject({ email });
    expect((await request(`/owner/branches/${branchId}`, "PATCH", { email })).status).toBe(200);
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
    expect(await response.clone().json()).not.toHaveProperty("shopLicenseNumber");
    publicEtag = response.headers.get("ETag")!;
    const publicDetail = await response.json();
    expect(publicDetail).toMatchObject({ nameEn: "New English identity", summaryEn: "Updated English", email: `venue-${suffix}@test.invalid`, cityEn: "Branch city", cityNameEn: "Branch city" });
    expect(publicDetail).not.toHaveProperty("commercialRegImageUrl");
    expect(publicDetail).not.toHaveProperty("agreementFileUrl");
    const list = await request("/restaurants", "GET", undefined, "");
    expect(await list.json()).toEqual(expect.arrayContaining([expect.objectContaining({ id: branchId, nameEn: "New English identity" })]));
  });

  it("rejects clearing required English translations without changing stored data", async () => {
    expect((await request(`/owner/branches/${branchId}`, "PATCH", { nameEn: null, summaryEn: " ", cuisineTypeEn: null })).status).toBe(400);
    expect(await (await request(`/owner/branches/${branchId}`)).json()).toMatchObject({
      nameEn: "New English identity", summaryEn: "Updated English", cuisineTypeEn: "Arabic cuisine", summary: "تحديث عربي",
    });
  });

  it("revalidates an old visitor representation after translations change", async () => {
    expect((await request(`/owner/branches/${branchId}`, "PATCH", { summaryEn: "Latest English" })).status).toBe(200);
    await db.update(restaurantsTable).set({
      approvalStatus: "approved", requiresReApproval: false, subscriptionStatus: "active",
    }).where(eq(restaurantsTable.id, branchId));
    const response = await fetch(`${base}/api/restaurants/${branchId}`, {
      headers: { "If-None-Match": publicEtag }, cache: "no-cache",
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("public, no-cache");
    expect(await response.json()).toMatchObject({
      nameEn: "New English identity", summaryEn: "Latest English", summary: "تحديث عربي",
    });
    expect(response.headers.get("ETag")).not.toBe(publicEtag);
  });
});

describe("Bilingual menu and package text", () => {
  it("normalizes optional text, preserves omissions, and checks every field limit and type", () => {
    for (const limits of [MENU_TEXT_LIMITS, PACKAGE_TEXT_LIMITS]) {
      expect(parseOptionalMenuText({}, limits)).toEqual({ data: {} });
      for (const [field, max] of Object.entries(limits)) {
        expect(parseOptionalMenuText({ [field]: " " }, limits).data).toEqual({ [field]: null });
        expect(parseOptionalMenuText({ [field]: null }, limits).data).toEqual({ [field]: null });
        expect(parseOptionalMenuText({ [field]: "  Test  " }, limits).data).toEqual({ [field]: "Test" });
        expect(parseOptionalMenuText({ [field]: "x".repeat(max) }, limits).error).toBeUndefined();
        expect(parseOptionalMenuText({ [field]: "x".repeat(max + 1) }, limits).error).toBeTruthy();
        expect(parseOptionalMenuText({ [field]: 7 }, limits).error).toBeTruthy();
      }
    }
  });
  it("persists every menu field, returns them on reload, and allows Arabic-only items", async () => {
    const response = await request(`/restaurants/${branchId}/menu-items`, "PUT", { items: [
      { category: "breakfast", name: "فول", nameEn: "  Foul  ", description: "وصف الفول", descriptionEn: "Beans dish",
        ingredients: "فول وليمون", ingredientsEn: "Beans and lemon", price: 20, sortOrder: 0 },
      { category: "lunch", name: "صنف عربي", price: 25, sortOrder: 1 },
    ] });
    expect(response.status).toBe(200);
    const detail = GetRestaurantResponse.parse(await response.json());
    expect(detail.menuItems[0]).toMatchObject({
      category: "breakfast", name: "فول", nameEn: "Foul", description: "وصف الفول",
      descriptionEn: "Beans dish", ingredients: "فول وليمون", ingredientsEn: "Beans and lemon",
    });
    expect(await (await request(`/restaurants/${branchId}/menu-items`)).json()).toMatchObject([
      { name: "فول", nameEn: "Foul", ingredientsEn: "Beans and lemon" }, { name: "صنف عربي", nameEn: null },
    ]);
  });
  it("rejects invalid or foreign menu replacements without losing the stored menu", async () => {
    const url = `/restaurants/${branchId}/menu-items`;
    const before = await (await request(url)).json();
    expect((await request(url, "PUT", { items: [
      { category: "breakfast", name: "صنف", nameEn: "x".repeat(101), price: 20, sortOrder: 0 },
    ] })).status).toBe(400);
    expect((await request(url, "PUT", { items: [] }, strangerCookie)).status).toBe(403);
    expect(await (await request(url)).json()).toEqual(before);
  });
  it("creates and edits a bilingual package while preserving omitted fields", async () => {
    const response = await request(`/restaurants/${branchId}/packages`, "POST", {
      mealType: "breakfast", title: "فطور", titleEn: " Breakfast ", shortDescription: "وصف الفطور",
      shortDescriptionEn: "Morning meal", ingredients: "خبز، بيض، ماء، جبن", ingredientsEn: "Bread, eggs, water, cheese", price: 30, imageUrl: "https://example.com/package.jpg", isActive: true,
    });
    expect(response.status).toBe(201);
    const pkg = UpdateMealPackageResponse.parse(await response.json());
    packageId = pkg.id;
    expect(pkg).toMatchObject({ titleEn: "Breakfast", ingredients: "خبز، بيض، ماء، جبن", ingredientsEn: "Bread, eggs, water, cheese" });
    const update = await request(`/restaurants/${branchId}/packages/${packageId}`, "PATCH", { price: 35 });
    expect(update.status).toBe(200);
    expect(await update.json()).toMatchObject({ titleEn: "Breakfast", shortDescriptionEn: "Morning meal", price: 35 });
    const detail = GetRestaurantResponse.parse(await (await request(`/restaurants/${branchId}`)).json());
    expect(detail.packages).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: packageId, title: "فطور", ingredientsEn: "Bread, eggs, water, cheese" }),
    ]));
  });
  it("rejects malformed package text and refuses to clear mandatory English fields", async () => {
    const url = `/restaurants/${branchId}/packages/${packageId}`;
    expect((await request(url, "PATCH", { ingredientsEn: "x".repeat(1001) })).status).toBe(400);
    expect((await request(url, "PATCH", { titleEn: false })).status).toBe(400);
    expect((await request(url, "PATCH", { titleEn: "foreign" }, strangerCookie)).status).toBe(403);
    for (const patch of [{ titleEn: null }, { ingredientsEn: null }, { ingredientsEn: "Bread" }, { imageUrl: "" }, { price: 0 }]) {
      expect((await request(url, "PATCH", patch)).status).toBe(400);
    }
    const cleared = await request(url, "PATCH", { shortDescriptionEn: "" });
    expect(cleared.status).toBe(200);
    expect(await cleared.json()).toMatchObject({
      titleEn: "Breakfast", shortDescription: "وصف الفطور", shortDescriptionEn: null, ingredientsEn: "Bread, eggs, water, cheese",
    });
    // Pausing stays possible even without touching the other fields.
    expect((await request(url, "PATCH", { isActive: false })).status).toBe(200);
  });
  it("rejects a new package when any field is missing", async () => {
    const complete = {
      mealType: "offer", title: "باقة", titleEn: "Package", shortDescription: "", ingredients: "أرز، دجاج، سلطة، ماء",
      ingredientsEn: "Rice, chicken, salad, water", price: 10, imageUrl: "https://example.com/package.jpg",
    };
    for (const patch of [{ titleEn: " " }, { ingredientsEn: undefined }, { imageUrl: "" }, { price: 0 }]) {
      const response = await request(`/restaurants/${branchId}/packages`, "POST", { ...complete, ...patch });
      expect(response.status).toBe(400);
    }
  });
  it("clears menu translations and retains Arabic description and ingredients", async () => {
    const response = await request(`/restaurants/${branchId}/menu-items`, "PUT", { items: [
      { category: "breakfast", name: "فول", nameEn: null, description: "وصف الفول", descriptionEn: "",
        ingredients: "فول وليمون", ingredientsEn: null, price: 20, sortOrder: 0 },
    ] });
    expect(response.status).toBe(200);
    expect(GetRestaurantResponse.parse(await response.json()).menuItems[0]).toMatchObject({
      name: "فول", nameEn: null, description: "وصف الفول", descriptionEn: null, ingredients: "فول وليمون", ingredientsEn: null,
    });
  });
});

describe("Native-currency pricing", () => {
  it("requires package ingredients without requiring a description", async () => {
    const response = await request(`/restaurants/${branchId}/packages`, "POST", {
      mealType: "offer", title: "باقة ناقصة", shortDescription: "", price: 10, currencyCode: "USD",
    });
    expect(response.status).toBe(400);
  });
  it("keeps legacy packages in USD and stores new package amounts in their selected currency", async () => {
    // Packages saved before SAR became the platform currency keep their USD amounts.
    await db.update(mealPackagesTable).set({ currencyCode: "USD" }).where(eq(mealPackagesTable.id, packageId));
    const [legacy] = await db.select().from(mealPackagesTable).where(eq(mealPackagesTable.id, packageId));
    expect(legacy.currencyCode).toBe("USD");
    const response = await request(`/restaurants/${branchId}/packages`, "POST", {
      mealType: "offer", title: "اختبار عملة", titleEn: "Currency test", shortDescription: "", ingredients: "أرز، دجاج، سلطة، ماء",
      ingredientsEn: "Rice, chicken, salad, water", imageUrl: "https://example.com/package.jpg", price: 100.5, currencyCode: "SAR",
    });
    expect(response.status).toBe(201);
    const pkg = UpdateMealPackageResponse.parse(await response.json());
    expect(pkg).toMatchObject({ price: 100.5, currencyCode: "SAR" });
    const path = `/restaurants/${branchId}/packages/${pkg.id}`;
    expect((await request(path, "PATCH", { price: 125.75 })).status).toBe(200);
    const [saved] = await db.select().from(mealPackagesTable).where(eq(mealPackagesTable.id, pkg.id));
    expect(saved).toMatchObject({ price: 125.75, currencyCode: "SAR" });
    expect((await request(path, "PATCH", { currencyCode: "XXX", price: 5 })).status).toBe(400);
    expect((await request(path, "PATCH", { currencyCode: "SAR", price: 1.234 })).status).toBe(400);
    expect((await request(path, "PATCH", { price: 5 }, strangerCookie)).status).toBe(403);
    // Non-SAR/USD currencies are accepted only while their country is enabled.
    const kuwait = eq(countriesTable.currencyCode, "KWD");
    const [wasEnabled] = await db.select({ isActive: countriesTable.isActive }).from(countriesTable).where(kuwait);
    await db.update(countriesTable).set({ isActive: true }).where(kuwait);
    onTestFinished(async () => { await db.update(countriesTable).set({ isActive: wasEnabled.isActive }).where(kuwait); });
    const response3 = await request(path, "PATCH", { currencyCode: "KWD", price: 0.307 });
    expect(response3.status).toBe(200);
    expect(await response3.json()).toMatchObject({ price: 0.307, currencyCode: "KWD" });
    expect((await request(path, "PATCH", { currencyCode: "SAR" })).status).toBe(400);
    const detail = GetRestaurantResponse.parse(await (await request(`/restaurants/${branchId}`)).json());
    expect(detail.packages).toEqual(expect.arrayContaining([expect.objectContaining({ id: pkg.id, price: 0.307, currencyCode: "KWD" })]));
    expect(await (await request(`/owner/branches/${branchId}`)).json()).toMatchObject({
      packages: expect.arrayContaining([expect.objectContaining({ id: pkg.id, price: 0.307, currencyCode: "KWD" })]),
    });
  });
  it("round-trips SAR-only menu prices, defaults omitted currency and rejects invalid replacements atomically", async () => {
    const url = `/restaurants/${branchId}/menu-items`;
    const items = [
      { category: "general", name: "ريال", price: 100.5, currencyCode: "SAR", sortOrder: 0 },
      { category: "general", name: "صنف جديد", price: 10.25, sortOrder: 1 },
    ];
    expect((await request(url, "PUT", { items })).status).toBe(200);
    const saved = await (await request(url)).json();
    expect(saved).toMatchObject(items.map((item) => ({ ...item, currencyCode: "SAR" })));
    expect((await request(url, "PUT", { items: [{ ...items[0], price: 125.75 }] })).status).toBe(200);
    expect(await (await request(url)).json()).toMatchObject([{ price: 125.75, currencyCode: "SAR" }]);
    const before = await db.select().from(menuItemsTable).where(eq(menuItemsTable.restaurantId, branchId));
    for (const invalid of [
      { ...items[0], currencyCode: "XXX" },
      { ...items[0], currencyCode: "USD" },
      { ...items[0], currencyCode: "KWD" },
      { ...items[0], currencyCode: null },
      { ...items[0], price: 1.234 },
      { ...items[0], price: -10 },
    ]) {
      expect((await request(url, "PUT", { items: [invalid] })).status).toBe(400);
      expect(await db.select().from(menuItemsTable).where(eq(menuItemsTable.restaurantId, branchId))).toEqual(before);
    }
  });
});

describe("Private branch regulatory PDFs", () => {
  it("requires a staged PDF for replacement but retains an existing legacy reference", async () => {
    expect(await validateRegulatoryDocument(pdfPaths[0], null, pdfPaths)).toBeNull();
    expect(await validateRegulatoryDocument(pdfPaths[0], null, [])).toBeTruthy();
    expect(await validateRegulatoryDocument("/api/storage/objects/uploads/123.jpg", null)).toBeTruthy();
    expect(await validateRegulatoryDocument("https://legacy.example/reg.jpg", "https://legacy.example/reg.jpg")).toBeNull();
  });
  it("binds both staged PDFs, rejects unauthorized files, and hides documents from visitors", async () => {
    expect((await request(`/owner/branches/${branchId}`, "PATCH", {
      commercialRegImageUrl: pdfPaths[0], shopLicenseImageUrl: pdfPaths[1],
    })).status).toBe(200);
    expect(await (await request(`/owner/branches/${branchId}`)).json()).toMatchObject({
      commercialRegImageUrl: pdfPaths[0], shopLicenseImageUrl: pdfPaths[1],
    });
    expect((await request(`/owner/branches/${branchId}`, "PATCH", {
      commercialRegImageUrl: "/api/storage/objects/uploads/777777777.pdf",
    })).status).toBe(400);
    await db.update(restaurantsTable).set({ approvalStatus: "approved", requiresReApproval: false }).where(eq(restaurantsTable.id, branchId));
    const pub = await (await request(`/restaurants/${branchId}`, "GET", undefined, "")).json();
    expect(pub).not.toHaveProperty("commercialRegImageUrl");
    expect(pub).not.toHaveProperty("shopLicenseImageUrl");
  });
  it("keeps existing images and PDFs without triggering reapproval on unchanged document saves", async () => {
    const legacy = "/api/storage/objects/uploads/123456789.jpg";
    await db.update(restaurantsTable).set({
      commercialRegImageUrl: legacy, approvalStatus: "approved", requiresReApproval: false,
    }).where(eq(restaurantsTable.id, branchId));
    expect((await request(`/owner/branches/${branchId}`, "PATCH", {
      commercialRegImageUrl: legacy, shopLicenseImageUrl: pdfPaths[1], summary: "وصف معدل",
    })).status).toBe(200);
    const detail = await (await request(`/owner/branches/${branchId}`)).json();
    expect(detail).toMatchObject({ commercialRegImageUrl: legacy, approvalStatus: "approved", requiresReApproval: false });
    expect((await request(`/owner/branches/${branchId}`, "PATCH", {
      commercialRegImageUrl: "/api/storage/objects/uploads/123456780.jpg",
    })).status).toBe(400);
  });
  it("rejects removal of mandatory documents", async () => {
    expect((await request(`/owner/branches/${branchId}`, "PATCH", {
      commercialRegImageUrl: "", shopLicenseImageUrl: "",
    })).status).toBe(400);
    expect(await (await request(`/owner/branches/${branchId}`)).json()).toMatchObject({
      commercialRegImageUrl: "/api/storage/objects/uploads/123456789.jpg", shopLicenseImageUrl: pdfPaths[1],
    });
  });
  it("authorizes concurrent uploads by object capability even after staged-array entries are lost", async () => {
    const metadata = { setMenuStagingSessionHash: getUploadSessionFingerprint(ownerUploadSessionId) };
    expect(hasUploadSessionCapability(metadata, ownerUploadSessionId)).toBe(true);
    expect(hasUploadSessionCapability(metadata, "different-session")).toBe(false);
    expect(hasUploadSessionCapability({}, ownerUploadSessionId)).toBe(false);
    expect(await validateRegulatoryDocument(pdfPaths[0], null, [], ownerUploadSessionId)).toBeNull();
    expect(await validateRegulatoryDocument(pdfPaths[1], null, [], ownerUploadSessionId)).toBeNull();
    expect(await validateRegulatoryDocument(pdfPaths[0], null, [], "different-session")).toBeTruthy();
    const payload = {
      name: `Concurrent PDFs ${suffix}`, cityId, kind: "restaurant",
      phone: `05${randomInt(10_000_000, 99_999_999)}`,
      commercialRegImageUrl: pdfPaths[0], shopLicenseImageUrl: pdfPaths[1],
    };
    const response = await request("/owner/branches", "POST", payload);
    expect(response.status).toBe(201);
    const id = (await response.json() as { id: number }).id;
    expect(await (await request(`/owner/branches/${id}`)).json()).toMatchObject({
      commercialRegImageUrl: pdfPaths[0], shopLicenseImageUrl: pdfPaths[1],
    });
    expect((await request("/owner/branches", "POST", {
      ...payload, name: `Foreign PDFs ${suffix}`, phone: `05${randomInt(10_000_000, 99_999_999)}`,
    }, strangerCookie)).status).toBe(400);
  });
});

describe("Owner subscription activation safeguards", () => {
  const currentRate = async () => {
    const { dailyRate, currency } = await subscriptionPlan();
    return { acceptedDailyRate: dailyRate, acceptedCurrency: currency };
  };
  it("does not activate or issue an invoice when documents are incomplete", async () => {
    await db.update(restaurantsTable).set({
      approvalStatus: "approved", subscriptionStatus: "expired", subscriptionEndsAt: "2020-01-01",
      commercialRegImageUrl: null, shopLicenseImageUrl: null,
    }).where(eq(restaurantsTable.id, branchId));
    const response = await request(`/owner/branches/${branchId}/subscription`, "PATCH", { action: "extend", days: 9, ...await currentRate() });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: expect.stringContaining("PDF") });
    expect(await db.select().from(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.restaurantId, branchId))).toHaveLength(0);
    const [stored] = await db.select().from(restaurantsTable).where(eq(restaurantsTable.id, branchId));
    expect(stored.subscriptionStatus).toBe("expired");
  });
  it("activates with validated attachments without charging free subscriptions and rejects repeat activation", async () => {
    await db.update(restaurantsTable).set({
      logoUrl: "https://example.com/logo.jpg",
      commercialRegImageUrl: pdfPaths[0], shopLicenseImageUrl: pdfPaths[1],
    }).where(eq(restaurantsTable.id, branchId));
    const response = await request(`/owner/branches/${branchId}/subscription`, "PATCH", { action: "extend", days: 9, ...await currentRate() });
    expect(response.status).toBe(200);
    const [stored] = await db.select().from(restaurantsTable).where(eq(restaurantsTable.id, branchId));
    expect(stored.subscriptionStatus).toBe("active");
    const invoices = await db.select().from(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.restaurantId, branchId));
    expect(invoices).toHaveLength(0);
    expect((await request(`/owner/branches/${branchId}/subscription`, "PATCH", { action: "extend", days: 9 })).status).toBe(409);
    expect(await db.select().from(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.restaurantId, branchId))).toHaveLength(0);
  });
});

describe("English city and advertisement persistence", () => {
  it("edits and clears a branch city without changing the shared city directory", async () => {
    const [cityBefore] = await db.select().from(citiesTable).where(eq(citiesTable.id, cityId));
    expect((await request(`/owner/branches/${branchId}`, "PATCH", { cityEn: "  Custom city  " })).status).toBe(200);
    expect(await (await request(`/owner/branches/${branchId}`)).json()).toMatchObject({ cityEn: "Custom city", cityNameEn: "Custom city" });
    expect((await request(`/owner/branches/${branchId}`, "PATCH", { cityEn: "x".repeat(101) })).status).toBe(400);
    expect((await request(`/owner/branches/${branchId}`, "PATCH", { cityEn: "  " })).status).toBe(400);
    expect(await (await request(`/owner/branches/${branchId}`)).json()).toMatchObject({ cityEn: "Custom city", cityNameEn: "Custom city" });
    const [cityAfter] = await db.select().from(citiesTable).where(eq(citiesTable.id, cityId));
    expect(cityAfter).toEqual(cityBefore);
  });

  it("persists English ad text, reloads it, preserves omissions and enforces ownership", async () => {
    const start = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const end = new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10);
    const response = await request(`/owner/branches/${branchId}/ads`, "POST", {
      title: "إعلان اختبار", description: "وصف عربي", titleEn: "  English ad  ",
      descriptionEn: "  English description  ", imageUrl: "https://example.com/test-ad.jpg",
      startDate: start, endDate: end,
    });
    expect(response.status).toBe(201);
    const created = await response.json() as { id: number };
    expect(created).toMatchObject({ titleEn: "English ad", descriptionEn: "English description" });
    const list = await (await request(`/owner/branches/${branchId}/ads`)).json();
    expect(list).toEqual(expect.arrayContaining([expect.objectContaining({ id: created.id, titleEn: "English ad" })]));
    expect((await request(`/owner/ads/${created.id}`, "PATCH", { titleEn: "x".repeat(101) })).status).toBe(400);
    expect((await request(`/owner/ads/${created.id}`, "PATCH", { descriptionEn: "x".repeat(301) })).status).toBe(400);
    expect((await request(`/owner/ads/${created.id}`, "PATCH", { titleEn: "Foreign" }, strangerCookie)).status).toBe(403);
    expect((await request(`/owner/ads/${created.id}`, "PATCH", { description: "وصف معدل" })).status).toBe(200);
    const [preserved] = await db.select().from(adsTable).where(eq(adsTable.id, created.id));
    expect(preserved.titleEn).toBe("English ad");
    expect((await request(`/owner/ads/${created.id}`, "PATCH", { titleEn: "", descriptionEn: null })).status).toBe(200);
    const [cleared] = await db.select().from(adsTable).where(eq(adsTable.id, created.id));
    expect(cleared).toMatchObject({ title: "إعلان اختبار", titleEn: null, descriptionEn: null });
  });
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  vi.restoreAllMocks();
  // Recover all owned fixtures even if a response assertion failed before IDs were captured.
  if (ownerIds.length) {
    const branches = await db.select({ id: restaurantsTable.id }).from(restaurantsTable)
      .where(inArray(restaurantsTable.ownerAccountId, ownerIds));
    const ids = branches.map((branch) => branch.id);
    if (ids.length) {
      await db.delete(subscriptionInvoicesTable).where(inArray(subscriptionInvoicesTable.restaurantId, ids));
      await db.delete(adsTable).where(inArray(adsTable.restaurantId, ids));
      await db.delete(ownerToAdminMessagesTable).where(inArray(ownerToAdminMessagesTable.restaurantId, ids));
      await db.delete(branchMessagesTable).where(inArray(branchMessagesTable.restaurantId, ids));
      await db.delete(mealPackagesTable).where(inArray(mealPackagesTable.restaurantId, ids));
      await db.delete(menuItemsTable).where(inArray(menuItemsTable.restaurantId, ids));
      await db.delete(restaurantAnalyticsTable).where(inArray(restaurantAnalyticsTable.restaurantId, ids));
      await db.delete(restaurantImagesTable).where(inArray(restaurantImagesTable.restaurantId, ids));
      await db.delete(restaurantsTable).where(inArray(restaurantsTable.id, ids));
    }
    await db.delete(ownerAccountsTable).where(inArray(ownerAccountsTable.id, ownerIds));
  }
});
