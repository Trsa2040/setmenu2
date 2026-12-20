import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({ db: null as typeof import("@workspace/db").db | null }));
vi.mock("@workspace/db", async importOriginal => {
  const actual = await importOriginal<typeof import("@workspace/db")>();
  return { ...actual, db: new Proxy(actual.db, { get(target, property) {
    const source = fixture.db ?? target;
    const value: unknown = Reflect.get(source, property);
    return typeof value === "function" ? value.bind(source) : value;
  } }) };
});
vi.mock("../middlewares/requireAdmin", () => ({
  requireAdmin: (roles: string[]) => (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const role = req.header("x-test-role") ?? "";
    if (!roles.includes(role)) { res.status(403).json({ error: "Forbidden" }); return; }
    req.session = { adminRole: role } as express.Request["session"];
    next();
  },
}));
vi.mock("../lib/priceCurrency", () => ({ validatePriceCurrency: async () => null }));
vi.mock("../lib/adminAuditLog", () => ({ logAudit: vi.fn(async () => undefined) }));

import { pool } from "@workspace/db";
import router from "../routes/ads";
import { businessDate, addDays } from "../lib/billing-calendar";
import { exceedsPriorityCapacity } from "../lib/ad-placements";
import { logAudit } from "../lib/adminAuditLog";

const schema = `ad_placement_test_${randomUUID().replaceAll("-", "")}`;
function connectTestClient() { return pool.connect(); }
let client: Awaited<ReturnType<typeof connectTestClient>>;
let server: Server;
let base: string;
const today = businessDate();
const end = addDays(today, 10);
beforeAll(async () => {
  client = await pool.connect();
  await client.query(`CREATE SCHEMA ${schema}`);
  await client.query(`SET search_path TO ${schema}`);
  // The proxy deliberately swaps the pool-backed client for one isolated connection.
  fixture.db = drizzle(client) as unknown as typeof import("@workspace/db").db;
  // Isolated tables and sequences: these routes cannot reach any real venue or invoice.
  await client.query(`
    CREATE TABLE set_menu_restaurants (id serial PRIMARY KEY, name text, name_en text, city_id integer, kind text,
      approval_status text, subscription_status text, subscription_ends_at date, deleted_at timestamptz,
      start_date date, latitude text, longitude text, owner_account_id integer);
    CREATE TABLE set_menu_cities (id integer PRIMARY KEY, is_active boolean, name_ar text, name_en text);
    CREATE TABLE set_menu_owner_accounts (id integer PRIMARY KEY, is_active boolean);
    CREATE TABLE set_menu_ads (
      id serial PRIMARY KEY, restaurant_id integer NOT NULL, city_id integer NOT NULL, kind text NOT NULL,
      placement text NOT NULL DEFAULT 'page', approved_start_date date, approved_end_date date,
      image_url text NOT NULL, title text NOT NULL, title_en text, description text NOT NULL DEFAULT '', description_en text,
      start_date date NOT NULL, end_date date NOT NULL, price integer NOT NULL DEFAULT 0, currency text NOT NULL DEFAULT 'SAR',
      status text NOT NULL DEFAULT 'active', is_active boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE set_menu_ad_invoices (
      id serial PRIMARY KEY, ad_id integer, restaurant_id integer, amount integer, discount jsonb,
      placement text NOT NULL DEFAULT 'page', is_complimentary boolean NOT NULL DEFAULT false,
      currency text NOT NULL DEFAULT 'SAR', status text NOT NULL DEFAULT 'pending', due_date date,
      paid_at timestamptz, notes text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE set_menu_branch_messages (id serial, restaurant_id integer, subject text, body text, is_read boolean);
  `);
  const app = express();
  app.use(express.json(), router);
  app.use((_error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ error: "Transaction failed" });
  });
  server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
beforeEach(async () => {
  vi.clearAllMocks();
  await client.query("TRUNCATE set_menu_ads, set_menu_ad_invoices, set_menu_restaurants, set_menu_cities, set_menu_owner_accounts, set_menu_branch_messages RESTART IDENTITY");
  await client.query("INSERT INTO set_menu_cities VALUES (1,true,'الرياض','Riyadh'),(2,true,'جدة','Jeddah')");
  for (let id = 1; id <= 5; id++) {
    await client.query(`INSERT INTO set_menu_restaurants
      (id,name,name_en,city_id,kind,approval_status,subscription_status,subscription_ends_at,latitude,longitude)
      VALUES ($1,$2,$3,1,'restaurant','approved','active',$4,'24.7136','46.6753')`, [id, `منشأة ${id}`, `Venue ${id}`, end]);
  }
});
afterAll(async () => {
  if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  fixture.db = null;
  if (client) {
    try { await client.query(`DROP SCHEMA ${schema} CASCADE`); } finally { client.release(true); }
  }
});

