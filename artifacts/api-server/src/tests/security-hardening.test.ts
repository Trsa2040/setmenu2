import { afterAll, describe, expect, it } from "vitest";
import bcrypt from "bcrypt";
import { createHash } from "crypto";
import {
  db,
  pool,
  adminAccountsTable,
  citiesTable,
  menuItemsTable,
  restaurantsTable,
  visitorAccountsTable,
  visitorOtpCodesTable,
} from "@workspace/db";
import { eq } from "drizzle-orm";
import { detectSafeImageType, ObjectStorageService } from "../lib/objectStorage";
import { allowPersistentRequest } from "../lib/persistentRateLimiter";

const BASE = process.env.API_BASE_URL ?? "http://localhost:8080";
const unique = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const createdAdminEmail = `security-hardening-${unique}@test.invalid`;
const createdAdminPassword = "Hardening@Test9!";
const otpPhone = `+9665${String(Date.now()).slice(-8)}`;
const otpCode = "384291";
const cleanupRateKeys: string[] = [];
let createdAdminId: number | undefined;
let createdRestaurantId: number | undefined;
let createdVisitorId: number | undefined;
let uploadedObjectPath: string | undefined;

function keyHash(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

function extractCookie(headers: Headers): string {
  return (headers.get("set-cookie") ?? "").match(/connect\.sid=[^;]+/)?.[0] ?? "";
}

describe("Security hardening", () => {
  it("does not grant credentialed CORS access to an untrusted origin", async () => {
    const response = await fetch(`${BASE}/api/admin/visitor-reports`, {
      method: "OPTIONS",
      headers: {
        Origin: "https://attacker.example",
        "Access-Control-Request-Method": "PATCH",
      },
    });
    expect(response.headers.get("access-control-allow-origin")).toBeNull();
    expect(response.headers.get("access-control-allow-credentials")).toBeNull();
  });

  it("disables direct signed uploads that cannot enforce actual byte size", async () => {
    const response = await fetch(`${BASE}/api/storage/uploads/request-url`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "payload.html",
        size: 999_999_999,
        contentType: "text/html",
      }),
    });
    expect(response.status).toBe(410);
  });

  it("rejects fake images and accepts a validated bounded raster upload", async () => {
    const fakeImage = await fetch(`${BASE}/api/storage/uploads/image`, {
      method: "POST",
      headers: { "Content-Type": "image/png", "X-File-Name": "payload.png" },
      body: "<script>alert(1)</script>",
    });
    expect(fakeImage.status).toBe(400);

    const validImage = await fetch(`${BASE}/api/storage/uploads/image`, {
      method: "POST",
      headers: { "Content-Type": "image/png" },
      body: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    });
    expect(validImage.status).toBe(201);
    const upload = await validImage.json() as {
      objectPath: string;
      metadata: { name: string; contentType: string };
    };
    uploadedObjectPath = upload.objectPath;
    expect(upload.objectPath).toMatch(/^\/objects\/uploads\/\d+\.png$/);
    expect(upload.metadata.name).toBe(upload.objectPath.split("/").at(-1));
    expect(upload.metadata.contentType).toBe("image/png");

    const download = await fetch(`${BASE}/api/storage${upload.objectPath}`);
    expect(download.status).toBe(200);
    expect(download.headers.get("content-type")).toBe("image/png");
    expect(download.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("only marks real raster image signatures safe for inline delivery", () => {
    expect(detectSafeImageType(Buffer.from("<script>alert(1)</script>"), "image/png")).toBeNull();
    expect(detectSafeImageType(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      "image/png",
    )).toBe("image/png");
    expect(detectSafeImageType(Buffer.from("<svg></svg>"), "image/svg+xml")).toBeNull();
  });

  it("keeps rate limits in PostgreSQL and atomically blocks excess requests", async () => {
    const key = `security-hardening:${unique}`;
    cleanupRateKeys.push(key);
    expect(await allowPersistentRequest(key, 2, 60_000)).toBe(true);
    expect(await allowPersistentRequest(key, 2, 60_000)).toBe(true);
    expect(await allowPersistentRequest(key, 2, 60_000)).toBe(false);
  });

  it("rejects an existing admin session immediately after deactivation", async () => {
    const passwordHash = await bcrypt.hash(createdAdminPassword, 12);
    const [admin] = await db.insert(adminAccountsTable).values({
      name: "Security Hardening Test",
      email: createdAdminEmail,
      passwordHash,
      role: "support_agent",
      isActive: true,
    }).returning({ id: adminAccountsTable.id });
    createdAdminId = admin.id;
    const [city] = await db.select({ id: citiesTable.id }).from(citiesTable).limit(1);
    const [restaurant] = await db.insert(restaurantsTable).values({
      cityId: city.id,
      name: `Hidden Security Venue ${unique}`,
      logoUrl: "/placeholder.png",
      summary: "Security regression fixture",
      phone: `05${String(Date.now()).slice(-8)}`,
      googleMapsUrl: "https://maps.google.com/",
      subscriptionEndsAt: "2099-12-31",
      approvalStatus: "pending",
      commercialRegImageUrl: "/api/storage/objects/uploads/00000000-0000-4000-8000-000000000000",
    }).returning({ id: restaurantsTable.id });
    createdRestaurantId = restaurant.id;
    await db.insert(menuItemsTable).values({
      restaurantId: restaurant.id,
      category: "QA",
      name: "Schema regression item",
      price: 12,
      sortOrder: 0,
    });

    const login = await fetch(`${BASE}/api/admin/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: createdAdminEmail, password: createdAdminPassword }),
    });
    expect(login.status).toBe(200);
    const cookie = extractCookie(login.headers);
    expect(cookie).toBeTruthy();

    const authenticatedDetail = await fetch(`${BASE}/api/restaurants/${restaurant.id}`, {
      headers: { Cookie: cookie },
    });
    expect(authenticatedDetail.status).toBe(200);
    expect(authenticatedDetail.headers.get("cache-control")).toBe("private, no-store");
    expect(authenticatedDetail.headers.get("vary")).toContain("Cookie");
    const authenticatedBody = await authenticatedDetail.json() as { commercialRegImageUrl?: string };
    expect(authenticatedBody.commercialRegImageUrl).toBeTruthy();

    await db.update(restaurantsTable)
      .set({ approvalStatus: "approved", subscriptionStatus: "active" })
      .where(eq(restaurantsTable.id, restaurant.id));
    const publicDetail = await fetch(`${BASE}/api/restaurants/${restaurant.id}`);
    expect(publicDetail.status).toBe(200);
    expect(publicDetail.headers.get("cache-control")).toContain("public");
    expect(publicDetail.headers.get("vary")).toContain("Cookie");
    const publicBody = await publicDetail.json() as {
      commercialRegImageUrl?: string;
      menuItems: Array<{ restaurantId: number }>;
    };
    expect(publicBody.commercialRegImageUrl).toBeUndefined();
    expect(publicBody.menuItems[0]?.restaurantId).toBe(restaurant.id);

    await db.update(restaurantsTable)
      .set({ approvalStatus: "pending" })
      .where(eq(restaurantsTable.id, restaurant.id));
    await db.update(adminAccountsTable).set({ isActive: false }).where(eq(adminAccountsTable.id, admin.id));
    const protectedResponse = await fetch(`${BASE}/api/admin/visitor-reports`, {
      headers: { Cookie: cookie },
    });
    expect(protectedResponse.status).toBe(401);
    const hiddenRestaurantResponse = await fetch(`${BASE}/api/restaurants/${restaurant.id}`, {
      headers: { Cookie: cookie },
    });
    expect(hiddenRestaurantResponse.status).toBe(404);
  });

  it("allows only one concurrent verification to consume an OTP", async () => {
    const codeHash = await bcrypt.hash(otpCode, 12);
    await db.insert(visitorOtpCodesTable).values({
      phone: otpPhone,
      codeHash,
      expiresAt: new Date(Date.now() + 5 * 60_000),
      requestIp: "security-test",
    });

    const verify = () => fetch(`${BASE}/api/visitor/otp/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: otpPhone, code: otpCode }),
    });
    const responses = await Promise.all([verify(), verify()]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 400]);

    const [visitor] = await db.select({ id: visitorAccountsTable.id })
      .from(visitorAccountsTable)
      .where(eq(visitorAccountsTable.phone, otpPhone))
      .limit(1);
    createdVisitorId = visitor?.id;
  });
});

