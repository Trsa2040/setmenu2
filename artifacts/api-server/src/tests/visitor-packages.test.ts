import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { adsTable, citiesTable, db, mealPackagesTable, ownerAccountsTable, pool, restaurantsTable } from "@workspace/db";
import { addDays, businessDate } from "../lib/billing-calendar";
import { isPopulatedPublicPackage } from "../lib/publicPackages";
import { GetRestaurantResponse, ListAdsResponse, ListRestaurantsResponse } from "@workspace/api-zod";

const state = vi.hoisted(() => ({ database: null as NodePgDatabase<Record<string, unknown>> | null }));
vi.mock("@workspace/db", async (original) => ({
  ...await original<typeof import("@workspace/db")>(),
  db: new Proxy({}, {
    get: (_target, key) => {
      if (!state.database) throw new Error("Isolated database not ready");
      const value = Reflect.get(state.database, key);
      return typeof value === "function" ? value.bind(state.database) : value;
    },
  }),
}));
vi.mock("../lib/setMenuSeed", () => ({ ensureSetMenuSeeded: async () => {} }));
vi.mock("../lib/ipRateLimiter", () => ({ allowRequest: () => true, ipKey: () => "fixture" }));
import restaurantRouter from "../routes/restaurants";
import adsRouter from "../routes/ads";

const goodPackage = { isActive: true, title: "فطور", titleEn: "Breakfast", imageUrl: "/meal.webp", price: 40 };
describe("Public package completeness", () => {
  it("accepts populated active packages and authored English fallback", () => {
    expect(isPopulatedPublicPackage(goodPackage)).toBe(true);
    expect(isPopulatedPublicPackage({ ...goodPackage, title: " " })).toBe(true);
  });
  it.each([
    { isActive: false }, { title: " ", titleEn: null }, { imageUrl: " " },
    { price: 0 }, { price: -1 }, { price: Number.NaN }, { price: Infinity },
  ])("rejects incomplete/inactive package %o", (changes) => {
    expect(isPopulatedPublicPackage({ ...goodPackage, ...changes })).toBe(false);
  });
});

async function connectTestDatabase() { return pool.connect(); }
let connection: Awaited<ReturnType<typeof connectTestDatabase>> | undefined;
let server: Server | undefined;
let base: string;
beforeAll(async () => {
  connection = await pool.connect();
  await connection.query("BEGIN");
  // Session-local shadow tables: tests cannot modify or publish real customer records.
  for (const name of [
    "set_menu_cities", "set_menu_owner_accounts", "set_menu_restaurants", "set_menu_meal_packages",
    "set_menu_restaurant_images", "set_menu_menu_items", "set_menu_restaurant_analytics", "set_menu_ads",
  ]) {
    await connection.query(`CREATE TEMP TABLE ${name} (LIKE public.${name} INCLUDING DEFAULTS) ON COMMIT DROP`);
  }
  state.database = drizzle(connection);
  await db.insert(citiesTable).values({ id: 1, nameAr: "مدينة الاختبار", nameEn: "Test city", isActive: true });
  await db.insert(ownerAccountsTable).values({ id: 1, name: "Isolated fixture", email: "fixture@example.test", passwordHash: "not-a-login" });
  await db.insert(restaurantsTable).values({
    id: 1, cityId: 1, ownerAccountId: 1, name: "Isolated package venue", nameEn: "Isolated package venue",
    logoUrl: "/venue.webp", summary: "Fixture", phone: "", googleMapsUrl: "",
    approvalStatus: "approved", subscriptionStatus: "active", subscriptionEndsAt: "2099-01-01",
  });
  const packages = [
    { ...goodPackage, id: 1 }, { ...goodPackage, id: 2, title: "فطور ثانٍ", price: 50 },
    { ...goodPackage, id: 3, isActive: false }, { ...goodPackage, id: 4, imageUrl: "" },
    { ...goodPackage, id: 5, title: "", titleEn: "", price: 0 },
  ];
  await db.insert(mealPackagesTable).values(packages.map((pkg) => ({
    ...pkg, restaurantId: 1, mealType: "breakfast", currencyCode: "SAR",
    shortDescription: "وصف كامل", shortDescriptionEn: "Full description",
    ingredients: "بيض. خبز. جبن. شاي", ingredientsEn: "Eggs. Bread. Cheese. Tea",
  })));
  const today = businessDate();
  await db.insert(adsTable).values([
    { id: 1, status: "active", startDate: today, endDate: today },
    { id: 2, status: "active", startDate: addDays(today, -3), endDate: addDays(today, -1) },
    { id: 3, status: "paused", startDate: today, endDate: today },
    { id: 4, status: "active", startDate: addDays(today, 1), endDate: addDays(today, 2) },
  ].map((ad) => ({
    ...ad, restaurantId: 1, cityId: 1, kind: "restaurant", title: "عرض", titleEn: "Offer",
    description: "وصف الإعلان", descriptionEn: "Ad description", imageUrl: "/ad.webp",
    price: 90, currency: "SAR", isActive: true,
  })));
  const app = express();
  app.use((req, _res, next) => {
    req.session = (req.headers["x-fixture-owner"] ? { ownerAccountId: 1 } : {}) as typeof req.session;
    next();
  });
  app.use("/api", restaurantRouter, adsRouter);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server!.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No test listener");
  base = `http://127.0.0.1:${address.port}/api`;
});

describe("Public package and advertisement representations", () => {
  it("returns every populated package in a category, excluding inactive and empty slots", async () => {
    const response = await fetch(`${base}/restaurants`);
    expect(response.status).toBe(200);
    const [venue] = ListRestaurantsResponse.parse(await response.json());
    expect(venue.packages.map((p: { id: number }) => p.id)).toEqual([1, 2]);
    expect(venue.packages[0]).toMatchObject({ shortDescriptionEn: "Full description", ingredientsEn: "Eggs. Bread. Cheese. Tea", currencyCode: "SAR" });
  });
  it("preserves incomplete/inactive records for owner editing, while public detail excludes them", async () => {
    const publicDetail = GetRestaurantResponse.parse(await (await fetch(`${base}/restaurants/1`)).json());
    const ownerDetail = GetRestaurantResponse.parse(await (await fetch(`${base}/restaurants/1`, { headers: { "x-fixture-owner": "1" } })).json());
    expect(publicDetail.packages).toHaveLength(2);
    expect(ownerDetail.packages).toHaveLength(5);
  });
  it("does not match a requested category that has no populated active packages", async () => {
    const result = await (await fetch(`${base}/restaurants?mealType=lunch`)).json();
    expect(result).toEqual([]);
    const breakfast = await (await fetch(`${base}/restaurants?mealType=breakfast`)).json();
    expect(breakfast).toHaveLength(1);
  });
  it("returns only approved current ads without exposing advertising costs as offer prices", async () => {
    const ads = ListAdsResponse.parse(await (await fetch(`${base}/ads`)).json());
    expect(ads.map((ad: { id: number }) => ad.id)).toEqual([1]);
    expect(ads[0]).toMatchObject({ currency: "SAR", descriptionEn: "Ad description" });
    expect(ads[0]).not.toHaveProperty("price");
    expect(ads[0]).not.toHaveProperty("amount");
    const detail = GetRestaurantResponse.parse(await (await fetch(`${base}/restaurants/1`)).json());
    expect(detail.ads?.map((ad: { id: number }) => ad.id)).toEqual([1]);
    expect(detail.ads?.[0]).not.toHaveProperty("price");
  });
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve) => server!.close(() => resolve()));
  if (connection) {
    await connection.query("ROLLBACK");
    connection.release();
  }
});
