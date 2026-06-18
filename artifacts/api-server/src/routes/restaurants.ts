import { Router, type IRouter } from "express";
import { and, asc, eq, ilike, inArray, sql } from "drizzle-orm";
import {
  db,
  mealPackagesTable,
  menuItemsTable,
  restaurantAnalyticsTable,
  restaurantImagesTable,
  restaurantsTable,
} from "@workspace/db";
import {
  CreateRestaurantBody,
  GetRestaurantParams,
  GetRestaurantResponse,
  ListRestaurantsQueryParams,
  ListRestaurantsResponse,
  RecordRestaurantEventBody,
  RecordRestaurantEventParams,
  ReplaceMenuGalleryBody,
  ReplaceMenuGalleryParams,
  ReplaceMenuGalleryResponse,
  ReplaceRestaurantGalleryBody,
  ReplaceRestaurantGalleryParams,
  ReplaceRestaurantGalleryResponse,
  UpdateMealPackageBody,
  UpdateMealPackageParams,
  UpdateMealPackageResponse,
  UpdateRestaurantProfileBody,
  UpdateRestaurantProfileParams,
  UpdateRestaurantProfileResponse,
} from "@workspace/api-zod";
import { ensureSetMenuSeeded } from "../lib/setMenuSeed";

const router: IRouter = Router();

type RestaurantRow = typeof restaurantsTable.$inferSelect;

async function buildRestaurantDetails(restaurants: RestaurantRow[]) {
  const ids = restaurants.map((restaurant) => restaurant.id);
  if (ids.length === 0) {
    return [];
  }

  const [packages, images, menuItems, analyticsRows] = await Promise.all([
    db.select().from(mealPackagesTable).where(inArray(mealPackagesTable.restaurantId, ids)).orderBy(asc(mealPackagesTable.id)),
    db.select().from(restaurantImagesTable).where(inArray(restaurantImagesTable.restaurantId, ids)).orderBy(asc(restaurantImagesTable.sortOrder)),
    db.select().from(menuItemsTable).where(inArray(menuItemsTable.restaurantId, ids)).orderBy(asc(menuItemsTable.sortOrder)),
    db.select().from(restaurantAnalyticsTable).where(inArray(restaurantAnalyticsTable.restaurantId, ids)),
  ]);

  return restaurants.map((restaurant) => ({
    id: restaurant.id,
    cityId: restaurant.cityId,
    kind: restaurant.kind,
    cuisineType: restaurant.cuisineType,
    name: restaurant.name,
    logoUrl: restaurant.logoUrl,
    summary: restaurant.summary,
    phone: restaurant.phone,
    googleMapsUrl: restaurant.googleMapsUrl,
    latitude: restaurant.latitude,
    longitude: restaurant.longitude,
    rating: restaurant.rating,
    ratingCount: restaurant.ratingCount,
    approvalStatus: restaurant.approvalStatus,
    subscriptionStatus: restaurant.subscriptionStatus,
    subscriptionEndsAt: restaurant.subscriptionEndsAt,
    packages: packages.filter((item) => item.restaurantId === restaurant.id),
    venueGallery: images.filter((item) => item.restaurantId === restaurant.id && item.imageType === "venue").map(({ imageType, restaurantId, ...image }) => image),
    menuGallery: images.filter((item) => item.restaurantId === restaurant.id && item.imageType === "menu").map(({ imageType, restaurantId, ...image }) => image),
    menuItems: menuItems.filter((item) => item.restaurantId === restaurant.id).map(({ restaurantId, ...item }) => item),
    analytics: analyticsRows.find((item) => item.restaurantId === restaurant.id) ?? { callClicks: 0, locationClicks: 0, shareClicks: 0 },
  }));
}

async function getRestaurantDetail(id: number) {
  const [restaurant] = await db.select().from(restaurantsTable).where(eq(restaurantsTable.id, id));
  if (!restaurant) {
    return undefined;
  }
  const [detail] = await buildRestaurantDetails([restaurant]);
  return detail;
}

