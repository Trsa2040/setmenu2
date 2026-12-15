import { afterAll, describe, expect, it } from "vitest";
import bcrypt from "bcrypt";
import { readFileSync } from "node:fs";
import {
  adminAccountsTable,
  agreementsTable,
  branchMessagesTable,
  citiesTable,
  db,
  ownerAccountsTable,
  pool,
  restaurantAnalyticsTable,
  restaurantsTable,
  subscriptionInvoicesTable,
} from "@workspace/db";
import { and, count, eq, isNull, sql } from "drizzle-orm";

const BASE = process.env.API_BASE_URL ?? "http://localhost:8080";
const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const adminEmail = `review-verification-admin-${suffix}@test.invalid`;
const adminPassword = "Review@Test9!";
const unverifiedEmail = `review-unverified-${suffix}@test.invalid`;
const legacyEmail = `review-legacy-${suffix}@test.invalid`;
let adminId: number | undefined;
let unverifiedOwnerId: number | undefined;
let legacyOwnerId: number | undefined;
let unverifiedRestaurantId: number | undefined;
let legacyRestaurantId: number | undefined;
let adminCreatedRestaurantId: number | undefined;
let unverifiedAgreementId: number | undefined;
let restaurantLinkedAgreementId: number | undefined;
let legacyAgreementId: number | undefined;
let adminCreatedAgreementId: number | undefined;

describe("registration establishment kind choices", () => {
  it("offers only restaurant and cafe in the registration form", () => {
    const source = readFileSync(new URL("../../../../artifacts/set-menu/src/pages/register.tsx", import.meta.url), "utf8");
    const kindOptions = source.match(/<Field label="نوع المنشأة"[\s\S]*?<select[\s\S]*?>([\s\S]*?)<\/select>/)?.[1] ?? "";
    const values = [...kindOptions.matchAll(/<option value="([^"]+)">/g)].map((match) => match[1]);
    expect(values).toEqual(["restaurant", "cafe"]);
  });
});

function sessionCookie(headers: Headers): string {
  return (headers.get("set-cookie") ?? "").match(/connect\.sid=[^;]+/)?.[0] ?? "";
}

