import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { pool } from "@workspace/db";

const state = vi.hoisted(() => ({ database: null as NodePgDatabase | null }));
vi.mock("@workspace/db", async (original) => ({
  ...await original<typeof import("@workspace/db")>(),
  db: new Proxy({}, {
    get: (_target, key) => {
      const value = Reflect.get(state.database!, key);
      return typeof value === "function" ? value.bind(state.database) : value;
    },
  }),
}));
vi.mock("../lib/setMenuSeed", () => ({ ensureSetMenuSeeded: async () => undefined }));
vi.mock("../lib/adminAuditLog", () => ({ logAudit: vi.fn(async () => undefined) }));
import adminRouter from "../routes/admin";
import restaurantRouter from "../routes/restaurants";

const connectTestDatabase = () => pool.connect();
let connection: Awaited<ReturnType<typeof connectTestDatabase>>;
let server: Server;
let base: string;
beforeAll(async () => {
  connection = await pool.connect();
  await connection.query("BEGIN");
  // Session-local shadows keep all customer records untouched and unread.
  for (const table of [
    "set_menu_admin_accounts", "set_menu_owner_accounts", "set_menu_cities", "set_menu_restaurants",
    "set_menu_meal_packages", "set_menu_restaurant_images", "set_menu_restaurant_analytics",
    "set_menu_menu_items", "set_menu_branch_messages", "set_menu_ads",
    "set_menu_subscription_invoices", "set_menu_ad_invoices", "set_menu_billing_sessions",
    "set_menu_restaurant_analytics_daily",
  ]) {
    await connection.query(`CREATE TEMP TABLE ${table} (LIKE public.${table} INCLUDING DEFAULTS) ON COMMIT DROP`);
  }
  await connection.query(`ALTER TABLE set_menu_ad_invoices ADD COLUMN IF NOT EXISTS discount jsonb;
    ALTER TABLE set_menu_subscription_invoices ADD COLUMN IF NOT EXISTS discount jsonb`);
  await connection.query(`INSERT INTO set_menu_admin_accounts (id,name,email,password_hash,role,is_active) VALUES
    (1,'Archive test admin','archive-admin@example.test','not-a-login','super_admin',true),
    (2,'Inactive admin','inactive@example.test','not-a-login','super_admin',false)`);
  await connection.query(`INSERT INTO set_menu_owner_accounts (id,name,email,password_hash,is_active)
    VALUES (1,'Archive owner','archive-owner@example.test','not-a-login',true)`);
  await connection.query(`INSERT INTO set_menu_cities (id,name_ar,name_en) VALUES (1,'مدينة اختبار','Test City')`);
  await connection.query(`INSERT INTO set_menu_restaurants
    (id,owner_account_id,city_id,name,phone,summary,logo_url,google_maps_url,subscription_status,subscription_ends_at,deleted_at)
    VALUES (10,1,1,'Archived venue','0500000000','','','','inactive','2030-01-01','2026-11-01'),
    (11,1,1,'Live venue','0500000001','','','','inactive','2030-01-01',null)`);
  state.database = drizzle(connection);
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const identity = req.get("x-test-identity");
    req.session = (identity === "admin" ? { adminAccountId: 1 } :
      identity === "inactive" ? { adminAccountId: 2 } :
      identity === "owner" ? { ownerAccountId: 1 } : {}) as typeof req.session;
    Object.assign(req, { log: { error: vi.fn(), warn: vi.fn() } });
    next();
  });
  // Match production ordering: the admin router has catch-all auth middleware.
  app.use("/api", restaurantRouter, adminRouter);
  app.use((error: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ testError: error.message });
  });
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No test listener");
  base = `http://127.0.0.1:${address.port}/api`;
});

const get = (path: string, identity = "admin") => fetch(`${base}${path}`, { headers: { "x-test-identity": identity } });
describe("Archived full profile reads", () => {
  it.each([10, 11])("returns the full admin profile for venue %i", async (id) => {
    const response = await get(`/admin/restaurants/${id}/full`);
    const body = await response.json();
    expect(body, JSON.stringify(body)).toMatchObject({ id, name: id === 10 ? "Archived venue" : "Live venue", packages: [], menuItems: [], ads: [] });
    expect(response.status).toBe(200);
  });
  it("does not restore or reactivate an archived venue when reading it", async () => {
    await get("/admin/restaurants/10/full");
    const { rows } = await connection.query("SELECT deleted_at, subscription_status FROM set_menu_restaurants WHERE id=10");
    expect(rows[0].deleted_at).not.toBeNull();
    expect(rows[0].subscription_status).toBe("inactive");
  });
  it.each(["public", "owner", "inactive"])("denies full admin profile access to %s", async (identity) => {
    expect((await get("/admin/restaurants/10/full", identity)).status).toBe(401);
  });
  it.each(["public", "owner"])("keeps archived venues hidden from the %s detail endpoint", async (identity) => {
    expect((await get("/restaurants/10", identity)).status).toBe(404);
  });
  it("returns 404 for a genuinely missing venue", async () => {
    expect((await get("/admin/restaurants/999/full")).status).toBe(404);
  });
});
afterAll(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  if (connection) {
    await connection.query("ROLLBACK");
    connection.release();
  }
});
