/**
 * Integration tests — Admin account security
 *
 * Covers:
 *  1. Changing an admin password invalidates all OTHER sessions while keeping
 *     the session used to perform the change alive.
 *  2. The admin login endpoint is rate-limited after 10 consecutive failures.
 *
 * Requires the API server on $API_BASE_URL (default: http://localhost:8080).
 * Uses Node's built-in fetch (Node 18+).
 */

import { describe, it, expect, afterAll } from "vitest";
import { pool } from "@workspace/db";

const BASE = process.env.API_BASE_URL ?? "http://localhost:8080";
const ADMIN_EMAIL = process.env.TEST_ADMIN_EMAIL ?? "admin@setmenu.app";
const ADMIN_PASS = process.env.TEST_ADMIN_PASS ?? "Admin@2026";
/** Temporary password used during the test — reset back afterwards. */
const TEMP_PASS = "Temp@Test9!";
const TEST_AGREEMENT_VERSION = "registration-immutability-test";
const TEST_AGREEMENT_TEXT = "نص اختبار ثابت لاتفاقية التسجيل.";
const LEGACY_AGREEMENT_VERSION = "legacy-registration-version";
const LEGACY_AGREEMENT_TEXT = "نص قبول محفوظ من إصدار قديم.";
const LEGACY_AGREEMENT_NUMBER = "TEST-LEGACY-REGISTRATION-AGREEMENT";

function extractSessionCookie(headers: Headers): string {
  // express-session sends "connect.sid=…; Path=/; HttpOnly; …"
  const raw = headers.get("set-cookie") ?? "";
  const match = raw.match(/connect\.sid=[^;]+/);
  return match ? match[0] : "";
}

