/**
 * Integration tests — Owner account security
 *
 * Covers:
 *  1. PATCH /owner/auth/password → other sessions invalidated, current session survives
 *  2. POST /auth/login           → rate limiter blocks after 10 failures (429)
 *  3. PATCH /owner/auth/password → requires both a digit and special character
 *
 * Requires the API server on $API_BASE_URL (default: http://localhost:8080).
 * Uses Node's built-in fetch (Node 18+).
 */

import { describe, it, expect, afterAll, beforeAll } from "vitest";
import { agreementsTable, citiesTable, db, ownerAccountsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { PDFDocument } from "pdf-lib";

const BASE = process.env.API_BASE_URL ?? "http://localhost:8080";
const OWNER_EMAIL = process.env.TEST_OWNER_EMAIL ?? "owner-security-test@setmenu.app";
const OWNER_PASS = process.env.TEST_OWNER_PASS ?? "Owner@Test2026";
const TEMP_PASS = "TempOwner@9!";
let registrationCityId = 0;

/* ── helpers ─────────────────────────────────────────────────────────── */

function extractCookie(headers: Headers): string {
  const raw = headers.get("set-cookie") ?? "";
  const m = raw.match(/connect\.sid=[^;]+/);
  return m ? m[0] : "";
}

async function ownerLogin(email: string, pass: string): Promise<{ cookie: string; ok: boolean; status: number }> {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: pass }),
  });
  return { cookie: extractCookie(res.headers), ok: res.ok, status: res.status };
}

async function getMe(cookie: string): Promise<number> {
  const res = await fetch(`${BASE}/api/auth/me`, { headers: { Cookie: cookie } });
  return res.status;
}

async function changeOwnerPassword(
  cookie: string,
  currentPassword: string,
  newPassword: string,
): Promise<{ status: number; cookie: string }> {
  const res = await fetch(`${BASE}/api/owner/auth/password`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ currentPassword, newPassword, confirmPassword: newPassword }),
  });
  return { status: res.status, cookie: extractCookie(res.headers) };
}

async function restoreOriginalPassword(): Promise<void> {
  const temporaryLogin = await ownerLogin(OWNER_EMAIL, TEMP_PASS);
  if (!temporaryLogin.ok) return;

  const restore = await changeOwnerPassword(temporaryLogin.cookie, TEMP_PASS, OWNER_PASS);
  if (restore.status !== 200) {
    throw new Error(`Could not restore the owner test password (status ${restore.status})`);
  }
}

/** Registration only accepts a PDF uploaded through the platform in the same session. */
async function stageRegisterPdf(): Promise<{ cookie: string; path: string }> {
  const pdf = await PDFDocument.create();
  pdf.addPage();
  const res = await fetch(`${BASE}/api/storage/uploads/document`, {
    method: "POST",
    headers: { "Content-Type": "application/pdf" },
    body: Buffer.from(await pdf.save()),
  });
  if (res.status !== 201) throw new Error(`Could not upload the test PDF (status ${res.status})`);
  const { objectPath } = await res.json() as { objectPath: string };
  return { cookie: extractCookie(res.headers), path: `/api/storage${objectPath}` };
}

