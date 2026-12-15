import { afterAll, describe, expect, it } from "vitest";
import bcrypt from "bcrypt";
import { adminAccountsTable, citiesTable, db, pool, restaurantsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const BASE = process.env.API_BASE_URL ?? "http://localhost:8080";
const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const adminEmail = `draft-visibility-admin-${suffix}@test.invalid`;
const adminPassword = "DraftVisibility@Test9!";
let adminId: number | undefined;
let draftId: number | undefined;
let pendingId: number | undefined;

function sessionCookie(headers: Headers): string {
  return (headers.get("set-cookie") ?? "").match(/connect\.sid=[^;]+/)?.[0] ?? "";
}

describe("central establishment visibility", () => {
  it("keeps unsent drafts out of management until they are approved", async () => {
    const [city] = await db.select({ id: citiesTable.id }).from(citiesTable).where(eq(citiesTable.isActive, true)).limit(1);
    expect(city).toBeTruthy();

    const [admin] = await db.insert(adminAccountsTable).values({
      name: "Draft Visibility Test Admin",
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
    const adminFetch = (path: string) => fetch(`${BASE}${path}`, { headers: { Cookie: cookie } });

    const readOverview = async () => {
      const response = await adminFetch("/api/admin/overview");
      expect(response.status).toBe(200);
      return await response.json() as {
        pendingApprovals: number;
        totalRestaurants: number;
        restaurants: Array<{ id: number; approvalStatus: string }>;
      };
    };
    const before = await readOverview();
    const phoneSeed = String(Date.now()).slice(-7);
    const [createdDraft] = await db.insert(restaurantsTable).values({
      cityId: city.id,
      name: `Unsubmitted draft ${suffix}`,
      kind: "restaurant",
      logoUrl: "/placeholder.png",
      summary: "Owner setup is not complete",
      phone: `05${phoneSeed}0`,
      googleMapsUrl: "https://maps.google.com/",
      approvalStatus: "draft",
      subscriptionEndsAt: "2099-12-31",
    }).returning({ id: restaurantsTable.id });
    draftId = createdDraft.id;

    const afterDraft = await readOverview();
    expect(afterDraft.pendingApprovals).toBe(before.pendingApprovals);
    expect(afterDraft.totalRestaurants).toBe(before.totalRestaurants);
    expect(afterDraft.restaurants.some((restaurant) => restaurant.id === draftId)).toBe(false);

    const [createdPending] = await db.insert(restaurantsTable).values({
      cityId: city.id,
      name: `Submitted request ${suffix}`,
      kind: "restaurant",
      logoUrl: "/placeholder.png",
      summary: "Submitted for central review",
      phone: `05${phoneSeed}1`,
      googleMapsUrl: "https://maps.google.com/",
      approvalStatus: "pending",
      subscriptionEndsAt: "2099-12-31",
    }).returning({ id: restaurantsTable.id });
    pendingId = createdPending.id;

    const submittedOverview = await readOverview();
    expect(submittedOverview.pendingApprovals).toBe(before.pendingApprovals + 1);
    expect(submittedOverview.restaurants.some((restaurant) => restaurant.id === pendingId && restaurant.approvalStatus === "pending")).toBe(true);

    const managementList = await adminFetch("/api/admin/restaurants?limit=500");
    expect(managementList.status).toBe(200);
    const managementRows = await managementList.json() as Array<{ id: number }>;
    expect(managementRows.some((restaurant) => restaurant.id === draftId || restaurant.id === pendingId)).toBe(false);

    const draftList = await adminFetch("/api/admin/restaurants?approvalStatus=draft&limit=500");
    expect(draftList.status).toBe(200);
    expect(await draftList.json()).toEqual([]);

    const pendingQueue = await adminFetch("/api/admin/restaurants?approvalStatus=pending&limit=500");
    expect(pendingQueue.status).toBe(200);
    const pendingRows = await pendingQueue.json() as Array<{ id: number }>;
    expect(pendingRows.some((restaurant) => restaurant.id === pendingId)).toBe(true);
    expect(pendingRows.some((restaurant) => restaurant.id === draftId)).toBe(false);

    await db.update(restaurantsTable).set({ approvalStatus: "approved" }).where(eq(restaurantsTable.id, pendingId));
    const managementListAfterApproval = await adminFetch("/api/admin/restaurants?limit=500");
    expect(managementListAfterApproval.status).toBe(200);
    const rowsAfterApproval = await managementListAfterApproval.json() as Array<{ id: number }>;
    expect(rowsAfterApproval.some((restaurant) => restaurant.id === pendingId)).toBe(true);

  });
});

afterAll(async () => {
  for (const restaurantId of [draftId, pendingId]) {
    if (restaurantId) await db.delete(restaurantsTable).where(eq(restaurantsTable.id, restaurantId));
  }
  if (adminId) {
    await pool.query(`DELETE FROM session WHERE sess->>'adminAccountId' = $1`, [String(adminId)]);
    await db.delete(adminAccountsTable).where(eq(adminAccountsTable.id, adminId));
  }
});
