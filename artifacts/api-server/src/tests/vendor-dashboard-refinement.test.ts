import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { pool } from "@workspace/db";
async function connectIsolatedDatabase() { return pool.connect(); }
type PoolClient = Awaited<ReturnType<typeof connectIsolatedDatabase>>;

const state = vi.hoisted(() => ({
  database: null as NodePgDatabase<Record<string, unknown>> | null,
  connection: null as PoolClient | null,
  audit: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@workspace/db", async (original) => {
  const actual = await original<typeof import("@workspace/db")>();
  return { ...actual,
    pool: { connect: () => actual.pool.connect(), query: (...args: unknown[]) => Reflect.apply(state.connection!.query, state.connection, args) },
    db: new Proxy({}, { get: (_target, key) => {
      const value = Reflect.get(state.database!, key);
      return typeof value === "function" ? value.bind(state.database) : value;
    } }),
  };
});
vi.mock("../middlewares/requireOwner", () => ({
  requireOwner: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock("../middlewares/requireAdmin", () => ({
  requireAdmin: () => (req: express.Request, res: express.Response, next: () => void) => {
    if (req.headers["x-test-role"] !== "super_admin") { res.sendStatus(403); return; }
    next();
  },
}));
vi.mock("../lib/adminAuditLog", () => ({ logAudit: state.audit }));
vi.mock("../lib/ipRateLimiter", () => ({ allowRequest: () => true, ipKey: () => "test" }));
import ownerRouter from "../routes/owner";
import reviewRouter from "../routes/owner-profile-reviews";
import adsRouter from "../routes/ads";
import invoicePdfRouter from "../routes/owner-invoice-pdf";
import { invoiceAdText, invoiceNote } from "../lib/invoice-language";
import { addDays, businessDate } from "../lib/billing-calendar";
import { ensureInvoiceDiscountSchema } from "../lib/invoice-discounts";

let server: Server;
let base: string;
const tables = ["set_menu_owner_accounts", "set_menu_restaurants", "set_menu_branch_messages",
  "set_menu_owner_to_admin_messages", "set_menu_owner_profile_reviews", "set_menu_ads", "set_menu_ad_invoices",
  "set_menu_subscription_invoices", "set_menu_monthly_billing_invoices", "set_menu_billing_sessions",
  "set_menu_company_settings", "set_menu_registration_agreement_versions"];
beforeAll(async () => {
  state.connection = await pool.connect();
  for (const name of ["set_menu_owner_accounts", "set_menu_restaurants", "set_menu_ads", "set_menu_ad_invoices",
    "set_menu_subscription_invoices", "set_menu_monthly_billing_invoices", "set_menu_billing_sessions",
    "set_menu_company_settings"]) {
    await state.connection.query(`CREATE TEMP TABLE ${name} (LIKE public.${name} INCLUDING DEFAULTS)`);
  }
  // Ad activation reserves daily slots, so the booking tables must be isolated too.
  for (const name of ["ad_placement_configs", "ad_daily_bookings", "ad_slot_audit_logs"]) {
    await state.connection.query(`CREATE TEMP TABLE ${name} (LIKE public.${name} INCLUDING DEFAULTS INCLUDING INDEXES INCLUDING CONSTRAINTS)`);
  }
  await state.connection.query(`CREATE TEMP TABLE set_menu_registration_agreement_versions (
    id serial PRIMARY KEY, version text NOT NULL UNIQUE, text text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
  )`);
  for (const name of ["set_menu_branch_messages", "set_menu_owner_to_admin_messages"]) {
    // Deliberately no updated_at: reproduce the supported legacy schema.
    await state.connection.query(`CREATE TEMP TABLE ${name} (
      id serial PRIMARY KEY, restaurant_id integer NOT NULL, subject text NOT NULL,
      body text NOT NULL, is_read boolean DEFAULT false, created_at timestamptz DEFAULT now()
    )`);
  }
  await state.connection.query(`CREATE TEMP TABLE set_menu_owner_profile_reviews (
    id serial PRIMARY KEY, owner_id integer NOT NULL, status text DEFAULT 'pending',
    changes jsonb NOT NULL, previous jsonb NOT NULL, accepted_terms_version text, accepted_terms_text text,
    accepted_at timestamptz, created_at timestamptz DEFAULT now(),
    reviewed_at timestamptz, reviewed_by integer
  )`);
  await state.connection.query(`INSERT INTO set_menu_company_settings(id,registration_agreement_version,registration_agreement_text)
    VALUES (1,'1.0','Current test registration agreement')`);
  await state.connection.query(`INSERT INTO set_menu_owner_accounts(id,name,email,password_hash,is_active) VALUES
    (1,'Original','isolated1@example.test','not-a-password',true),(2,'Other','isolated2@example.test','not-a-password',true)`);
  await state.connection.query(`INSERT INTO set_menu_restaurants
    (id,owner_account_id,city_id,name,logo_url,summary,phone,google_maps_url,subscription_ends_at)
    VALUES (10,1,1,'First','https://example.test/logo.png','','0500000000','https://maps.google.com','2030-01-01'),
    (20,2,1,'Other','https://example.test/other.png','','0500000001','https://maps.google.com','2030-01-01')`);
  await state.connection.query(`INSERT INTO set_menu_branch_messages(restaurant_id,subject,body) VALUES
    (10,'First','Body'),(10,'Second','Body'),(20,'Other owner','Body')`);
  await state.connection.query(`INSERT INTO set_menu_ads
    (id,restaurant_id,city_id,image_url,title,start_date,end_date,status,is_active)
    VALUES (101,10,1,'https://example.test/ad.png','Original Ad','2026-01-01','2030-12-31','active',true),
    (102,10,1,'https://example.test/ad.png','Pending Ad','2026-01-01','2030-12-31','pending',false),
    (103,20,1,'https://example.test/ad.png','Other Ad','2026-01-01','2030-12-31','active',true)`);
  await state.connection.query(`INSERT INTO set_menu_ad_invoices(id,ad_id,restaurant_id,amount,status,due_date)
    VALUES (201,101,10,10,'paid','2026-12-01'),(202,101,10,5,'pending','2026-12-01')`);
  state.database = drizzle(state.connection);
  await ensureInvoiceDiscountSchema();
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    Object.assign(req, { session: { ownerAccountId: 1, adminAccountId: 7 }, log: { warn: vi.fn(), error: vi.fn() } });
    next();
  });
  app.use("/api", ownerRouter, reviewRouter, adsRouter, invoicePdfRouter);
  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ testError: err.message });
  });
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const addr = server.address();
  if (!addr || typeof addr === "string") throw new Error("No test listener");
  base = `http://127.0.0.1:${addr.port}/api`;
});
const patch = (path: string, body: object, admin = false) => fetch(`${base}${path}`, {
  method: "PATCH", headers: { "Content-Type": "application/json", ...(admin ? { "x-test-role": "super_admin" } : {}) }, body: JSON.stringify(body),
});
const acceptedProfileTerms = { agreementVersion: "1.0", agreementAccepted: true };