afterAll(async () => {
  if (createdAdminId) {
    await pool.query(`DELETE FROM session WHERE sess->>'adminAccountId' = $1`, [String(createdAdminId)]);
    await db.delete(adminAccountsTable).where(eq(adminAccountsTable.id, createdAdminId));
  }
  if (createdRestaurantId) {
    await db.delete(menuItemsTable).where(eq(menuItemsTable.restaurantId, createdRestaurantId));
    await db.delete(restaurantsTable).where(eq(restaurantsTable.id, createdRestaurantId));
  }
  if (createdVisitorId) {
    await pool.query(`DELETE FROM session WHERE sess->>'visitorAccountId' = $1`, [String(createdVisitorId)]);
    await db.delete(visitorAccountsTable).where(eq(visitorAccountsTable.id, createdVisitorId));
  }
  await db.delete(visitorOtpCodesTable).where(eq(visitorOtpCodesTable.phone, otpPhone));
  if (uploadedObjectPath) {
    const storage = new ObjectStorageService();
    const uploadedFile = await storage.getObjectEntityFile(uploadedObjectPath);
    await uploadedFile.delete();
  }
  const hashedKeys = [
    ...cleanupRateKeys.map(keyHash),
    keyHash("visitor_otp_verify_ip:127.0.0.1"),
    keyHash(`visitor_otp_verify_phone:${otpPhone}`),
    keyHash("storage_image_upload:127.0.0.1"),
  ];
  await pool.query("DELETE FROM set_menu_persistent_rate_limits WHERE key_hash = ANY($1::text[])", [hashedKeys]);
});