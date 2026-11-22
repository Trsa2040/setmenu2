import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { pool } from "@workspace/db";

const state = vi.hoisted(() => ({ db: null as NodePgDatabase | null }));
vi.mock("@workspace/db", async (original) => ({
  ...await original<typeof import("@workspace/db")>(),
  db: new Proxy({}, {
    get: (_target, key) => {
      const value = Reflect.get(state.db!, key);
      return typeof value === "function" ? value.bind(state.db) : value;
    },
  }),
}));
vi.mock("../middlewares/requireAdmin", () => ({
  requireAdmin: (roles?: string[]) => (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const role = req.get("x-test-role");
    if (!role) { res.sendStatus(401); return; }
    if (roles && !roles.includes(role)) { res.sendStatus(403); return; }
    next();
  },
}));
import adminRouter from "../routes/admin";

const connectTestDatabase = () => pool.connect();
let connection: Awaited<ReturnType<typeof connectTestDatabase>> | undefined;
let server: Server;
let base: string;
const today = new Date().toISOString().slice(0, 10);
const get = (path: string, role = "super_admin") =>
  fetch(`${base}${path}`, { headers: role ? { "x-test-role": role } : {} });

beforeAll(async () => {
  connection = await connectTestDatabase();
  await connection.query("BEGIN");
  for (const name of ["set_menu_owner_accounts", "set_menu_restaurants", "set_menu_cities",
    "set_menu_ad_invoices", "set_menu_subscription_invoices"]) {
    await connection.query(`CREATE TEMP TABLE ${name} (LIKE public.${name} INCLUDING DEFAULTS INCLUDING INDEXES) ON COMMIT DROP`);
  }
  await connection.query(`INSERT INTO set_menu_cities (id,name_ar,name_en) VALUES (3,'الرياض','Riyadh')`);
  await connection.query(`INSERT INTO set_menu_owner_accounts
    (id,name,email,phone,password_hash,commercial_reg_number,is_active,created_at) VALUES
    (1,$1,'owner@example.test','+٩٦٦٥٠٠٠٠٠٠٠١','not-a-login','٠٠٠١٢٣٤٥٦٧',true,'2026-01-01 12:00:00+00'),
    (2,'بدون فروع','no-venues@example.test',null,'not-a-login',null,false,'2026-01-01 12:00:00+00')`,
  ['شركة "أ", المجموعة\nفرع ۲']);
  await connection.query(`INSERT INTO set_menu_restaurants
    (id,owner_account_id,city_id,name,name_en,city_en,cuisine_type,cuisine_type_en,logo_url,summary,phone,
     commercial_reg_number,google_maps_url,latitude,approval_status,subscription_status,subscription_ends_at,rating,
     admin_notes,deleted_at,created_at) VALUES
    (10,1,3,$1,'Venue 10','Riyadh City','سعودي','Saudi','','','٠٥٠٠٠٠٠٠٠٠','٠٠١٢٣٤٥٦٧٨',
     'https://example.test/maps','-2.5','approved','active','2030-12-31','4.5',$2,null,'2026-01-02 01:02:03+00'),
    (11,1,3,'فرع مؤرشف',null,null,null,null,'','','0500000001',null,
     'https://example.test/maps',null,'approved','expired','2030-12-31','0','',now(),'2026-01-02 00:00:00+00'),
    (12,null,3,'فرع بدون ترجمة',null,null,null,null,'','','0500000002',null,
     'https://example.test/maps',null,'pending','inactive','2030-12-31','0','',null,'2026-01-03 00:00:00+00')`,
  ['فرع "أ", الرياض ١٠', ' \u200f=ملخص']);
  await connection.query(`INSERT INTO set_menu_subscription_invoices
    (id,restaurant_id,amount,status,due_date,paid_at,notes,created_at) VALUES
    (17,10,125,'paid','2026-01-05','2026-01-03 01:02:03+00',$1,'2026-01-02 00:00:00+00'),
    (18,11,75,'paid','2026-01-05',null,'','2026-01-02 00:00:00+00'),
    (19,10,327,'pending','2000-01-01',null,'','2026-01-02 00:00:00+00')`, ['ملاحظة "١", ثم\r\nسطر ۲']);
  await connection.query(`INSERT INTO set_menu_ad_invoices
    (id,ad_id,restaurant_id,amount,status,due_date,created_at) VALUES
    (17,99,10,300,'paid','2026-01-05','2026-01-02 00:00:00+00'),
    (21,99,10,100,'pending',$1,'2026-01-02 00:00:00+00'),
    (22,99,10,0,'cancelled','2026-01-06','2026-01-02 00:00:00+00')`, [today]);
  state.db = drizzle(connection);

  const app = express();
  app.use("/api", adminRouter);
  app.use((error: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).send(error.cause instanceof Error ? error.cause.message : error.message);
  });
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing test listener");
  base = `http://127.0.0.1:${address.port}/api/admin/export`;
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  if (connection) {
    try { await connection.query("ROLLBACK"); }
    finally { connection.release(); }
  }
});

