/**
 * Integration test — Task #10
 * Verifies that changing an admin password invalidates all OTHER sessions
 * while keeping the session used to perform the change alive.
 *
 * Requires the API server to be running on $API_BASE_URL (default: http://localhost:8080).
 * Uses Node's built-in fetch (Node 18+).
 */

import { describe, it, expect, afterAll } from "vitest";

const BASE = process.env.API_BASE_URL ?? "http://localhost:8080";
const ADMIN_EMAIL = process.env.TEST_ADMIN_EMAIL ?? "admin@setmenu.app";
const ADMIN_PASS = process.env.TEST_ADMIN_PASS ?? "Admin@2026";
/** Temporary password used during the test — reset back afterwards. */
const TEMP_PASS = "Temp@Test9!";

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

  afterAll(async () => {
    // Restore original password so other tests/runs are not affected
    await changePassword(cookieA, TEMP_PASS, ADMIN_PASS);
  });
});
