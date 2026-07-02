import { Router, type IRouter } from "express";
import { asc, count, eq, isNull, isNotNull, sql } from "drizzle-orm";
import {
  adsTable,
  citiesTable,
  db,
  restaurantAnalyticsTable,
  restaurantsTable,
} from "@workspace/db";
import {
  DeleteRestaurantParams,
  GetAdminOverviewResponse,
  GetArchivedRestaurantsResponse,
  UpdateRestaurantApprovalBody,
  UpdateRestaurantApprovalParams,
  UpdateRestaurantApprovalResponse,
  UpdateRestaurantSubscriptionBody,
  UpdateRestaurantSubscriptionParams,
  UpdateRestaurantSubscriptionResponse,
} from "@workspace/api-zod";
import { ensureSetMenuSeeded } from "../lib/setMenuSeed";
import { getRestaurantForAdmin } from "../lib/setMenuUtils";

const router: IRouter = Router();

router.get("/admin/overview", async (_req, res): Promise<void> => {
  await ensureSetMenuSeeded();
  const rows = await db
    .select({
      id: restaurantsTable.id,
      name: restaurantsTable.name,
      kind: restaurantsTable.kind,
      cuisineType: restaurantsTable.cuisineType,
      email: restaurantsTable.email,
      commercialRegImageUrl: restaurantsTable.commercialRegImageUrl,
      cityNameAr: citiesTable.nameAr,
      approvalStatus: restaurantsTable.approvalStatus,
      subscriptionStatus: restaurantsTable.subscriptionStatus,
      subscriptionEndsAt: restaurantsTable.subscriptionEndsAt,
      callClicks: restaurantAnalyticsTable.callClicks,
      locationClicks: restaurantAnalyticsTable.locationClicks,
      shareClicks: restaurantAnalyticsTable.shareClicks,
    })
    .from(restaurantsTable)
    .innerJoin(citiesTable, eq(citiesTable.id, restaurantsTable.cityId))
    .innerJoin(restaurantAnalyticsTable, eq(restaurantAnalyticsTable.restaurantId, restaurantsTable.id))
    .where(isNull(restaurantsTable.deletedAt))
    .orderBy(asc(restaurantsTable.id));

  const today = new Date().toISOString().split("T")[0];
  const [activeAdsRow] = await db
    .select({ cnt: count() })
    .from(adsTable)
    .where(sql`${adsTable.status} = 'active' AND ${adsTable.startDate} <= ${today} AND ${adsTable.endDate} >= ${today}`);

  const restaurants = rows.map((row) => ({
    id: row.id,
    name: row.name,
    kind: row.kind,
    cuisineType: row.cuisineType ?? null,
    email: row.email ?? null,
    commercialRegImageUrl: row.commercialRegImageUrl ?? null,
    cityNameAr: row.cityNameAr,
    approvalStatus: row.approvalStatus,
    subscriptionStatus: row.subscriptionStatus,
    subscriptionEndsAt: row.subscriptionEndsAt,
    analytics: {
      callClicks: row.callClicks,
      locationClicks: row.locationClicks,
      shareClicks: row.shareClicks,
    },
  }));

  const overview = {
    totalRestaurants: restaurants.length,
    activeSubscriptions: restaurants.filter((item) => item.subscriptionStatus === "active").length,
    pendingApprovals: restaurants.filter((item) => item.approvalStatus === "pending").length,
    totalCallClicks: restaurants.reduce((total, item) => total + item.analytics.callClicks, 0),
    totalLocationClicks: restaurants.reduce((total, item) => total + item.analytics.locationClicks, 0),
    totalActiveAds: activeAdsRow?.cnt ?? 0,
    restaurants,
  };

  res.json(GetAdminOverviewResponse.parse(overview));
});

router.delete("/admin/restaurants/:restaurantId", async (req, res): Promise<void> => {
  const params = DeleteRestaurantParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  await db.update(restaurantsTable)
    .set({ deletedAt: new Date() })
    .where(eq(restaurantsTable.id, params.data.restaurantId));
  res.status(204).end();
});

router.get("/admin/restaurants/archived", async (_req, res): Promise<void> => {
  const rows = await db
    .select({
      id: restaurantsTable.id,
      name: restaurantsTable.name,
      kind: restaurantsTable.kind,
      email: restaurantsTable.email,
      cityNameAr: citiesTable.nameAr,
      deletedAt: restaurantsTable.deletedAt,
    })
    .from(restaurantsTable)
    .innerJoin(citiesTable, eq(citiesTable.id, restaurantsTable.cityId))
    .where(isNotNull(restaurantsTable.deletedAt))
    .orderBy(asc(restaurantsTable.deletedAt));

  res.json(GetArchivedRestaurantsResponse.parse(rows));
});

router.patch("/admin/restaurants/:restaurantId/approval", async (req, res): Promise<void> => {
  const params = UpdateRestaurantApprovalParams.safeParse(req.params);
  const body = UpdateRestaurantApprovalBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message ?? "Invalid body" : params.error.message });
    return;
  }

  await db.update(restaurantsTable).set({
    approvalStatus: body.data.approvalStatus,
    rejectionReason: body.data.approvalStatus === "rejected" ? (body.data.rejectionReason ?? null) : null,
  }).where(eq(restaurantsTable.id, params.data.restaurantId));
  const detail = await getRestaurantForAdmin(params.data.restaurantId);
  res.json(UpdateRestaurantApprovalResponse.parse(detail));
});

router.patch("/admin/restaurants/:restaurantId/subscription", async (req, res): Promise<void> => {
  const params = UpdateRestaurantSubscriptionParams.safeParse(req.params);
  const body = UpdateRestaurantSubscriptionBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message ?? "Invalid body" : params.error.message });
    return;
  }

  await db
    .update(restaurantsTable)
    .set({ subscriptionStatus: body.data.subscriptionStatus, subscriptionEndsAt: body.data.subscriptionEndsAt.toISOString() })
    .where(eq(restaurantsTable.id, params.data.restaurantId));
  const detail = await getRestaurantForAdmin(params.data.restaurantId);
  res.json(UpdateRestaurantSubscriptionResponse.parse(detail));
});

export default router;
