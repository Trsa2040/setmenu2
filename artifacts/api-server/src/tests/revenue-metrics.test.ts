import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schemaTables from "@workspace/db";

const fixture = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@workspace/db", async () => {
  const actual = await vi.importActual<typeof import("@workspace/db")>("@workspace/db");
  return {
    ...actual,
    db: new Proxy({}, {
      get: (_target, prop) => {
        const value = (fixture.db as Record<PropertyKey, unknown>)[prop];
        return typeof value === "function" ? value.bind(fixture.db) : value;
      },
    }),
  };
});

import { pool } from "@workspace/db";
import { computeAdminRevenueMetrics } from "../lib/revenue-metrics";

type PgClient = NonNullable<Parameters<Parameters<typeof pool.connect>[0]>[1]>;
const schema = `revenue_metrics_test_${process.pid}`;
const today = "2026-12-23";
let client: PgClient;

beforeAll(async () => {
  client = await pool.connect();
  await client.query(`CREATE SCHEMA ${schema}; SET search_path TO ${schema}, public`);
  fixture.db = drizzle(client, { schema: schemaTables });
  await client.query(`
    CREATE TABLE set_menu_restaurants (
      id integer PRIMARY KEY, name text, approval_status text, subscription_status text,
      start_date date, subscription_ends_at date, deleted_at timestamptz
    );
    CREATE TABLE set_menu_billing_sessions (
      id serial PRIMARY KEY, branch_id integer NOT NULL, mode text NOT NULL,
      starts_on date NOT NULL, planned_ends_on date, stopped_on date,
      pricing_kind text, daily_rate_usd integer NOT NULL DEFAULT 0,
      daily_rate numeric(14,2), currency text NOT NULL DEFAULT 'SAR',
      tax_inclusive boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE set_menu_subscription_invoices (
      id serial PRIMARY KEY, restaurant_id integer NOT NULL, amount numeric(14,2) NOT NULL,
      discount jsonb, currency text NOT NULL DEFAULT 'SAR', tax_inclusive boolean NOT NULL DEFAULT true,
      status text NOT NULL DEFAULT 'pending', due_date date, paid_at timestamptz,
      notes text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE set_menu_monthly_billing_invoices (
      invoice_id integer PRIMARY KEY, branch_id integer NOT NULL,
      period_start date NOT NULL, period_end date NOT NULL, issue_date date NOT NULL,
      usage_days integer NOT NULL, daily_rate_usd integer NOT NULL DEFAULT 0,
      daily_rate numeric(14,2), currency text NOT NULL DEFAULT 'SAR'
    );
    CREATE TABLE set_menu_ads (
      id serial PRIMARY KEY, restaurant_id integer NOT NULL, city_id integer NOT NULL DEFAULT 1,
      kind text NOT NULL DEFAULT 'restaurant', placement text NOT NULL DEFAULT 'map',
      image_url text NOT NULL DEFAULT '', title text NOT NULL DEFAULT '',
      description text NOT NULL DEFAULT '', start_date date NOT NULL, end_date date NOT NULL,
      price integer NOT NULL DEFAULT 0, currency text NOT NULL DEFAULT 'SAR',
      status text NOT NULL DEFAULT 'active', is_active boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE set_menu_ad_invoices (
      id serial PRIMARY KEY, ad_id integer NOT NULL, restaurant_id integer NOT NULL,
      amount integer NOT NULL, discount jsonb, placement text NOT NULL DEFAULT 'map',
      is_complimentary boolean NOT NULL DEFAULT false, currency text NOT NULL DEFAULT 'SAR',
      status text NOT NULL DEFAULT 'pending', due_date date, paid_at timestamptz,
      notes text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now()
    );
  `);
});

beforeEach(async () => {
  await client.query(
    "TRUNCATE set_menu_monthly_billing_invoices, set_menu_subscription_invoices, set_menu_billing_sessions, set_menu_ad_invoices, set_menu_ads, set_menu_restaurants RESTART IDENTITY",
  );
});

afterAll(async () => {
  fixture.db = null;
  if (client) {
    try { await client.query(`DROP SCHEMA ${schema} CASCADE`); } finally { client.release(true); }
  }
});