async function ad(placement: string, restaurantId = 1, start = today, finish = end) {
  const result = await client.query<{ id: number }>(`INSERT INTO set_menu_ads
    (restaurant_id,city_id,kind,placement,image_url,title,title_en,start_date,end_date,status,is_active)
    VALUES ($1,1,'restaurant',$2,'','إعلان تجريبي','Test ad',$3,$4,'paused',false) RETURNING id`,
  [restaurantId, placement, start, finish]);
  return result.rows[0].id;
}
async function issue(adId: number, restaurantId = 1, extra: Record<string, unknown> = {}, role = "super_admin") {
  return fetch(`${base}/admin/ad-invoices`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-test-role": role },
    body: JSON.stringify({ adId, restaurantId, amount: 100, dueDate: end, currency: "SAR", ...extra }),
  });
}
describe("advertising placement approval and invoices", () => {
  it("allows independent pending invoices for all three types in the same period", async () => {
    for (const placement of ["page", "map", "priority"]) {
      const response = await issue(await ad(placement));
      expect(response.status).toBe(201);
      expect(await response.json()).toMatchObject({
        placement, currency: "SAR", status: "pending", amount: 100,
        restaurantNameEn: "Venue 1", adTitleEn: "Test ad",
      });
    }
    expect((await client.query("SELECT count(*) FROM set_menu_ad_invoices")).rows[0].count).toBe("3");
  });
  it.each([{ isComplimentary: true, approveAd: true }, { approveAd: true, startDate: today }, { discount: { method: "fixed", value: 5 } }])(
    "restricts privileged overrides to Super Admin: %j", async extra => {
      expect((await issue(await ad("map"), 1, extra, "ads_specialist")).status).toBe(403);
      expect((await client.query("SELECT count(*) FROM set_menu_ad_invoices")).rows[0].count).toBe("0");
    },
  );
  it("never activates a normal zero-price request for free", async () => {
    const id = await ad("map");
    expect((await issue(id, 1, { amount: 0, approveAd: true })).status).toBe(400);
    expect((await client.query("SELECT status FROM set_menu_ads WHERE id=$1", [id])).rows[0].status).toBe("paused");
  });
  it("documents explicit complimentary approval without inventing a payment timestamp", async () => {
    const id = await ad("map");
    const response = await issue(id, 1, { amount: 0, approveAd: true, isComplimentary: true });
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ amount: 0, currency: "SAR", placement: "map", isComplimentary: true, paidAt: null });
    expect(await (await fetch(`${base}/visitor/promotions`)).json()).toMatchObject([
      { restaurantId: 1, cityId: 1, kind: "restaurant", placement: "map", startDate: today, endDate: end },
    ]);
    await client.query("UPDATE set_menu_ads SET end_date=$1 WHERE id=$2", [addDays(today, -1), id]);
    expect(await (await fetch(`${base}/visitor/promotions`)).json()).toEqual([]);
  });
  it("approves a scheduled start but exposes no glow before that day", async () => {
    const start = addDays(today, 1);
    const id = await ad("map");
    expect((await issue(id, 1, { approveAd: true, startDate: start })).status).toBe(201);
    expect((await client.query("SELECT start_date::text AS start, status, is_active FROM set_menu_ads WHERE id=$1", [id])).rows[0])
      .toEqual({ start, status: "active", is_active: true });
    expect(await (await fetch(`${base}/visitor/promotions`)).json()).toEqual([]);
  });
  it("enforces three overlapping priority venues and rolls back the fourth invoice", async () => {
    for (let id = 1; id <= 3; id++) expect((await issue(await ad("priority", id), id, { approveAd: true })).status).toBe(201);
    const fourth = await ad("priority", 4);
    expect((await issue(fourth, 4, { approveAd: true })).status).toBe(409);
    expect((await client.query("SELECT count(*) FROM set_menu_ad_invoices")).rows[0].count).toBe("3");
    expect((await client.query("SELECT status FROM set_menu_ads WHERE id=$1", [fourth])).rows[0].status).toBe("paused");
  });
  it("does not approve a map ad without usable venue coordinates", async () => {
    await client.query("UPDATE set_menu_restaurants SET latitude=NULL WHERE id=1");
    expect((await issue(await ad("map"), 1, { approveAd: true })).status).toBe(409);
  });
  it("keeps historical currencies intact and rejects a new USD invoice", async () => {
    const id = await ad("map");
    await client.query("INSERT INTO set_menu_ad_invoices (ad_id,restaurant_id,amount,currency,status) VALUES ($1,1,80,'USD','paid')", [id]);
    expect((await issue(id, 1, { currency: "USD" })).status).toBe(400);
    expect((await issue(id)).status).toBe(201);
    expect((await client.query("SELECT amount,currency FROM set_menu_ad_invoices ORDER BY id")).rows)
      .toEqual([{ amount: 80, currency: "USD" }, { amount: 100, currency: "SAR" }]);
  });
  it("rolls back publication, invoice and message if auditing fails", async () => {
    const id = await ad("map");
    vi.mocked(logAudit).mockRejectedValueOnce(new Error("Test audit failure"));
    expect((await issue(id, 1, { approveAd: true })).status).toBe(500);
    expect((await client.query("SELECT status FROM set_menu_ads WHERE id=$1", [id])).rows[0].status).toBe("paused");
    expect((await client.query("SELECT count(*) FROM set_menu_ad_invoices")).rows[0].count).toBe("0");
    expect((await client.query("SELECT count(*) FROM set_menu_branch_messages")).rows[0].count).toBe("0");
  });
});

describe("inclusive priority date capacity", () => {
  it("counts the shared end day as occupied", () => {
    const ranges = Array.from({ length: 3 }, () => ({ startDate: today, endDate: end }));
    expect(exceedsPriorityCapacity(ranges, end, addDays(end, 1))).toBe(true);
    expect(exceedsPriorityCapacity(ranges, addDays(end, 1), addDays(end, 2))).toBe(false);
  });
  it("does not count disjoint reservations as simultaneous", () => {
    const ranges = Array.from({ length: 6 }, (_, index) => ({
      startDate: addDays(today, index), endDate: addDays(today, index),
    }));
    expect(exceedsPriorityCapacity(ranges, today, end)).toBe(false);
  });
});