/* ── Register a dedicated test owner once, before all tests ──────────── */
beforeAll(async () => {
  const [city] = await db.select({ id: citiesTable.id }).from(citiesTable).where(eq(citiesTable.isActive, true)).limit(1);
  if (!city) throw new Error("beforeAll: no city available for owner registration tests");
  registrationCityId = city.id;
  // Recover cleanly from a prior interrupted run that left the temporary password in place.
  await restoreOriginalPassword();
  const agreementResponse = await fetch(`${BASE}/api/owner/registration-agreement`);
  if (!agreementResponse.ok) {
    throw new Error(`beforeAll: could not load registration agreement (status ${agreementResponse.status})`);
  }
  const agreement = await agreementResponse.json() as { version: string };
  // Only register if the account doesn't exist yet (idempotent)
  const register = await stageRegisterPdf();
  const res = await fetch(`${BASE}/api/owner/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: register.cookie },
    body: JSON.stringify({
      companyName: "Security Test Co",
      establishmentName: "Security Test Establishment",
      cityId: registrationCityId,
      kind: "restaurant",
      logoUrl: "/api/storage/objects/uploads/00000000-0000-4000-8000-000000000003",
      email: OWNER_EMAIL,
      password: OWNER_PASS,
      phone: "0500000000",
      commercialRegNumber: "1234567890",
      commercialRegFileUrl: register.path,
      agreementVersion: agreement.version,
      agreementAccepted: true,
    }),
  });
  // 503 still means the account was created; only verification-email delivery failed.
  if (res.status !== 201 && res.status !== 409 && res.status !== 503) {
    throw new Error(`beforeAll: unexpected status ${res.status} when creating test owner`);
  }
  await db.update(ownerAccountsTable)
    .set({ requiresEmailVerification: false, emailVerifiedAt: new Date() })
    .where(eq(ownerAccountsTable.email, OWNER_EMAIL));
  // Login is gated on central approval of the registration agreement.
  const [testOwner] = await db.select({ id: ownerAccountsTable.id }).from(ownerAccountsTable)
    .where(eq(ownerAccountsTable.email, OWNER_EMAIL));
  await db.update(agreementsTable).set({ status: "active" }).where(eq(agreementsTable.ownerAccountId, testOwner.id));
});

describe("Registration agreement enforcement", () => {
  const uniqueRegistration = () => {
    const suffix = String(Date.now()).slice(-8);
    return {
      companyName: "Agreement Validation Test",
      establishmentName: `Agreement Establishment ${suffix}`,
      cityId: registrationCityId,
      kind: "restaurant" as const,
      logoUrl: "/api/storage/objects/uploads/00000000-0000-4000-8000-000000000004",
      email: `agreement-validation-${suffix}@test.invalid`,
      password: OWNER_PASS,
      phone: "0500000000",
      commercialRegNumber: `1${String(Date.now()).slice(-9)}`,
      commercialRegFileUrl: "/api/storage/objects/uploads/00000000-0000-4000-8000-000000000002",
    };
  };

  it("rejects registration when the agreement is not explicitly accepted", async () => {
    const agreementResponse = await fetch(`${BASE}/api/owner/registration-agreement`);
    const agreement = await agreementResponse.json() as { version: string };
    const res = await fetch(`${BASE}/api/owner/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...uniqueRegistration(), agreementVersion: agreement.version, agreementAccepted: false }),
    });
    expect(res.status).toBe(400);
  });

  it("rejects an outdated registration agreement version", async () => {
    const staged = await stageRegisterPdf();
    const res = await fetch(`${BASE}/api/owner/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: staged.cookie },
      body: JSON.stringify({ ...uniqueRegistration(), commercialRegFileUrl: staged.path, agreementVersion: "0.0", agreementAccepted: true }),
    });
    expect(res.status).toBe(409);
  });
});

/* ── Suite 1: Session invalidation on password change ───────────────── */
describe("Owner session invalidation after password change", () => {
  let cookieA = "";
  let cookieB = "";

  it("Session A and B both log in successfully", async () => {
    const a = await ownerLogin(OWNER_EMAIL, OWNER_PASS);
    const b = await ownerLogin(OWNER_EMAIL, OWNER_PASS);

    expect(a.ok).toBe(true);
    expect(b.ok).toBe(true);
    expect(a.cookie).toBeTruthy();
    expect(b.cookie).toBeTruthy();
    // After session.regenerate() each login gets a distinct session ID
    expect(a.cookie).not.toBe(b.cookie);

    cookieA = a.cookie;
    cookieB = b.cookie;
  });

  it("Both sessions reach /auth/me before password change", async () => {
    expect(await getMe(cookieA)).toBe(200);
    expect(await getMe(cookieB)).toBe(200);
  });

  it("Rejects new passwords that lack a digit or special character", async () => {
    const noSpecialCharacter = await changeOwnerPassword(cookieA, OWNER_PASS, "NoSpecial9");
    expect(noSpecialCharacter.status).toBe(400);

    const noDigit = await changeOwnerPassword(cookieA, OWNER_PASS, "NoDigitOnly!");
    expect(noDigit.status).toBe(400);
  });

  it("Changing password from Session A returns 200", async () => {
    const result = await changeOwnerPassword(cookieA, OWNER_PASS, TEMP_PASS);
    expect(result.status).toBe(200);
    // The server rotates the current session; a browser automatically stores this cookie.
    expect(result.cookie).toBeTruthy();
    expect(result.cookie).not.toBe(cookieA);
    cookieA = result.cookie;
  });

  it("Session A (the one that changed) remains authenticated", async () => {
    expect(await getMe(cookieA)).toBe(200);
  });

  it("Session B (the other session) is now invalidated — returns 401", async () => {
    expect(await getMe(cookieB)).toBe(401);
  });

  afterAll(async () => {
    await restoreOriginalPassword();
  });
});

/* ── Suite 2: Rate limiter on login ─────────────────────────────────── */
describe("Login rate limiter", () => {
  // Use a unique email so this suite doesn't interfere with Suite 1's counter
  const RL_EMAIL = `ratelimit-owner-${Date.now()}@test.invalid`;

  it("Returns 401 for a single bad-password attempt", async () => {
    const res = await ownerLogin(RL_EMAIL, "wrong1");
    expect(res.status).toBe(401);
  });

  it("Returns 429 after 10 consecutive failures for the same email", async () => {
    // We already sent 1 failure above; send 9 more to hit the limit
    for (let i = 0; i < 9; i++) {
      await ownerLogin(RL_EMAIL, `wrong${i + 2}`);
    }
    // The 11th attempt should be blocked
    const res = await ownerLogin(RL_EMAIL, "stillWrong");
    expect(res.status).toBe(429);
  });
});