describe("computeAdminRevenueMetrics", () => {
  it("adapts daily subscription, daily ad, and total revenue to active subscriptions, active ads, and paid invoices", async () => {
    await client.query(`
      INSERT INTO set_menu_restaurants (id, name, approval_status, subscription_status, start_date, subscription_ends_at)
      VALUES
        (1, 'Paid Venue', 'approved', 'active', '2026-12-03', '2027-01-31'),
        (2, 'Free Venue', 'approved', 'active', '2026-12-03', '2027-01-31')
    `);

    // Branch 1: standard 37.50 SAR/day from Dec 3..today (21 days = 787.50 SAR)
    // Branch 2: free 0.00 SAR/day from Dec 3..today
    await client.query(`
      INSERT INTO set_menu_billing_sessions (branch_id, mode, starts_on, pricing_kind, daily_rate_usd, daily_rate, currency)
      VALUES
        (1, 'monthly_auto', '2026-12-03', 'standard', 0, 37.50, 'SAR'),
        (2, 'monthly_auto', '2026-12-03', 'free', 0, 0.00, 'SAR')
    `);

    // Active 2-day ad (Dec 22..23) with discounted invoice total 142.50 SAR -> 71.25 SAR/day
    await client.query(`
      INSERT INTO set_menu_ads (id, restaurant_id, start_date, end_date, price, currency, status, is_active)
      VALUES
        (10, 2, '2026-12-22', '2026-12-23', 150, 'SAR', 'active', true),
        (11, 1, '2026-12-22', '2026-12-23', 200, 'SAR', 'active', true),
        (12, 1, '2026-12-10', '2026-12-11', 300, 'SAR', 'ended', false)
    `);
    await client.query(`
      INSERT INTO set_menu_ad_invoices (ad_id, restaurant_id, amount, discount, is_complimentary, currency, status, paid_at)
      VALUES
        (10, 2, 150, '{"total": 142.5, "method": "percentage", "value": 5, "deducted": 7.5, "subtotal": 150}'::jsonb, false, 'SAR', 'pending', NULL),
        (11, 1, 200, NULL, true, 'SAR', 'paid', '2026-12-22 10:00:00+00'),
        (12, 1, 300, NULL, false, 'SAR', 'paid', '2026-12-10 10:00:00+00')
    `);

    const metrics = await computeAdminRevenueMetrics(today);

    // Daily subscription = 37.50 SAR (Paid Venue only; Free Venue is 0)
    expect(metrics.dailySubscriptionRevenueByCurrency).toEqual([{ currency: "SAR", amount: 37.5 }]);
    // Daily ad = 71.25 SAR (Ad #10 only; Ad #11 is complimentary, Ad #12 is ended)
    expect(metrics.dailyAdRevenueByCurrency).toEqual([{ currency: "SAR", amount: 71.25 }]);
    // Total revenue = paid ad invoices (200 + 300 = 500) + uninvoiced accrued subscription (21 * 37.5 = 787.5) = 1287.5
    expect(metrics.revenueByCurrency).toEqual([{ currency: "SAR", amount: 1287.5 }]);
  });

  it("never double-counts current-month subscription usage once its monthly invoice is issued", async () => {
    await client.query(`
      INSERT INTO set_menu_restaurants (id, name, approval_status, subscription_status, start_date, subscription_ends_at)
      VALUES (1, 'Paid Venue', 'approved', 'active', '2026-12-01', '2027-01-31')
    `);
    await client.query(`
      INSERT INTO set_menu_billing_sessions (branch_id, mode, starts_on, pricing_kind, daily_rate_usd, daily_rate, currency)
      VALUES (1, 'monthly_auto', '2026-12-01', 'standard', 0, 37.50, 'SAR')
    `);
    await client.query(`
      INSERT INTO set_menu_subscription_invoices (id, restaurant_id, amount, currency, status, paid_at)
      VALUES (99, 1, 862.50, 'SAR', 'paid', '2026-12-23 09:00:00+00')
    `);
    await client.query(`
      INSERT INTO set_menu_monthly_billing_invoices (invoice_id, branch_id, period_start, period_end, issue_date, usage_days, daily_rate_usd, daily_rate, currency)
      VALUES (99, 1, '2026-12-01', '2026-12-23', '2026-12-23', 23, 0, 37.50, 'SAR')
    `);

    const metrics = await computeAdminRevenueMetrics(today);
    expect(metrics.uninvoicedSubscriptionRevenueByCurrency).toEqual([]);
    expect(metrics.revenueByCurrency).toEqual([{ currency: "SAR", amount: 862.5 }]);
    expect(metrics.dailySubscriptionRevenueByCurrency).toEqual([{ currency: "SAR", amount: 37.5 }]);
  });
});