async function login(email: string, pass: string): Promise<{ cookie: string; ok: boolean }> {
  const res = await fetch(`${BASE}/api/admin/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: pass }),
  });
  const cookie = extractSessionCookie(res.headers);
  return { cookie, ok: res.ok };
}

async function getMe(cookie: string): Promise<number> {
  const res = await fetch(`${BASE}/api/admin/auth/me`, {
    headers: { Cookie: cookie },
  });
  return res.status;
}

async function changePassword(
  cookie: string,
  currentPassword: string,
  newPassword: string,
): Promise<number> {
  const res = await fetch(`${BASE}/api/admin/auth/password`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ currentPassword, newPassword, confirmPassword: newPassword }),
  });
  return res.status;
}

async function getCompanySettings(cookie: string): Promise<{ status: number; body: { registrationAgreementVersion: string; registrationAgreementText: string } }> {
  const res = await fetch(`${BASE}/api/admin/company-settings`, { headers: { Cookie: cookie } });
  return { status: res.status, body: await res.json() as { registrationAgreementVersion: string; registrationAgreementText: string } };
}

async function updateCompanySettings(
  cookie: string,
  body: { registrationAgreementVersion: string; registrationAgreementText: string },
): Promise<number> {
  const res = await fetch(`${BASE}/api/admin/company-settings`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify(body),
  });
  return res.status;
}

describe("Session invalidation after password change", () => {
  let cookieA = "";
  let cookieB = "";

  it("Session A and Session B both start authenticated", async () => {
    const a = await login(ADMIN_EMAIL, ADMIN_PASS);
    const b = await login(ADMIN_EMAIL, ADMIN_PASS);

    expect(a.ok).toBe(true);
    expect(b.ok).toBe(true);
    expect(a.cookie).toBeTruthy();
    expect(b.cookie).toBeTruthy();
    // After session regeneration on login, each session gets a unique ID
    expect(a.cookie).not.toBe(b.cookie);

    cookieA = a.cookie;
    cookieB = b.cookie;
  });

  it("Session A can reach /admin/auth/me before password change", async () => {
    expect(await getMe(cookieA)).toBe(200);
  });

  it("Session B can reach /admin/auth/me before password change", async () => {
    expect(await getMe(cookieB)).toBe(200);
  });

  it("Changing password from Session A returns 200", async () => {
    const status = await changePassword(cookieA, ADMIN_PASS, TEMP_PASS);
    expect(status).toBe(200);
  });

  it("Session A (the one that changed) remains authenticated", async () => {
    expect(await getMe(cookieA)).toBe(200);
  });

  it("Session B (the other session) is now invalidated — returns 401", async () => {
    expect(await getMe(cookieB)).toBe(401);
  });

  it("prevents reused terms versions, including legacy acceptance records", async () => {
    const original = await getCompanySettings(cookieA);
    expect(original.status).toBe(200);
    await pool.query("DELETE FROM set_menu_registration_agreement_versions WHERE version = $1", [TEST_AGREEMENT_VERSION]);
    await pool.query("DELETE FROM set_menu_registration_agreement_versions WHERE version = $1", [LEGACY_AGREEMENT_VERSION]);
    await pool.query("DELETE FROM set_menu_agreements WHERE agreement_number = $1", [LEGACY_AGREEMENT_NUMBER]);
    await pool.query(
      `INSERT INTO set_menu_agreements (
        agreement_number, agreement_type, status, party_name, start_date,
        accepted_terms_version, accepted_terms_text, accepted_at
      ) VALUES ($1, 'registration_acceptance', 'pending_signature', 'Legacy Agreement Test', CURRENT_DATE, $2, $3, NOW())`,
      [LEGACY_AGREEMENT_NUMBER, LEGACY_AGREEMENT_VERSION, LEGACY_AGREEMENT_TEXT],
    );

    try {
      expect(await updateCompanySettings(cookieA, {
        registrationAgreementVersion: TEST_AGREEMENT_VERSION,
        registrationAgreementText: TEST_AGREEMENT_TEXT,
      })).toBe(200);
      expect(await updateCompanySettings(cookieA, {
        registrationAgreementVersion: TEST_AGREEMENT_VERSION,
        registrationAgreementText: "نص مختلف يجب رفضه لنفس الإصدار.",
      })).toBe(400);
      expect(await updateCompanySettings(cookieA, {
        registrationAgreementVersion: original.body.registrationAgreementVersion,
        registrationAgreementText: original.body.registrationAgreementText,
      })).toBe(200);
      expect(await updateCompanySettings(cookieA, {
        registrationAgreementVersion: LEGACY_AGREEMENT_VERSION,
        registrationAgreementText: "نص مختلف يجب رفضه لإصدار قديم.",
      })).toBe(400);
    } finally {
      await updateCompanySettings(cookieA, {
        registrationAgreementVersion: original.body.registrationAgreementVersion,
        registrationAgreementText: original.body.registrationAgreementText,
      });
      await pool.query("DELETE FROM set_menu_registration_agreement_versions WHERE version = $1", [TEST_AGREEMENT_VERSION]);
      await pool.query("DELETE FROM set_menu_registration_agreement_versions WHERE version = $1", [LEGACY_AGREEMENT_VERSION]);
      await pool.query("DELETE FROM set_menu_agreements WHERE agreement_number = $1", [LEGACY_AGREEMENT_NUMBER]);
    }
  });

  afterAll(async () => {
    // Restore original password so other tests/runs are not affected
    await changePassword(cookieA, TEMP_PASS, ADMIN_PASS);
  });
});

/* ── Suite 2: Admin login rate limiter ──────────────────────────────── */
describe("Admin login rate limiter", () => {
  // Use a unique email so this suite doesn't interfere with Suite 1's counter
  const RL_EMAIL = `ratelimit-admin-${Date.now()}@test.invalid`;

  async function adminLogin(email: string, pass: string): Promise<number> {
    const res = await fetch(`${BASE}/api/admin/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: pass }),
    });
    return res.status;
  }

  it("Returns 401 for a single bad-password attempt", async () => {
    expect(await adminLogin(RL_EMAIL, "wrong1")).toBe(401);
  });

  it("Returns 429 after 10 consecutive failures for the same email", async () => {
    // Already sent 1 above; send 9 more to hit the limit
    for (let i = 0; i < 9; i++) {
      await adminLogin(RL_EMAIL, `wrong${i + 2}`);
    }
    // The 11th attempt must be blocked
    expect(await adminLogin(RL_EMAIL, "stillWrong")).toBe(429);
  });
});
