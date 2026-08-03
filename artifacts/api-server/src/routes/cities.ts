import { Router, type IRouter } from "express";
import { asc } from "drizzle-orm";
import { citiesTable, db } from "@workspace/db";
import { CreateCityBody, ListCitiesResponse } from "@workspace/api-zod";
import { ensureSetMenuSeeded } from "../lib/setMenuSeed";
import { requireAdmin } from "../middlewares/requireAdmin";

const router: IRouter = Router();

router.get("/cities", async (_req, res): Promise<void> => {
  await ensureSetMenuSeeded();
  const cities = await db.select().from(citiesTable).orderBy(asc(citiesTable.id));
  res.json(ListCitiesResponse.parse(cities));
});

router.post("/cities", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const parsed = CreateCityBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [city] = await db.insert(citiesTable).values({ ...parsed.data, isActive: true }).returning();
  res.status(201).json(city);
});

export default router;