describe("Vendor dashboard persistence and review", () => {
  it("returns authored English names and ad copy to the owner, including with invoice data", async () => {
    const db = state.connection!;
    await db.query("UPDATE set_menu_restaurants SET name_en='Test Venue' WHERE id=10");
    await db.query("UPDATE set_menu_ads SET title_en='Breakfast offer', description='فطور لشخصين', description_en='Breakfast for two' WHERE id=101");
    await db.query("UPDATE set_menu_ad_invoices SET notes='فاتورة إعلان: Original Ad' WHERE id=201");
    try {
      const ads = await (await fetch(`${base}/owner/ads`)).json() as { id: number }[];
      expect(ads.find(({ id }) => id === 101)).toMatchObject({ restaurantNameEn: "Test Venue", titleEn: "Breakfast offer", descriptionEn: "Breakfast for two" });
      const invoices = await (await fetch(`${base}/owner/invoices?type=ad`)).json() as { id: number }[];
      expect(invoices.find(({ id }) => id === 201)).toMatchObject({
        restaurantName: "First", restaurantNameEn: "Test Venue", adTitle: "Original Ad", adTitleEn: "Breakfast offer",
        adDescription: "فطور لشخصين", adDescriptionEn: "Breakfast for two", notesAr: null, notesEn: null, amount: 10,
      });
      for (const language of ["ar", "en"]) {
        const pdf = await fetch(`${base}/owner/invoices/ad/201/pdf?language=${language}`);
        expect(pdf.status).toBe(200);
        expect(pdf.headers.get("Content-Type")).toMatch(/application\/pdf/);
        expect(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString()).toBe("%PDF-");
      }
    } finally {
      await db.query("UPDATE set_menu_restaurants SET name_en=NULL WHERE id=10");
      await db.query("UPDATE set_menu_ads SET title_en=NULL, description='', description_en=NULL WHERE id=101");
      await db.query("UPDATE set_menu_ad_invoices SET notes=DEFAULT WHERE id=201");
    }
  });

  it("localizes system notes without inventing translations of custom notes", () => {
    expect(invoiceNote("فاتورة إعلان: عرض", "en", "عرض")).toBeNull();
    expect(invoiceNote("فاتورة إعلان: عرض\nنوع الإعلان: إعلان الصفحة", "en", "عرض", "Page offer"))
      .toBe("Advertising invoice: Page offer\nAd type: Page ad");
    expect(invoiceNote("فاتورة تلقائية عند الاعتماد | تاريخ الاعتماد: ٢٠٢٦-١١-٢١", "en"))
      .toBe("Automatic invoice on approval | Approval date: 2026-11-21");
    expect(invoiceNote("تفاصيل نهائية", "en")).toBe("The original note is available in Arabic.");
    expect(invoiceNote("تفاصيل نهائية", "ar")).toBe("تفاصيل نهائية");
    expect(invoiceAdText("عرض لشخصين", " ", "en")).toBe("");
    expect(invoiceAdText("عرض لشخصين", "Breakfast for ٢", "en")).toBe("Breakfast for 2");
  });

  it("expires ads at Riyadh midnight without excluding their final calendar day", () => {
    expect(businessDate(new Date("2026-11-21T20:59:59.999Z"))).toBe("2026-11-21");
    expect(businessDate(new Date("2026-11-21T21:00:00.000Z"))).toBe("2026-11-22");
  });

  it("excludes stale active ads for visitors and requires a valid new range for owner renewal", async () => {
    const today = businessDate();
    const yesterday = addDays(today, -1);
    const tomorrow = addDays(today, 1);
    const db = state.connection!;
    await db.query(`INSERT INTO set_menu_ads
      (id,restaurant_id,city_id,image_url,title,start_date,end_date,status,is_active)
      VALUES
      (401,10,1,'https://example.test/ad.png','Expired',$1,$1,'active',true),
      (402,10,1,'https://example.test/ad.png','Last day',$1,$2,'active',true),
      (403,10,1,'https://example.test/ad.png','Future',$3,$3,'active',true),
      (404,10,1,'https://example.test/ad.png','Expired paused',$1,$1,'paused',false),
      (405,10,1,'https://example.test/ad.png','Expired deleted',$1,$1,'deleted',false)`, [yesterday, today, tomorrow]);
    await db.query("UPDATE set_menu_restaurants SET approval_status='approved', subscription_status='active' WHERE id=10");
    try {
      for (const path of ["/owner/ads", "/owner/branches/10/ads"]) {
        const expired = await fetch(`${base}${path}?status=ended`);
        expect(expired.status).toBe(200);
        const rows = await expired.json() as { id: number; status: string; isActive: boolean }[];
        expect(rows).toEqual(expect.arrayContaining([
          expect.objectContaining({ id: 401, status: "ended", isActive: false }),
          expect.objectContaining({ id: 404, status: "ended", isActive: false }),
        ]));
        expect(rows.map(({ id }) => id)).not.toContain(405);
        const active = await (await fetch(`${base}${path}?status=active`)).json() as { id: number }[];
        expect(active.map(({ id }) => id)).not.toContain(401);
      }
      const publicAds = await fetch(`${base}/ads?restaurantId=10`);
      expect(publicAds.status).toBe(200);
      expect(publicAds.headers.get("Cache-Control")).toBe("no-store");
      const publicIds = (await publicAds.json() as { id: number }[]).filter(({ id }) => id >= 400).map(({ id }) => id);
      expect(publicIds).toEqual([402]);
      expect((await patch("/owner/ads/401", { isActive: true })).status).toBe(409);
      expect((await patch("/admin/ads/401", { status: "active" }, true)).status).toBe(409);
      expect((await patch("/owner/ads/401", { startDate: yesterday, endDate: today })).status).toBe(409);
      expect((await patch("/owner/ads/401", { startDate: today })).status).toBe(409);
      expect((await patch("/owner/ads/401", { startDate: "2031-02-30", endDate: "2031-03-10" })).status).toBe(400);
      const renewed = await patch("/owner/ads/401", { startDate: today, endDate: today, isActive: true });
      expect(renewed.status).toBe(200);
      expect(await renewed.json()).toMatchObject({ status: "pending", isActive: false });
      const inboxAlerts = await db.query(
        "SELECT subject, body, is_read FROM set_menu_owner_to_admin_messages WHERE restaurant_id=10 AND subject LIKE '%إعادة تشغيل إعلان%' ORDER BY id DESC LIMIT 1",
      );
      expect(inboxAlerts.rows[0]).toMatchObject({
        is_read: false,
        subject: expect.stringContaining("إعادة تشغيل إعلان"),
        body: expect.stringContaining(today),
      });
      const waiting = await (await fetch(`${base}/ads?restaurantId=10`)).json() as { id: number }[];
      expect(waiting.map(({ id }) => id)).not.toContain(401);
      expect((await patch("/owner/ads/401", { isActive: true })).status).toBe(409);
    } finally {
      await db.query("DELETE FROM set_menu_owner_to_admin_messages WHERE restaurant_id=10 AND subject LIKE '%إعادة تشغيل إعلان%'");
      await db.query("DELETE FROM set_menu_ads WHERE id BETWEEN 401 AND 405");
    }
  });

  it("notifies admin inbox when an owner requests renewal of an expired ad", async () => {
    const today = businessDate();
    const yesterday = addDays(today, -1);
    const db = state.connection!;
    await db.query(`INSERT INTO set_menu_ads
      (id,restaurant_id,city_id,image_url,title,start_date,end_date,status,is_active)
      VALUES (406,10,1,'https://example.test/ad.png','Saved Offer',$1,$1,'active',true)`, [yesterday]);
    try {
      const renewed = await patch("/owner/ads/406", { startDate: today, endDate: today });
      expect(renewed.status).toBe(200);
      expect(await renewed.json()).toMatchObject({ status: "pending", isActive: false });
      const inbox = await db.query(
        "SELECT subject, body, is_read FROM set_menu_owner_to_admin_messages WHERE restaurant_id=10 AND subject LIKE '%إعادة تشغيل إعلان%' ORDER BY id DESC LIMIT 1",
      );
      expect(inbox.rows[0]).toMatchObject({
        is_read: false,
        subject: expect.stringContaining("إعادة تشغيل إعلان"),
        body: expect.stringContaining("Saved Offer"),
      });
    } finally {
      await db.query("DELETE FROM set_menu_owner_to_admin_messages WHERE restaurant_id=10 AND subject LIKE '%إعادة تشغيل إعلان%'");
      await db.query("DELETE FROM set_menu_ads WHERE id=406");
    }
  });

  it("hides legacy registration receipts and their counts until approval without hiding other messages", async () => {
    await state.connection!.query(`INSERT INTO set_menu_branch_messages(restaurant_id,subject,body)
      VALUES (10,'🎉 تم استلام طلب تسجيل منشأتك','Legacy receipt'),
        (10,'🎉 تم استلام طلب تسجيلك بنجاح','Legacy receipt')`);
    try {
      await state.connection!.query(`UPDATE set_menu_restaurants SET approval_status='pending' WHERE id=10`);
      const pending = await fetch(`${base}/owner/messages`);
      const pendingMessages = await pending.json() as { subject: string }[];
      expect(pendingMessages.map((m: { subject: string }) => m.subject)).toEqual(expect.arrayContaining(["First", "Second"]));
      expect(pendingMessages.some((m: { subject: string }) => m.subject.includes("تم استلام طلب"))).toBe(false);
      expect(Number(pending.headers.get("X-Total-Count"))).toBe(pendingMessages.length);
      await state.connection!.query(`UPDATE set_menu_restaurants SET approval_status='approved' WHERE id=10`);
      const approved = await fetch(`${base}/owner/messages`);
      expect((await approved.json() as { subject: string }[]).filter((m) => m.subject.includes("تم استلام طلب"))).toHaveLength(2);
    } finally {
      await state.connection!.query(`DELETE FROM set_menu_branch_messages WHERE body='Legacy receipt'`);
      await state.connection!.query(`UPDATE set_menu_restaurants SET approval_status='pending' WHERE id=10`);
    }
  });
  it("marks a read idempotently without updated_at and prevents cross-owner access", async () => {
    for (let n = 0; n < 2; n++) {
      const r = await patch("/owner/messages/1/read", {});
      expect(r.status).toBe(200);
      expect(await r.json()).toMatchObject({ id: 1, isRead: true });
    }
    expect((await patch("/owner/messages/3/read", {})).status).toBe(404);
    const all = await patch("/owner/messages/read-all", {});
    expect(await all.json()).toEqual({ updated: 1 });
    const r = await state.connection!.query("SELECT is_read FROM set_menu_branch_messages WHERE id=3");
    expect(r.rows[0].is_read).toBe(false);
  });
  it("sends using shared columns and does not report failure when audit fails", async () => {
    state.audit.mockRejectedValueOnce(new Error("Audit offline"));
    const response = await fetch(`${base}/owner/messages`, { method: "POST",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ restaurantId: 10, subject: "Support", body: "Help" }) });
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ subject: "Support", restaurantId: 10, isRead: false });
  });
  it("requires the current terms and stages an immutable acceptance with account edits", async () => {
    expect((await patch("/owner/profile", { name: "No consent", agreementVersion: "1.0", agreementAccepted: false })).status).toBe(400);
    expect((await patch("/owner/profile", { name: "Stale consent", agreementVersion: "0.9", agreementAccepted: true })).status).toBe(409);
  });
  it("blocks direct approval when an older review has no recorded terms acceptance", async () => {
    const inserted = await state.connection!.query(`INSERT INTO set_menu_owner_profile_reviews(owner_id,changes,previous)
      VALUES (2,'{"name":"Legacy request"}'::jsonb,'{"name":"Other"}'::jsonb) RETURNING id`);
    const id = inserted.rows[0].id as number;
    try {
      expect((await patch(`/admin/owner-profile-requests/${id}`, { decision: "approved" }, true)).status).toBe(409);
    } finally {
      await state.connection!.query("DELETE FROM set_menu_owner_profile_reviews WHERE id=$1", [id]);
    }
  });
  it("stages account edits without modifying approved data and approves atomically", async () => {
    state.audit.mockRejectedValueOnce(new Error("Audit offline"));
    const response = await patch("/owner/profile", { ...acceptedProfileTerms, name: "Requested" });
    expect(response.status).toBe(200);
    const profile = await response.json() as { name: string; profileReview: { id: number; status: string; acceptedTermsVersion: string; acceptedTermsText: string; acceptedAt: string } };
    expect(profile.name).toBe("Original");
    expect(profile.profileReview).toMatchObject({ status: "pending", acceptedTermsVersion: "1.0", acceptedTermsText: "Current test registration agreement" });
    expect(profile.profileReview.acceptedAt).toBeTruthy();
    const id = profile.profileReview.id;
    expect((await fetch(`${base}/admin/owner-profile-requests`)).status).toBe(403);
    const requestList = await (await fetch(`${base}/admin/owner-profile-requests`, { headers: { "x-test-role": "super_admin" } })).json() as { id: number; acceptedTermsVersion: string }[];
    expect(requestList).toMatchObject([{ id, acceptedTermsVersion: "1.0" }]);
    const approved = await patch(`/admin/owner-profile-requests/${id}`, { decision: "approved" }, true);
    expect(approved.status).toBe(200);
    expect((await state.connection!.query("SELECT name FROM set_menu_owner_accounts WHERE id=1")).rows[0].name).toBe("Requested");
    expect((await patch(`/admin/owner-profile-requests/${id}`, { decision: "approved" }, true)).status).toBe(409);
  });
  it("keeps existing details on rejection and gives resubmissions distinct review ids", async () => {
    const first = await (await patch("/owner/profile", { ...acceptedProfileTerms, name: "Revision 1" })).json() as { profileReview: { id: number } };
    const second = await (await patch("/owner/profile", { ...acceptedProfileTerms, name: "Revision 2" })).json() as { profileReview: { id: number } };
    expect(second.profileReview.id).not.toBe(first.profileReview.id);
    expect((await state.connection!.query("SELECT status,accepted_terms_version FROM set_menu_owner_profile_reviews WHERE id=$1", [first.profileReview.id])).rows[0])
      .toMatchObject({ status: "superseded", accepted_terms_version: "1.0" });
    expect((await patch(`/admin/owner-profile-requests/${first.profileReview.id}`, { decision: "approved" }, true)).status).toBe(409);
    expect((await patch(`/admin/owner-profile-requests/${second.profileReview.id}`, { decision: "rejected" }, true)).status).toBe(200);
    expect((await state.connection!.query("SELECT name FROM set_menu_owner_accounts WHERE id=1")).rows[0].name).toBe("Requested");
  });
  it("rejects linking private documents without the owner's upload capability", async () => {
    const response = await patch("/owner/profile", {
      ...acceptedProfileTerms,
      commercialRegFileUrl: "/api/storage/objects/uploads/999999999999999999999.pdf",
    });
    expect(response.status).toBe(403);
  });
  it("pauses and resumes approved ads but never self-approves pending ads", async () => {
    const paused = await patch("/owner/ads/101", { isActive: false });
    expect(paused.status).toBe(200);
    expect(await paused.json()).toMatchObject({ status: "paused", isActive: false });
    const active = await patch("/owner/ads/101", { isActive: true });
    expect(active.status).toBe(200);
    expect(await active.json()).toMatchObject({ status: "active", isActive: true });
    expect((await patch("/owner/ads/102", { isActive: true })).status).toBe(409);
    expect((await patch("/owner/ads/103", { isActive: false })).status).toBe(403);
  });
  it("saves bilingual ad changes, clears descriptions, and requires fresh content approval", async () => {
    const edited = await patch("/owner/ads/101", { title: "Edited", titleEn: "English ad", description: null, descriptionEn: "English description" });
    expect(edited.status).toBe(200);
    expect(await edited.json()).toMatchObject({ status: "pending", isActive: false, titleEn: "English ad", description: "", descriptionEn: "English description" });
  });
  it("removes ads without losing paid invoices or exposing deleted ads", async () => {
    const deleted = await fetch(`${base}/owner/ads/101`, { method: "DELETE" });
    expect(deleted.status).toBe(200);
    const invoices = await state.connection!.query("SELECT status FROM set_menu_ad_invoices ORDER BY id");
    expect(invoices.rows.map((row) => row.status)).toEqual(["paid", "cancelled"]);
    const listed = await fetch(`${base}/owner/branches/10/ads`);
    expect(listed.status).toBe(200);
    expect((await listed.json() as { id: number }[]).map((ad) => ad.id)).not.toContain(101);
    expect((await patch("/owner/ads/101", { isActive: true })).status).toBe(404);
  });
  it("filters branch invoices before pagination and rejects another owner's branch", async () => {
    await state.connection!.query(`INSERT INTO set_menu_restaurants
      (id,owner_account_id,city_id,name,name_en,logo_url,summary,phone,google_maps_url,subscription_ends_at)
      VALUES (30,1,1,'Second','Second branch','','','','','2030-01-01')`);
    await state.connection!.query(`INSERT INTO set_menu_subscription_invoices(id,restaurant_id,amount,status,due_date)
      VALUES (301,10,10,'paid','2026-12-01'),(302,30,20,'pending','2026-12-01')`);
    const filtered = await fetch(`${base}/owner/invoices?branchId=30&limit=1`);
    expect(filtered.status).toBe(200);
    expect(filtered.headers.get("X-Total-Count")).toBe("1");
    expect(await filtered.json()).toMatchObject([{ restaurantId: 30, restaurantNameEn: "Second branch" }]);
    expect((await fetch(`${base}/owner/invoices?branchId=20`)).status).toBe(404);
    expect((await fetch(`${base}/owner/invoices?branchId=invalid`)).status).toBe(400);
  });
  it("lists advertising and subscription invoices separately across the owner's branches", async () => {
    const subscription = await fetch(`${base}/owner/invoices?type=subscription&limit=1&offset=1`);
    expect(subscription.status).toBe(200);
    expect(subscription.headers.get("X-Total-Count")).toBe("2");
    expect(await subscription.json()).toMatchObject([{ type: "subscription", restaurantId: 10 }]);

    const ads = await fetch(`${base}/owner/invoices?type=ad`);
    expect(ads.status).toBe(200);
    const adInvoices = await ads.json();
    expect(adInvoices).toHaveLength(2);
    expect(adInvoices).toMatchObject([{ type: "ad", restaurantId: 10 }, { type: "ad", restaurantId: 10 }]);
  });
  it("archives an approved branch, stops its ads, cancels pending invoices and retains paid history", async () => {
    await state.connection!.query("UPDATE set_menu_restaurants SET approval_status='approved',subscription_status='active' WHERE id=10");
    await state.connection!.query(`INSERT INTO set_menu_billing_sessions(branch_id,mode,starts_on,daily_rate_usd)
      VALUES (10,'monthly_auto','2026-11-01',0)`);
    const result = await fetch(`${base}/owner/branches/10`, { method: "DELETE" });
    expect(result.status).toBe(200);
    const branch = (await state.connection!.query("SELECT deleted_at,subscription_status FROM set_menu_restaurants WHERE id=10")).rows[0];
    expect(branch.deleted_at).not.toBeNull();
    expect(branch.subscription_status).toBe("inactive");
    expect((await state.connection!.query("SELECT status,is_active FROM set_menu_ads WHERE id=102")).rows[0]).toMatchObject({ status: "deleted", is_active: false });
    expect((await state.connection!.query("SELECT status FROM set_menu_subscription_invoices WHERE id=301")).rows[0].status).toBe("paid");
    expect((await state.connection!.query("SELECT stopped_on FROM set_menu_billing_sessions WHERE branch_id=10")).rows[0].stopped_on).not.toBeNull();
    const history = await fetch(`${base}/owner/invoices?branchId=10`);
    expect(history.status).toBe(200);
    expect((await history.json() as { id: number }[]).some((invoice) => invoice.id === 301)).toBe(true);
    expect((await fetch(`${base}/owner/branches/20`, { method: "DELETE" })).status).toBe(403);
  });
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  if (state.connection) {
    for (const table of tables.reverse()) await state.connection.query(`DROP TABLE IF EXISTS pg_temp.${table}`);
    state.connection.release();
  }
});