describe("owner email verification and restaurant review eligibility", () => {
  it("hides unverified registrations, preserves grandfathered/admin-created entries, and gates approval APIs", async () => {
    const [city] = await db.select({ id: citiesTable.id }).from(citiesTable).where(eq(citiesTable.isActive, true)).limit(1);
    expect(city).toBeTruthy();

    const [admin] = await db.insert(adminAccountsTable).values({
      name: "Review Verification Test Admin",
      email: adminEmail,
      passwordHash: await bcrypt.hash(adminPassword, 12),
      role: "super_admin",
      isActive: true,
    }).returning({ id: adminAccountsTable.id });
    adminId = admin.id;

    const login = await fetch(`${BASE}/api/admin/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: adminEmail, password: adminPassword }),
    });
    expect(login.status).toBe(200);
    const cookie = sessionCookie(login.headers);
    expect(cookie).toBeTruthy();

    const adminFetch = (path: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      headers.set("Cookie", cookie);
      return fetch(`${BASE}${path}`, { ...init, headers });
    };
    const readOverview = async () => {
      const response = await adminFetch("/api/admin/overview");
      expect(response.status).toBe(200);
      return await response.json() as {
        pendingApprovals: number;
        totalRestaurants: number;
        restaurants: Array<{ id: number; name: string }>;
      };
    };
    const countAllPending = async () => {
      const [{ total }] = await db.select({ total: count() }).from(restaurantsTable)
        .where(and(isNull(restaurantsTable.deletedAt), sql`${restaurantsTable.approvalStatus} IN ('pending', 'draft')`));
      return Number(total);
    };

    const before = await readOverview();
    const [unverifiedOwner] = await db.insert(ownerAccountsTable).values({
      name: "Unverified Review Owner",
      email: unverifiedEmail,
      passwordHash: await bcrypt.hash(adminPassword, 12),
      requiresEmailVerification: true,
      emailVerifiedAt: null,
    }).returning({ id: ownerAccountsTable.id });
    unverifiedOwnerId = unverifiedOwner.id;

    const [legacyOwner] = await db.insert(ownerAccountsTable).values({
      name: "Grandfathered Review Owner",
      email: legacyEmail,
      passwordHash: await bcrypt.hash(adminPassword, 12),
      requiresEmailVerification: false,
      emailVerifiedAt: null,
    }).returning({ id: ownerAccountsTable.id });
    legacyOwnerId = legacyOwner.id;

    const phoneSeed = String(Date.now()).slice(-7);
    const createPendingRestaurant = async (name: string, phoneSuffix: string, ownerAccountId?: number) => {
      const [restaurant] = await db.insert(restaurantsTable).values({
        ...(ownerAccountId !== undefined ? { ownerAccountId } : {}),
        cityId: city.id,
        name,
        logoUrl: "/placeholder.png",
        summary: "Email verification review regression fixture",
        phone: `05${phoneSeed}${phoneSuffix}`,
        googleMapsUrl: "https://maps.google.com/",
        subscriptionEndsAt: "2099-12-31",
        approvalStatus: "pending",
      }).returning({ id: restaurantsTable.id });
      await db.insert(restaurantAnalyticsTable).values({ restaurantId: restaurant.id });
      return restaurant.id;
    };

    unverifiedRestaurantId = await createPendingRestaurant(`Unverified Review ${suffix}`, "1", unverifiedOwner.id);
    legacyRestaurantId = await createPendingRestaurant(`Grandfathered Review ${suffix}`, "2", legacyOwner.id);
    adminCreatedRestaurantId = await createPendingRestaurant(`Admin Created Review ${suffix}`, "3");

    const [agreement] = await db.insert(agreementsTable).values({
      ownerAccountId: unverifiedOwner.id,
      agreementNumber: `TEST-REVIEW-EMAIL-${suffix}`,
      agreementType: "registration_acceptance",
      status: "pending_signature",
      partyName: "Unverified Review Owner",
      startDate: new Date().toISOString().slice(0, 10),
    }).returning({ id: agreementsTable.id });
    unverifiedAgreementId = agreement.id;

    const [restaurantLinkedAgreement] = await db.insert(agreementsTable).values({
      restaurantId: unverifiedRestaurantId,
      agreementNumber: `TEST-REVIEW-ORPHAN-${suffix}`,
      agreementType: "registration_acceptance",
      status: "pending_signature",
      partyName: "Restaurant-linked Unverified Owner",
      startDate: new Date().toISOString().slice(0, 10),
    }).returning({ id: agreementsTable.id });
    restaurantLinkedAgreementId = restaurantLinkedAgreement.id;

    const [legacyAgreement] = await db.insert(agreementsTable).values({
      ownerAccountId: legacyOwner.id,
      agreementNumber: `TEST-REVIEW-LEGACY-${suffix}`,
      agreementType: "registration_acceptance",
      status: "pending_signature",
      partyName: "Grandfathered Review Owner",
      startDate: new Date().toISOString().slice(0, 10),
    }).returning({ id: agreementsTable.id });
    legacyAgreementId = legacyAgreement.id;

    const [adminCreatedAgreement] = await db.insert(agreementsTable).values({
      restaurantId: adminCreatedRestaurantId,
      agreementNumber: `TEST-REVIEW-ADMIN-${suffix}`,
      agreementType: "registration_acceptance",
      status: "pending_signature",
      partyName: "Admin-created Restaurant",
      startDate: new Date().toISOString().slice(0, 10),
    }).returning({ id: agreementsTable.id });
    adminCreatedAgreementId = adminCreatedAgreement.id;

    const pendingList = await adminFetch("/api/admin/restaurants?approvalStatus=pending&limit=500");
    expect(pendingList.status).toBe(200);
    const pendingRows = await pendingList.json() as Array<{ id: number }>;
    expect(pendingRows.some((row) => row.id === unverifiedRestaurantId)).toBe(false);
    expect(pendingRows.some((row) => row.id === legacyRestaurantId)).toBe(true);
    expect(pendingRows.some((row) => row.id === adminCreatedRestaurantId)).toBe(true);

    const whileUnverified = await readOverview();
    expect(whileUnverified.pendingApprovals).toBeGreaterThanOrEqual(before.pendingApprovals + 2);
    expect(whileUnverified.pendingApprovals).toBeLessThan(await countAllPending());
    expect(whileUnverified.restaurants.some((restaurant) => restaurant.id === unverifiedRestaurantId)).toBe(false);
    expect(whileUnverified.restaurants.some((restaurant) => restaurant.id === legacyRestaurantId)).toBe(true);
    expect(whileUnverified.restaurants.some((restaurant) => restaurant.id === adminCreatedRestaurantId)).toBe(true);

    const pendingAgreements = await adminFetch("/api/admin/agreements?status=pending_signature");
    expect(pendingAgreements.status).toBe(200);
    const pendingAgreementRows = await pendingAgreements.json() as Array<{ id: number }>;
    expect(pendingAgreementRows.some((row) => row.id === unverifiedAgreementId)).toBe(false);
    expect(pendingAgreementRows.some((row) => row.id === restaurantLinkedAgreementId)).toBe(false);
    expect(pendingAgreementRows.some((row) => row.id === legacyAgreementId)).toBe(true);
    expect(pendingAgreementRows.some((row) => row.id === adminCreatedAgreementId)).toBe(true);

    const blockedRestaurantApproval = await adminFetch(`/api/admin/restaurants/${unverifiedRestaurantId}/approval`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ approvalStatus: "approved" }),
    });
    expect(blockedRestaurantApproval.status).toBe(403);

    const blockedRegistrationAgreementApproval = await adminFetch(`/api/admin/agreements/${agreement.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "active" }),
    });
    expect(blockedRegistrationAgreementApproval.status).toBe(403);

    const blockedRegistrationAgreementCancellation = await adminFetch(`/api/admin/agreements/${restaurantLinkedAgreement.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "cancelled" }),
    });
    expect(blockedRegistrationAgreementCancellation.status).toBe(403);

    await db.update(ownerAccountsTable)
      .set({ emailVerifiedAt: new Date() })
      .where(eq(ownerAccountsTable.id, unverifiedOwner.id));

    const pendingAfterVerification = await adminFetch("/api/admin/restaurants?approvalStatus=pending&limit=500");
    expect(pendingAfterVerification.status).toBe(200);
    const verifiedPendingRows = await pendingAfterVerification.json() as Array<{ id: number }>;
    expect(verifiedPendingRows.some((row) => row.id === unverifiedRestaurantId)).toBe(true);
    const afterVerification = await readOverview();
    expect(afterVerification.pendingApprovals).toBeGreaterThanOrEqual(before.pendingApprovals + 3);
    expect(afterVerification.restaurants.some((restaurant) => restaurant.id === unverifiedRestaurantId)).toBe(true);

    const agreementsAfterVerification = await adminFetch("/api/admin/agreements?status=pending_signature");
    expect(agreementsAfterVerification.status).toBe(200);
    const verifiedAgreementRows = await agreementsAfterVerification.json() as Array<{ id: number }>;
    expect(verifiedAgreementRows.some((row) => row.id === unverifiedAgreementId)).toBe(true);
    expect(verifiedAgreementRows.some((row) => row.id === restaurantLinkedAgreementId)).toBe(true);

    const approvalAfterVerification = await adminFetch(`/api/admin/restaurants/${unverifiedRestaurantId}/approval`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ approvalStatus: "approved" }),
    });
    expect(approvalAfterVerification.status).toBe(200);
    const [approvedRestaurant] = await db.select({ approvalStatus: restaurantsTable.approvalStatus })
      .from(restaurantsTable)
      .where(eq(restaurantsTable.id, unverifiedRestaurantId));
    expect(approvedRestaurant?.approvalStatus).toBe("approved");

    const allowedRegistrationAgreementCancellation = await adminFetch(`/api/admin/agreements/${restaurantLinkedAgreement.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "cancelled" }),
    });
    expect(allowedRegistrationAgreementCancellation.status).toBe(200);
  });
});

