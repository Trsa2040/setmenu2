import { afterAll, describe, expect, it } from "vitest";
import bcrypt from "bcrypt";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { adminAccountsTable, citiesTable, countriesTable, db, pool } from "@workspace/db";
import { eq } from "drizzle-orm";

const BASE = process.env.API_BASE_URL ?? "http://localhost:8080";
const clientSource = readFileSync(new URL("../../../../lib/api-client-react/src/generated/api.ts", import.meta.url), "utf8");
const createCityPath = clientSource.match(/getCreateCityUrl = \(\) => \{\s*return `([^`]+)`;/)?.[1];
const suffix = randomUUID().slice(0, 8);
const nameAr = `مدينة اختبار الإضافة ${suffix}`;
const nameEn = `City creation QA ${suffix}`;
let adminId: number | undefined;

describe("city creation route", () => {
  it("keeps city creation separate from visitor currency options", () => {
    expect(createCityPath).toBe("/api/cities");
    expect(clientSource.match(/getGetVisitorCurrencyOptionsUrl = \(\) => \{\s*return `([^`]+)`;/)?.[1])
      .toBe("/api/visitor/currency-options");
  });

  it("creates and updates a city using the generated request URL with its selected country", async () => {
    const [country] = await db.select().from(countriesTable).where(eq(countriesTable.isoCode, "AE")).limit(1);
    expect(country).toBeTruthy();
    const email = `city-creation-${suffix}@test.invalid`;
    const password = "CityTest!234";
    const [admin] = await db.insert(adminAccountsTable).values({
      name: `City creation QA ${suffix}`,
      email,
      passwordHash: await bcrypt.hash(password, 12),
      role: "super_admin",
      isActive: true,
    }).returning({ id: adminAccountsTable.id });
    adminId = admin.id;
    const login = await fetch(`${BASE}/api/admin/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    expect(login.status).toBe(200);
    const cookie = (login.headers.get("set-cookie") ?? "").match(/connect\.sid=[^;]+/)?.[0];
    expect(cookie).toBeTruthy();
    const options = { headers: { Cookie: cookie!, "Content-Type": "application/json" } };
    const createCity = async (data: { countryId: number; nameAr: string; nameEn: string }, auth = options) => {
      const response = await fetch(`${BASE}${createCityPath}`, { ...auth, method: "POST", body: JSON.stringify(data) });
      if (!response.ok) throw { status: response.status };
      return await response.json() as { id: number; countryId: number; nameAr: string; nameEn: string };
    };

    const city = await createCity({ countryId: country.id, nameAr, nameEn }, options);
    expect(city).toMatchObject({
      nameAr,
      nameEn,
      countryId: country.id,
      countryNameAr: country.nameAr,
      isActive: true,
    });
    const [saved] = await db.select().from(citiesTable).where(eq(citiesTable.id, city.id));
    expect(saved).toMatchObject({ countryId: country.id, nameAr, nameEn });

    const list = await fetch(`${BASE}/api/cities`);
    expect(list.status).toBe(200);
    expect(await list.json()).toEqual(expect.arrayContaining([expect.objectContaining({
      id: city.id, nameAr, countryId: country.id,
    })]));

    const updateResponse = await fetch(`${BASE}/api/cities/${city.id}`, {
      ...options, method: "PATCH", body: JSON.stringify({ nameEn: `${nameEn} updated` }),
    });
    expect(updateResponse.status).toBe(200);
    const updated = await updateResponse.json();
    expect(updated).toMatchObject({ countryId: country.id, countryNameAr: country.nameAr, nameEn: `${nameEn} updated` });
    await expect(createCity({ countryId: country.id, nameAr, nameEn }, options))
      .rejects.toMatchObject({ status: 409 });
    await expect(createCity({ countryId: 2147483647, nameAr: `${nameAr} آخر`, nameEn: `${nameEn} other` }, options))
      .rejects.toMatchObject({ status: 400 });
    await expect(createCity({ countryId: country.id, nameAr, nameEn }, { headers: { Cookie: "", "Content-Type": "application/json" } }))
      .rejects.toMatchObject({ status: 401 });
  });
});

afterAll(async () => {
  await db.delete(citiesTable).where(eq(citiesTable.nameAr, nameAr));
  if (adminId) {
    await pool.query("DELETE FROM session WHERE sess->>'adminAccountId' = $1", [String(adminId)]);
    await db.delete(adminAccountsTable).where(eq(adminAccountsTable.id, adminId));
  }
});