router.get("/restaurants", async (req, res): Promise<void> => {
  await ensureSetMenuSeeded();
  const parsed = ListRestaurantsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const filters = [eq(restaurantsTable.approvalStatus, "approved"), eq(restaurantsTable.subscriptionStatus, "active")];
  if (parsed.data.cityId !== undefined) {
    filters.push(eq(restaurantsTable.cityId, parsed.data.cityId));
  }
  if (parsed.data.search) {
    filters.push(ilike(restaurantsTable.name, `%${parsed.data.search}%`));
  }
  if (parsed.data.kind) {
    filters.push(eq(restaurantsTable.kind, parsed.data.kind));
  }
  if (parsed.data.cuisineType) {
    filters.push(eq(restaurantsTable.cuisineType, parsed.data.cuisineType));
  }

  const restaurants = await db.select().from(restaurantsTable).where(and(...filters)).orderBy(asc(restaurantsTable.id));
  const details = await buildRestaurantDetails(restaurants);
  res.json(ListRestaurantsResponse.parse(details));
});

router.post("/restaurants", async (req, res): Promise<void> => {
  const body = CreateRestaurantBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const endsAt = new Date();
  endsAt.setDate(endsAt.getDate() + 30);

  const [created] = await db.insert(restaurantsTable).values({
    cityId: body.data.cityId,
    kind: body.data.kind ?? "restaurant",
    name: body.data.name,
    logoUrl: body.data.logoUrl,
    summary: body.data.summary,
    phone: body.data.phone,
    googleMapsUrl: body.data.googleMapsUrl,
    latitude: body.data.latitude ?? null,
    longitude: body.data.longitude ?? null,
    cuisineType: body.data.cuisineType ?? null,
    email: body.data.email,
    passwordHash: body.data.password,
    commercialRegImageUrl: body.data.commercialRegImageUrl,
    commercialRegName: body.data.commercialRegName,
    commercialRegNumber: body.data.commercialRegNumber,
    approvalStatus: "pending",
    subscriptionStatus: "active",
    subscriptionEndsAt: endsAt.toISOString().slice(0, 10),
  }).returning();

  if (!created) {
    res.status(500).json({ error: "Failed to create restaurant" });
    return;
  }

  await db.insert(restaurantAnalyticsTable).values({ restaurantId: created.id });

  if (body.data.venueImages.length > 0) {
    await db.insert(restaurantImagesTable).values(
      body.data.venueImages.map((url, idx) => ({
        restaurantId: created.id,
        imageType: "venue",
        url,
        alt: `صورة المكان ${idx + 1}`,
        sortOrder: idx,
      }))
    );
  }

  for (const pkg of body.data.packages) {
    await db.insert(mealPackagesTable).values({
      restaurantId: created.id,
      mealType: pkg.mealType,
      title: pkg.title,
      imageUrl: pkg.imageUrls[0],
      menuUrl: pkg.menuUrl ?? null,
      price: pkg.price,
      shortDescription: pkg.shortDescription,
      isActive: true,
    });
    if (pkg.imageUrls.length > 1) {
      await db.insert(restaurantImagesTable).values(
        pkg.imageUrls.slice(1).map((url, idx) => ({
          restaurantId: created.id,
          imageType: `${pkg.mealType}_gallery`,
          url,
          alt: `صورة ${pkg.title} ${idx + 2}`,
          sortOrder: idx,
        }))
      );
    }
  }

  const detail = await getRestaurantDetail(created.id);
  res.status(201).json(GetRestaurantResponse.parse(detail));
});

router.get("/restaurants/:restaurantId", async (req, res): Promise<void> => {
  await ensureSetMenuSeeded();
  const parsed = GetRestaurantParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const detail = await getRestaurantDetail(parsed.data.restaurantId);
  if (!detail) {
    res.status(404).json({ error: "Restaurant not found" });
    return;
  }

  res.json(GetRestaurantResponse.parse(detail));
});

