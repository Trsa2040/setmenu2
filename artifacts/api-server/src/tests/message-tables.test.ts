import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import { branchMessagesTable, ownerToAdminMessagesTable, pool } from "@workspace/db";

async function connectIsolatedDatabase() { return pool.connect(); }
type PoolClient = Awaited<ReturnType<typeof connectIsolatedDatabase>>;
const state = vi.hoisted(() => ({
  database: null as NodePgDatabase<Record<string, unknown>> | null,
  connection: null as PoolClient | null,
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
vi.mock("../lib/adminAuditLog", () => ({ logAudit: vi.fn().mockResolvedValue(undefined) }));
vi.mock("../lib/ipRateLimiter", () => ({ allowRequest: () => true, ipKey: () => "test" }));
import adminRouter from "../routes/admin";

let server: Server;
let base: string;

beforeAll(async () => {
  state.connection = await pool.connect();
  // Copies of the real table shapes, visible to this connection only.
  for (const name of ["set_menu_restaurants", "set_menu_branch_messages", "set_menu_owner_to_admin_messages"]) {
    await state.connection.query(`CREATE TEMP TABLE ${name} (LIKE public.${name} INCLUDING DEFAULTS)`);
  }
  await state.connection.query(`INSERT INTO set_menu_restaurants
    (id,city_id,name,logo_url,summary,phone,google_maps_url,subscription_ends_at)
    VALUES (10,1,'فرع','','','0500000000','https://maps.google.com','2030-01-01')`);
  state.database = drizzle(state.connection);
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    Object.assign(req, { session: { adminAccountId: 7 }, log: { warn: vi.fn(), error: vi.fn() } });
    next();
  });
  app.use("/api", adminRouter);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No test listener");
  base = `http://127.0.0.1:${address.port}/api`;
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  state.connection?.release(true);
});

describe("Message tables match the code", () => {
  it("saves and reads owner messages through full-row queries", async () => {
    const db = state.database!;
    const [saved] = await db.insert(ownerToAdminMessagesTable)
      .values({ restaurantId: 10, subject: "طلب", body: "نص" }).returning();
    await db.update(ownerToAdminMessagesTable).set({ isRead: true }).where(eq(ownerToAdminMessagesTable.id, saved.id));
    expect(await db.select().from(ownerToAdminMessagesTable)).toMatchObject([{ id: saved.id, isRead: true }]);
  });

  it("lets central administration send a message", async () => {
    const response = await fetch(`${base}/admin/messages`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ restaurantId: 10, subject: "تنبيه", body: "مرحباً" }),
    });
    expect(response.status).toBe(201);
    expect(await state.database!.select().from(branchMessagesTable))
      .toMatchObject([{ restaurantId: 10, subject: "تنبيه", senderAdminId: 7 }]);
  });
});
