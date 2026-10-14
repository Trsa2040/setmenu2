import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import express from "express";
import session from "express-session";
import bcrypt from "bcrypt";
import pino from "pino";
import pinoHttp from "pino-http";
import { eq, inArray } from "drizzle-orm";
import { adminAccountsTable, agreementsTable, db, ownerAccountsTable } from "@workspace/db";
import ownerAuthRouter from "../routes/auth";
import adminAuthRouter from "../routes/adminAuth";

/** Reproduce PostgreSQL's asynchronous deletion after the HTTP response ends. */
class DelayedDestroyStore extends session.MemoryStore {
  completed = 0;
  failNextDestroy = false;
  override destroy(sid: string, callback?: (error?: unknown) => void): void {
    const fail = this.failNextDestroy;
    this.failNextDestroy = false;
    setTimeout(() => {
      if (fail) {
        callback?.(new Error("Synthetic session store failure"));
        this.completed++;
        return;
      }
      super.destroy(sid, () => {
        callback?.();
        this.completed++;
      });
    }, 50);
  }
}

const store = new DelayedDestroyStore();
const suffix = randomUUID();
const adminEmail = `session-regression-${suffix}@test.invalid`;
const adminPassword = `Synthetic!9-${randomUUID()}`;
const ownerIds: number[] = [];
let adminId: number;
let base: string;
let server: Server;

function cookie(response: Response): string {
  return response.headers.get("set-cookie")?.match(/connect\.sid=[^;]+/)?.[0] ?? "";
}

beforeAll(async () => {
  for (const state of ["inactive", "unverified", "pending"]) {
    const [owner] = await db.insert(ownerAccountsTable).values({
      name: `Session regression ${state}`,
      email: `${state}-${suffix}@test.invalid`,
      passwordHash: await bcrypt.hash(`Unused!9-${randomUUID()}`, 4),
      isActive: state !== "inactive",
      requiresEmailVerification: state === "unverified",
    }).returning();
    ownerIds.push(owner.id);
  }
  await db.insert(agreementsTable).values({
    ownerAccountId: ownerIds[2],
    agreementNumber: `SESSION-REGRESSION-${suffix}`,
    agreementType: "registration_acceptance",
    partyName: "Synthetic session regression",
    status: "pending_signature",
    startDate: "2026-10-14",
  });
  const [admin] = await db.insert(adminAccountsTable).values({
    name: "Synthetic session regression",
    email: adminEmail,
    passwordHash: await bcrypt.hash(adminPassword, 4),
    role: "support_agent",
  }).returning();
  adminId = admin.id;

  const app = express();
  app.use(express.json());
  app.use(pinoHttp({ logger: pino({ enabled: false }) }));
  app.use(session({ store, secret: "isolated-session-regression-only", resave: false, saveUninitialized: false }));
  // Test-only session seeding, never registered in the actual application.
  app.post("/test/session/:ownerId", (req, res) => {
    req.session.ownerAccountId = Number(req.params.ownerId);
    req.session.save(() => res.json({ ok: true }));
  });
  app.get("/test/health", (_req, res) => res.json({ ok: true }));
  app.use("/api", ownerAuthRouter);
  app.use("/api", adminAuthRouter);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Test server unavailable");
  base = `http://127.0.0.1:${address.port}`;
});

async function invalidSession(ownerId: number) {
  const seeded = await fetch(`${base}/test/session/${ownerId}`, { method: "POST" });
  const previousCompletions = store.completed;
  const response = await fetch(`${base}/api/auth/me`, { headers: { Cookie: cookie(seeded) } });
  expect(response.status).toBe(401);
  expect(await response.json()).toMatchObject({ error: "الحساب موقوف أو غير موجود" });
  expect(response.headers.get("set-cookie")).toMatch(/connect\.sid=;/);
  for (let attempt = 0; attempt < 100 && store.completed === previousCompletions; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  expect(store.completed).toBeGreaterThan(previousCompletions);
  expect((await fetch(`${base}/test/health`)).status).toBe(200);
}

describe("invalid sessions cannot crash login services", () => {
  it("rejects a deleted owner's stale session without writing headers after response", async () => {
    await invalidSession(2_147_483_647);
  });
  it("rejects an inactive owner's session and remains available", async () => {
    await invalidSession(ownerIds[0]);
  });
  it("rejects an unverified owner's session and remains available", async () => {
    await invalidSession(ownerIds[1]);
  });
  it("rejects a pending-review owner's session without bypassing approval", async () => {
    await invalidSession(ownerIds[2]);
  });
  it("remains fail-closed even when asynchronous store deletion fails", async () => {
    store.failNextDestroy = true;
    await invalidSession(ownerIds[0]);
  });
  it("accepts correct admin credentials and preserves the session after stale-session rejection", async () => {
    await invalidSession(ownerIds[0]);
    const login = await fetch(`${base}/api/admin/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: adminEmail, password: adminPassword }),
    });
    expect(login.status).toBe(200);
    const adminCookie = cookie(login);
    expect(adminCookie).toBeTruthy();
    const me = await fetch(`${base}/api/admin/auth/me`, { headers: { Cookie: adminCookie } });
    expect(me.status).toBe(200);
    expect(await me.json()).toMatchObject({ id: adminId });
    expect((await fetch(`${base}/test/health`)).status).toBe(200);
  });
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  if (ownerIds.length) {
    await db.delete(agreementsTable).where(inArray(agreementsTable.ownerAccountId, ownerIds));
    await db.delete(ownerAccountsTable).where(inArray(ownerAccountsTable.id, ownerIds));
  }
  if (adminId) await db.delete(adminAccountsTable).where(eq(adminAccountsTable.id, adminId));
});
