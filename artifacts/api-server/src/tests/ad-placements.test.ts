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
      placement text NOT NULL DEFAULT 'page', preferred_slot integer, media_slides jsonb, approved_start_date date, approved_end_date date,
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
    CREATE TABLE ad_placement_configs (
      id serial PRIMARY KEY,
      placement_type text NOT NULL CHECK (placement_type IN ('FIRST_APPEARANCE', 'PAGE')),
      placement_key varchar(100) NOT NULL,
      max_slots integer NOT NULL DEFAULT 3 CHECK (max_slots > 0),
      created_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT uq_ad_placement_configs_type_key UNIQUE (placement_type, placement_key)
    );
    CREATE TABLE ad_daily_bookings (
      id serial PRIMARY KEY,
      config_id integer NOT NULL REFERENCES ad_placement_configs(id),
      ad_id integer NOT NULL REFERENCES set_menu_ads(id) ON DELETE CASCADE,
      restaurant_id integer NOT NULL REFERENCES set_menu_restaurants(id),
      booking_date date NOT NULL,
      slot_order integer,
      status text NOT NULL CHECK (status IN ('CONFIRMED', 'WAITLISTED', 'CANCELLED')),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT uq_active_slot UNIQUE (config_id, booking_date, slot_order) DEFERRABLE INITIALLY DEFERRED
    );
    CREATE TABLE ad_slot_audit_logs (
      id serial PRIMARY KEY,
      config_id integer NOT NULL REFERENCES ad_placement_configs(id),
      booking_date date NOT NULL,
      actor_id text NOT NULL,
      action varchar(40) NOT NULL,
      reason text,
      diff_json jsonb NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE ad_pricing_config (
      id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      currency text NOT NULL DEFAULT 'SAR',
      pricing_json jsonb NOT NULL,
      updated_by text,
      updated_at timestamptz NOT NULL DEFAULT now()
    );
  `);
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const role = req.header("x-test-role");
    if (role) {
      req.session = { adminRole: role, adminAccountId: 1 } as express.Request["session"];
    }
    next();
  });
  app.use(router);
  app.use((_error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ error: "Transaction failed" });
  });
  server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
beforeEach(async () => {
  vi.clearAllMocks();
  await client.query("TRUNCATE ad_slot_audit_logs, ad_daily_bookings, ad_placement_configs, set_menu_ads, set_menu_ad_invoices, set_menu_restaurants, set_menu_cities, set_menu_owner_accounts, set_menu_branch_messages RESTART IDENTITY");
  await client.query("INSERT INTO set_menu_cities VALUES (1,true,'الرياض','Riyadh'),(2,true,'جدة','Jeddah')");
  for (let id = 1; id <= 9; id++) {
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
  it("assigns slots 1..5 sequentially for FIRST_APPEARANCE, waitlists the 6th, and auto-promotes with contiguous renumbering on cancel", async () => {
    const adIds: number[] = [];
    for (let id = 1; id <= 6; id++) {
      const adId = await ad("priority", id, today, addDays(today, 2));
      adIds.push(adId);
      expect((await issue(adId, id, { approveAd: true })).status).toBe(201);
    }

    // Verify today's slots: venues 1..5 are CONFIRMED in slots 1..5; venue 6 is WAITLISTED (null)
    const beforeCancel = await client.query<{ ad_id: number; slot_order: number | null; status: string }>(
      "SELECT ad_id, slot_order, status FROM ad_daily_bookings WHERE booking_date=$1 ORDER BY id",
      [today],
    );
    expect(beforeCancel.rows).toEqual([
      { ad_id: adIds[0], slot_order: 1, status: "CONFIRMED" },
      { ad_id: adIds[1], slot_order: 2, status: "CONFIRMED" },
      { ad_id: adIds[2], slot_order: 3, status: "CONFIRMED" },
      { ad_id: adIds[3], slot_order: 4, status: "CONFIRMED" },
      { ad_id: adIds[4], slot_order: 5, status: "CONFIRMED" },
      { ad_id: adIds[5], slot_order: null, status: "WAITLISTED" },
    ]);

    // Public visitor promotions must expose ONLY the 5 confirmed priority venues in slot order (1..5)
    const promosBefore = await (await fetch(`${base}/visitor/promotions`)).json() as Array<{ restaurantId: number; slotOrder: number }>;
    expect(promosBefore.map((p) => ({ restaurantId: p.restaurantId, slotOrder: p.slotOrder }))).toEqual([
      { restaurantId: 1, slotOrder: 1 },
      { restaurantId: 2, slotOrder: 2 },
      { restaurantId: 3, slotOrder: 3 },
      { restaurantId: 4, slotOrder: 4 },
      { restaurantId: 5, slotOrder: 5 },
    ]);

    // 5-day availability must show FULL for the 3 booked days with waitlistCount = 1, and AVAILABLE (1..5) for days 4-5
    const availRes = await fetch(`${base}/ad-slots/availability?placement=priority&cityId=1&kind=restaurant&fromDate=${today}`, {
      headers: { "x-test-role": "super_admin" },
    });
    expect(availRes.status).toBe(200);
    const avail = await availRes.json() as {
      placementType: string;
      canBookFullRange: boolean;
      days: Array<{ date: string; maxSlots: number; state: string; openSlots: number[]; waitlistCount: number }>;
    };
    expect(avail.placementType).toBe("FIRST_APPEARANCE");
    expect(avail.canBookFullRange).toBe(false);
    expect(avail.days).toHaveLength(5);
    expect(avail.days[0]).toMatchObject({ date: today, maxSlots: 5, state: "FULL", openSlots: [], waitlistCount: 1 });
    expect(avail.days[3]).toMatchObject({ date: addDays(today, 3), maxSlots: 5, state: "AVAILABLE", openSlots: [1, 2, 3, 4, 5], waitlistCount: 0 });

    // Archive ad #1 (slot 1) -> ads #2..#5 shift to slots 1..4, waitlisted ad #6 is auto-promoted to slot 5!
    const delRes = await fetch(`${base}/admin/ads/${adIds[0]}`, {
      method: "DELETE",
      headers: { "x-test-role": "super_admin" },
    });
    expect(delRes.status).toBe(200);

    const afterCancel = await client.query<{ ad_id: number; slot_order: number | null; status: string }>(
      "SELECT ad_id, slot_order, status FROM ad_daily_bookings WHERE booking_date=$1 AND status <> 'CANCELLED' ORDER BY slot_order ASC",
      [today],
    );
    expect(afterCancel.rows).toEqual([
      { ad_id: adIds[1], slot_order: 1, status: "CONFIRMED" },
      { ad_id: adIds[2], slot_order: 2, status: "CONFIRMED" },
      { ad_id: adIds[3], slot_order: 3, status: "CONFIRMED" },
      { ad_id: adIds[4], slot_order: 4, status: "CONFIRMED" },
      { ad_id: adIds[5], slot_order: 5, status: "CONFIRMED" },
    ]);

    // Audit log recorded AUTO_ASSIGN, PROMOTE_FROM_WAITLIST, and CANCEL
    const auditActions = await client.query<{ action: string }>(
      "SELECT DISTINCT action FROM ad_slot_audit_logs ORDER BY action",
    );
    expect(auditActions.rows.map((r) => r.action)).toEqual(["AUTO_ASSIGN", "CANCEL", "PROMOTE_FROM_WAITLIST"]);

    // PAGE scope is completely independent from FIRST_APPEARANCE scope and supports 8 slots (1..8)
    const pageAvailRes = await fetch(`${base}/ad-slots/availability?placement=page&cityId=1&kind=restaurant&fromDate=${today}`, {
      headers: { "x-test-role": "super_admin" },
    });
    expect(pageAvailRes.status).toBe(200);
    const pageAvail = await pageAvailRes.json() as {
      placementType: string;
      canBookFullRange: boolean;
      days: Array<{ maxSlots: number; openSlots: number[] }>;
    };
    expect(pageAvail.placementType).toBe("PAGE");
    expect(pageAvail.canBookFullRange).toBe(true);
    expect(pageAvail.days[0]).toMatchObject({ maxSlots: 8, openSlots: [1, 2, 3, 4, 5, 6, 7, 8] });
  });

  it("honors explicit preferred_slot selection up to slot 8 for PAGE and enforces Super Admin ad pricing updates", async () => {
    // Only Super Admin may update ad slot pricing
    const forbidden = await fetch(`${base}/admin/ad-pricing`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-test-role": "ads_specialist" },
      body: JSON.stringify({ priority: { slot1: 200, slot2: 150, slot3: 100, slot4: 80, slot5: 60 } }),
    });
    expect(forbidden.status).toBe(403);

    const updated = await fetch(`${base}/admin/ad-pricing`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-test-role": "super_admin" },
      body: JSON.stringify({
        priority: { slot1: 250, slot2: 180, slot3: 110, slot4: 85, slot5: 60 },
        page: { slot1: 140, slot2: 120, slot3: 100, slot4: 85, slot5: 70, slot6: 55, slot7: 45, slot8: 35 },
        map: { dailyPrice: 85 },
      }),
    });
    expect(updated.status).toBe(200);
    expect(await (await fetch(`${base}/ad-pricing`)).json()).toMatchObject({
      priority: { slot1: 250, slot2: 180, slot3: 110, slot4: 85, slot5: 60 },
      page: { slot1: 140, slot2: 120, slot3: 100, slot4: 85, slot5: 70, slot6: 55, slot7: 45, slot8: 35 },
      map: { dailyPrice: 85 },
    });

    // Venue 1 explicitly selects Slot #8 for PAGE -> gets Slot #8 directly even when Slot #1 is open
    const ad1 = await ad("page", 1, today, today);
    await client.query("UPDATE set_menu_ads SET preferred_slot = 8 WHERE id = $1", [ad1]);
    expect((await issue(ad1, 1, { approveAd: true })).status).toBe(201);

    // Venue 2 also requests Slot #8 on the same day -> waitlisted without bumping Venue 1
    const ad2 = await ad("page", 2, today, today);
    await client.query("UPDATE set_menu_ads SET preferred_slot = 8 WHERE id = $1", [ad2]);
    expect((await issue(ad2, 2, { approveAd: true })).status).toBe(201);

    const rows = await client.query<{ ad_id: number; slot_order: number | null; status: string }>(
      "SELECT ad_id, slot_order, status FROM ad_daily_bookings WHERE booking_date=$1 ORDER BY id",
      [today],
    );
    expect(rows.rows).toEqual([
      { ad_id: ad1, slot_order: 8, status: "CONFIRMED" },
      { ad_id: ad2, slot_order: null, status: "WAITLISTED" },
    ]);
  });

  it("exposes multi-slide mediaSlides for approved map ads in visitor promotions", async () => {
    const mapAdId = await ad("map", 1, today, end);
    const slides = [
      { imageUrl: "/api/storage/objects/uploads/slide1.webp", title: "عرض الغداء", description: "خصم 20% على الوجبات" },
      { imageUrl: "/api/storage/objects/uploads/slide2.webp", title: "عرض العشاء", description: "مشروب مجاني مع كل طلب" },
    ];
    await client.query("UPDATE set_menu_ads SET media_slides = $1::jsonb WHERE id = $2", [JSON.stringify(slides), mapAdId]);
    expect((await issue(mapAdId, 1, { approveAd: true })).status).toBe(201);

    const promos = await (await fetch(`${base}/visitor/promotions`)).json() as Array<{ restaurantId: number; placement: string; mediaSlides: unknown }>;
    expect(promos).toMatchObject([{ restaurantId: 1, placement: "map", mediaSlides: slides }]);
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
    const ranges = Array.from({ length: 5 }, () => ({ startDate: today, endDate: end }));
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