afterAll(async () => {
  for (const agreementId of [unverifiedAgreementId, restaurantLinkedAgreementId, legacyAgreementId, adminCreatedAgreementId]) {
    if (agreementId) await db.delete(agreementsTable).where(eq(agreementsTable.id, agreementId));
  }
  for (const restaurantId of [unverifiedRestaurantId, legacyRestaurantId, adminCreatedRestaurantId]) {
    if (!restaurantId) continue;
    await db.delete(branchMessagesTable).where(eq(branchMessagesTable.restaurantId, restaurantId));
    await db.delete(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.restaurantId, restaurantId));
    await db.delete(restaurantAnalyticsTable).where(eq(restaurantAnalyticsTable.restaurantId, restaurantId));
  }
  if (unverifiedRestaurantId) await db.delete(restaurantsTable).where(eq(restaurantsTable.id, unverifiedRestaurantId));
  if (legacyRestaurantId) await db.delete(restaurantsTable).where(eq(restaurantsTable.id, legacyRestaurantId));
  if (adminCreatedRestaurantId) await db.delete(restaurantsTable).where(eq(restaurantsTable.id, adminCreatedRestaurantId));
  if (unverifiedOwnerId) await db.delete(ownerAccountsTable).where(eq(ownerAccountsTable.id, unverifiedOwnerId));
  if (legacyOwnerId) await db.delete(ownerAccountsTable).where(eq(ownerAccountsTable.id, legacyOwnerId));
  if (adminId) {
    await pool.query(`DELETE FROM session WHERE sess->>'adminAccountId' = $1`, [String(adminId)]);
    await db.delete(adminAccountsTable).where(eq(adminAccountsTable.id, adminId));
  }
});