// Read RFC 4180 tokens independently of the production writer, including
// embedded record separators and doubled quotes.
function parseCsv(body: string): Record<string, string>[] {
  const token = /(?:"((?:[^"]|"")*)"|([^,"\r\n]*))(,|\r\n)/y;
  const records: string[][] = [];
  let row: string[] = [];
  while (token.lastIndex < body.length) {
    const match = token.exec(body);
    if (!match) throw new Error("Malformed CSV field or record separator");
    row.push(match[1]?.replaceAll('""', '"') ?? match[2]);
    if (match[3] === "\r\n") { records.push(row); row = []; }
  }
  const headers = records.shift();
  if (!headers || row.length) throw new Error("Missing CSV header or incomplete record");
  return records.map((record) => {
    expect(record).toHaveLength(headers.length);
    return Object.fromEntries(headers.map((column, index) => [column, record[index]]));
  });
}

async function readCsv(path: string, role?: string) {
  const response = await get(path, role);
  expect(response.status, response.ok ? undefined : await response.text()).toBe(200);
  expect(response.headers.get("content-type")).toBe("text/csv; charset=utf-8");
  expect(response.headers.get("content-disposition")).toMatch(/^attachment; filename="(restaurants|owners|invoices)-\d{4}-\d{2}-\d{2}\.csv"$/);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  const raw = Buffer.from(await response.arrayBuffer()).toString("utf8");
  expect(raw.match(/\uFEFF/g)).toHaveLength(1);
  expect(raw[0]).toBe("\uFEFF");
  return parseCsv(raw.slice(1));
}

describe("Super Admin CSV downloads", () => {
  it("exports bilingual venue fields, aligned columns, and text identifiers", async () => {
    const rows = await readCsv("/restaurants");
    expect(rows.map((row) => row.id)).toEqual(["10", "12"]);
    expect(rows[0]).toMatchObject({
      name: 'فرع "أ", الرياض 10', nameEn: "Venue 10", cityNameAr: "الرياض", cityNameEn: "Riyadh", cityEn: "Riyadh City",
      cuisineType: "سعودي", cuisineTypeEn: "Saudi", phone: "'0500000000", ownerPhone: "'+966500000001",
      commercialRegNumber: "'0012345678", latitude: "-2.5", adminNotes: "' \u200f=ملخص", createdAt: "2026-01-02T01:02:03.000Z",
    });
    expect(rows[1]).toMatchObject({ nameEn: "", cityEn: "", ownerEmail: "" });
    const filtered = await readCsv("/restaurants?cityId=3&approvalStatus=approved&subscriptionStatus=active&kind=restaurant&search=Venue+10&createdFrom=2026-01-01&createdTo=2026-01-03&minRating=4&maxRating=5");
    expect(filtered.map((row) => row.id)).toEqual(["10"]);
    expect(await readCsv("/restaurants?cityId=999")).toEqual([]);
  });

  it("exports owner data and paid subscription revenue without counting archived venues as current", async () => {
    const rows = await readCsv("/owners");
    expect(rows).toEqual([
      { id: "2", name: "بدون فروع", email: "no-venues@example.test", phone: "",
        isActive: "false", restaurantCount: "0", totalRevenuePaid: "0", createdAt: "2026-01-01T12:00:00.000Z", commercialRegNumber: "" },
      { id: "1", name: 'شركة "أ", المجموعة\nفرع 2', email: "owner@example.test", phone: "'+966500000001",
        isActive: "true", restaurantCount: "1", totalRevenuePaid: "200", createdAt: "2026-01-01T12:00:00.000Z", commercialRegNumber: "'0001234567" },
    ]);
  });

  it("keeps ad and branch invoice IDs distinct, with USD amounts and inclusive due dates", async () => {
    const rows = await readCsv("/invoices?status=paid&dateFrom=2026-01-05&dateTo=2026-01-05", "finance_manager");
    expect(rows).toHaveLength(3);
    expect(rows.find((row) => row.invoiceNumber === "SM-SUB-000017")).toMatchObject({
      type: "subscription", id: "17", restaurantId: "10", restaurantName: 'فرع "أ", الرياض 10', restaurantNameEn: "Venue 10",
      ownerEmail: "owner@example.test", amount: "125", currency: "USD", status: "paid", dueDate: "2026-01-05",
      paidAt: "2026-01-03T01:02:03.000Z", notes: 'ملاحظة "1", ثم\r\nسطر 2',
    });
    expect(rows.find((row) => row.invoiceNumber === "SM-AD-000017")).toMatchObject({
      type: "ad", id: "17", amount: "300", currency: "USD", paidAt: "",
    });
    expect((await readCsv("/invoices?status=overdue")).map((row) => row.invoiceNumber)).toEqual(["SM-SUB-000019"]);
    expect((await readCsv("/invoices?status=cancelled"))[0]).toMatchObject({ amount: "0", currency: "USD" });
    expect((await get("/invoices?dateFrom=2026-02-31")).status).toBe(400);
  });

  it("keeps all three downloads restricted to their existing roles", async () => {
    expect((await get("/owners", "finance_manager")).status).toBe(403);
    expect((await get("/restaurants", "finance_manager")).status).toBe(403);
    expect((await get("/invoices", "support_agent")).status).toBe(403);
    expect((await get("/invoices", "")).status).toBe(401);
  });
});
