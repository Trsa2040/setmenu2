import { Router, type IRouter } from "express";
import { asc, count, eq, or, ilike } from "drizzle-orm";
import { citiesTable, countriesTable, db, restaurantsTable } from "@workspace/db";
import { CreateCityBody, ListCitiesResponse } from "@workspace/api-zod";
import { ensureSetMenuSeeded } from "../lib/setMenuSeed";
import { requireAdmin } from "../middlewares/requireAdmin";
import { logAudit } from "../lib/adminAuditLog";
import { ensureCountriesSeeded } from "./currency";

const router: IRouter = Router();

router.get("/cities", async (_req, res): Promise<void> => {
  await ensureCountriesSeeded();
  await ensureSetMenuSeeded();
  const cities = await db
    .select({
      id: citiesTable.id,
      countryId: citiesTable.countryId,
      countryNameAr: countriesTable.nameAr,
      countryNameEn: countriesTable.nameEn,
      countryFlagEmoji: countriesTable.flagEmoji,
      nameAr: citiesTable.nameAr,
      nameEn: citiesTable.nameEn,
      isActive: citiesTable.isActive,
      restaurantCount: count(restaurantsTable.id),
    })
    .from(citiesTable)
    .innerJoin(countriesTable, eq(countriesTable.id, citiesTable.countryId))
    .leftJoin(restaurantsTable, eq(restaurantsTable.cityId, citiesTable.id))
    .groupBy(citiesTable.id, countriesTable.id)
    .orderBy(asc(citiesTable.id));
  res.json(ListCitiesResponse.parse(cities.map((c) => ({ ...c, restaurantCount: Number(c.restaurantCount) }))));
});

router.post("/cities", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const parsed = CreateCityBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const nameAr = parsed.data.nameAr.trim();
  const nameEn = parsed.data.nameEn.trim();
  const countryId = parsed.data.countryId;
  if (!nameAr) { res.status(400).json({ error: "اسم المدينة بالعربية مطلوب" }); return; }
  if (nameAr.length > 100) { res.status(400).json({ error: "اسم المدينة بالعربية لا يتجاوز 100 حرف" }); return; }
  if (!nameEn) { res.status(400).json({ error: "اسم المدينة بالإنجليزية مطلوب" }); return; }
  if (nameEn.length > 100) { res.status(400).json({ error: "اسم المدينة بالإنجليزية لا يتجاوز 100 حرف" }); return; }
  const [country] = await db.select({ id: countriesTable.id }).from(countriesTable).where(eq(countriesTable.id, countryId)).limit(1);
  if (!country) { res.status(400).json({ error: "الدولة غير موجودة" }); return; }

  // Duplicate-name check (case-insensitive on both columns)
  const [duplicate] = await db
    .select({ id: citiesTable.id })
    .from(citiesTable)
    .where(or(ilike(citiesTable.nameAr, nameAr), ilike(citiesTable.nameEn, nameEn)))
    .limit(1);
  if (duplicate) { res.status(409).json({ error: "توجد مدينة بهذا الاسم بالفعل" }); return; }

  const [city] = await db.insert(citiesTable).values({ countryId, nameAr, nameEn, isActive: true }).returning();
  await logAudit(req, "create_city", { targetType: "city", targetId: city.id, targetName: nameAr });
  const [createdCountry] = await db.select().from(countriesTable).where(eq(countriesTable.id, city.countryId)).limit(1);
  res.status(201).json({
    ...city,
    countryNameAr: createdCountry.nameAr,
    countryNameEn: createdCountry.nameEn,
    countryFlagEmoji: createdCountry.flagEmoji,
    restaurantCount: 0,
  });
});

/* ── Update city ── */
router.patch("/cities/:cityId", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const cityId = Number(req.params.cityId);
  if (isNaN(cityId)) { res.status(400).json({ error: "معرّف المدينة غير صالح" }); return; }

  const [existing] = await db.select().from(citiesTable).where(eq(citiesTable.id, cityId)).limit(1);
  if (!existing) { res.status(404).json({ error: "المدينة غير موجودة" }); return; }

  const updates: Partial<typeof citiesTable.$inferInsert> = {};
  const body = req.body as { countryId?: number; nameAr?: string; nameEn?: string; isActive?: boolean };
  if (body.countryId !== undefined) {
    const [country] = await db.select({ id: countriesTable.id }).from(countriesTable).where(eq(countriesTable.id, body.countryId)).limit(1);
    if (!country) { res.status(400).json({ error: "الدولة غير موجودة" }); return; }
    updates.countryId = body.countryId;
  }

  if (body.nameAr !== undefined) {
    const trimAr = body.nameAr.trim();
    if (!trimAr) { res.status(400).json({ error: "اسم المدينة بالعربية مطلوب" }); return; }
    if (trimAr.length > 100) { res.status(400).json({ error: "اسم المدينة بالعربية لا يتجاوز 100 حرف" }); return; }
    updates.nameAr = trimAr;
  }
  if (body.nameEn !== undefined) {
    const trimEn = body.nameEn.trim();
    if (!trimEn) { res.status(400).json({ error: "اسم المدينة بالإنجليزية مطلوب" }); return; }
    if (trimEn.length > 100) { res.status(400).json({ error: "اسم المدينة بالإنجليزية لا يتجاوز 100 حرف" }); return; }
    updates.nameEn = trimEn;
  }
  if (body.isActive !== undefined) {
    updates.isActive = Boolean(body.isActive);
  }
  if (Object.keys(updates).length === 0) { res.status(400).json({ error: "لا توجد بيانات للتحديث" }); return; }

  const [city] = await db.update(citiesTable).set(updates).where(eq(citiesTable.id, cityId)).returning();
  await logAudit(req, "update_city", { targetType: "city", targetId: cityId, targetName: city.nameAr, details: `الحقول: ${Object.keys(updates).join(", ")}` });
  const [country] = await db.select().from(countriesTable).where(eq(countriesTable.id, city.countryId)).limit(1);
  res.json({ ...city, countryNameAr: country.nameAr, countryNameEn: country.nameEn, countryFlagEmoji: country.flagEmoji, restaurantCount: 0 });
});

/* ── Delete city ── */
router.delete("/cities/:cityId", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const cityId = Number(req.params.cityId);
  if (isNaN(cityId)) { res.status(400).json({ error: "معرّف المدينة غير صالح" }); return; }

  const [existing] = await db.select().from(citiesTable).where(eq(citiesTable.id, cityId)).limit(1);
  if (!existing) { res.status(404).json({ error: "المدينة غير موجودة" }); return; }

  await db.delete(citiesTable).where(eq(citiesTable.id, cityId));
  await logAudit(req, "delete_city", { targetType: "city", targetId: cityId, targetName: existing.nameAr });
  res.json({ ok: true });
});

export default router;