router.patch("/restaurants/:restaurantId/profile", async (req, res): Promise<void> => {
  const params = UpdateRestaurantProfileParams.safeParse(req.params);
  const body = UpdateRestaurantProfileBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message ?? "Invalid body" : params.error.message });
    return;
  }

  await db.update(restaurantsTable).set(body.data).where(eq(restaurantsTable.id, params.data.restaurantId));
  const detail = await getRestaurantDetail(params.data.restaurantId);
  res.json(UpdateRestaurantProfileResponse.parse(detail));
});

async function replaceImages(restaurantId: number, imageType: "venue" | "menu", images: { url: string; alt: string; sortOrder: number }[]) {
  await db.delete(restaurantImagesTable).where(and(eq(restaurantImagesTable.restaurantId, restaurantId), eq(restaurantImagesTable.imageType, imageType)));
  if (images.length > 0) {
    await db.insert(restaurantImagesTable).values(images.map((image) => ({ ...image, restaurantId, imageType })));
  }
  return getRestaurantDetail(restaurantId);
}

router.put("/restaurants/:restaurantId/gallery", async (req, res): Promise<void> => {
  const params = ReplaceRestaurantGalleryParams.safeParse(req.params);
  const body = ReplaceRestaurantGalleryBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message ?? "Invalid body" : params.error.message });
    return;
  }

  const detail = await replaceImages(params.data.restaurantId, "venue", body.data.images);
  res.json(ReplaceRestaurantGalleryResponse.parse(detail));
});

router.put("/restaurants/:restaurantId/menu-gallery", async (req, res): Promise<void> => {
  const params = ReplaceMenuGalleryParams.safeParse(req.params);
  const body = ReplaceMenuGalleryBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message ?? "Invalid body" : params.error.message });
    return;
  }

  const detail = await replaceImages(params.data.restaurantId, "menu", body.data.images);
  res.json(ReplaceMenuGalleryResponse.parse(detail));
});

router.patch("/restaurants/:restaurantId/packages/:packageId", async (req, res): Promise<void> => {
  const params = UpdateMealPackageParams.safeParse(req.params);
  const body = UpdateMealPackageBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message ?? "Invalid body" : params.error.message });
    return;
  }

  const [mealPackage] = await db
    .update(mealPackagesTable)
    .set(body.data)
    .where(and(eq(mealPackagesTable.id, params.data.packageId), eq(mealPackagesTable.restaurantId, params.data.restaurantId)))
    .returning();

  if (!mealPackage) {
    res.status(404).json({ error: "Package not found" });
    return;
  }

  res.json(UpdateMealPackageResponse.parse(mealPackage));
});

router.post("/restaurants/:restaurantId/events", async (req, res): Promise<void> => {
  const params = RecordRestaurantEventParams.safeParse(req.params);
  const body = RecordRestaurantEventBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message ?? "Invalid body" : params.error.message });
    return;
  }

  const column = body.data.eventType === "call" ? "call_clicks" : body.data.eventType === "location" ? "location_clicks" : "share_clicks";
  await db
    .update(restaurantAnalyticsTable)
    .set({ [body.data.eventType === "call" ? "callClicks" : body.data.eventType === "location" ? "locationClicks" : "shareClicks"]: sql.raw(`${column} + 1`) })
    .where(eq(restaurantAnalyticsTable.restaurantId, params.data.restaurantId));

  const [analytics] = await db.select().from(restaurantAnalyticsTable).where(eq(restaurantAnalyticsTable.restaurantId, params.data.restaurantId));
  res.status(201).json({ callClicks: analytics.callClicks, locationClicks: analytics.locationClicks, shareClicks: analytics.shareClicks });
});

export default router;
