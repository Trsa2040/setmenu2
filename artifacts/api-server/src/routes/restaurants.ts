import { Router, type IRouter } from "express";
import { and, asc, eq, ilike, inArray, sql } from "drizzle-orm";
import bcrypt from "bcrypt";
import {
  citiesTable,
  db,
  mealPackagesTable,
  menuItemsTable,
  ownerAccountsTable,
  restaurantAnalyticsTable,
  restaurantImagesTable,
  restaurantsTable,
} from "@workspace/db";
import {
  CreateMealPackageBody,
  CreateRestaurantBody,
  GetRestaurantParams,
  GetRestaurantResponse,
  ListRestaurantsQueryParams,
  ListRestaurantsResponse,
  RateRestaurantBody,
  RateRestaurantParams,
  RecordRestaurantEventBody,
  RecordRestaurantEventParams,
  ReplaceMenuGalleryBody,
  ReplaceMenuGalleryParams,
  ReplaceMenuGalleryResponse,
  ReplaceMenuItemsBody,
  ReplaceMenuItemsParams,
  ReplaceMenuItemsResponse,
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
import { requireOwner } from "../middlewares/requireOwner";

const ownerOnly = requireOwner();

const router: IRouter = Router();

type RestaurantRow = typeof restaurantsTable.$inferSelect;

async function buildRestaurantDetails(restaurants: RestaurantRow[]) {
  const ids = restaurants.map((restaurant) => restaurant.id);
  if (ids.length === 0) {
    return [];
  }

  const uniqueCityIds = [...new Set(restaurants.map((r) => r.cityId))];
  const [packages, images, menuItems, analyticsRows, cities] = await Promise.all([
    db.select().from(mealPackagesTable).where(inArray(mealPackagesTable.restaurantId, ids)).orderBy(asc(mealPackagesTable.id)),
    db.select().from(restaurantImagesTable).where(inArray(restaurantImagesTable.restaurantId, ids)).orderBy(asc(restaurantImagesTable.sortOrder)),
    db.select().from(menuItemsTable).where(inArray(menuItemsTable.restaurantId, ids)).orderBy(asc(menuItemsTable.sortOrder)),
    db.select().from(restaurantAnalyticsTable).where(inArray(restaurantAnalyticsTable.restaurantId, ids)),
    db.select({ id: citiesTable.id, nameAr: citiesTable.nameAr }).from(citiesTable).where(inArray(citiesTable.id, uniqueCityIds)),
  ]);

  const cityMap = new Map(cities.map((c) => [c.id, c.nameAr]));

  return restaurants.map((restaurant) => ({
    id: restaurant.id,
    cityId: restaurant.cityId,
    cityNameAr: cityMap.get(restaurant.cityId) ?? "",
    kind: restaurant.kind,
    cuisineType: restaurant.cuisineType,
    venueType: restaurant.venueType,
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
    rejectionReason: restaurant.rejectionReason ?? null,
    subscriptionStatus: restaurant.subscriptionStatus,
    subscriptionEndsAt: restaurant.subscriptionEndsAt,
    commercialRegImageUrl: restaurant.commercialRegImageUrl ?? null,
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
  if (parsed.data.venueType) {
    filters.push(eq(restaurantsTable.venueType, parsed.data.venueType));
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

  const kind = body.data.kind ?? "restaurant";

  // Hash passwords once before entering the transaction
  const ownerPasswordHash = await bcrypt.hash(body.data.password, 12);
  const restaurantPasswordHash = await bcrypt.hash(body.data.password, 12);

  // Wrap all inserts in a transaction: if any step fails, none are committed
  const created = await db.transaction(async (tx) => {
    // Find or create owner account for this email
    let ownerAccountId: number;
    const [existingOwner] = await tx
      .select()
      .from(ownerAccountsTable)
      .where(eq(ownerAccountsTable.email, body.data.email))
      .limit(1);
    if (existingOwner) {
      ownerAccountId = existingOwner.id;
    } else {
      const [newOwner] = await tx
        .insert(ownerAccountsTable)
        .values({ name: body.data.name, email: body.data.email, passwordHash: ownerPasswordHash })
        .returning();
      ownerAccountId = newOwner.id;
    }

    const [restaurant] = await tx.insert(restaurantsTable).values({
      ownerAccountId,
      cityId: body.data.cityId,
      kind,
      name: body.data.name,
      logoUrl: "",
      summary: "",
      phone: body.data.phone,
      googleMapsUrl: "",
      latitude: null,
      longitude: null,
      cuisineType: null,
      email: body.data.email,
      passwordHash: restaurantPasswordHash,
      commercialRegImageUrl: body.data.commercialRegImageUrl ?? null,
      commercialRegName: body.data.commercialRegName ?? null,
      commercialRegNumber: body.data.commercialRegNumber ?? null,
      shopLicenseImageUrl: body.data.shopLicenseImageUrl ?? null,
      approvalStatus: "pending",
      subscriptionStatus: "active",
      subscriptionEndsAt: endsAt.toISOString().slice(0, 10),
    }).returning();

    await tx.insert(restaurantAnalyticsTable).values({ restaurantId: restaurant.id });

    // Auto-create empty package slots based on kind
    const mealTypesByKind: Record<string, Array<{ key: string; label: string }>> = {
      restaurant: [
        { key: "breakfast", label: "الفطور" },
        { key: "lunch", label: "الغداء" },
        { key: "dinner", label: "العشاء" },
      ],
      cafe: [
        { key: "breakfast", label: "الفطور" },
        { key: "evening", label: "قهوة المساء" },
      ],
    };
    const pkgSlots = mealTypesByKind[kind] ?? mealTypesByKind.restaurant;
    await tx.insert(mealPackagesTable).values(
      pkgSlots.map((slot) => ({
        restaurantId: restaurant.id,
        mealType: slot.key,
        title: slot.label,
        imageUrl: "",
        price: 0,
        shortDescription: "",
        isActive: false,
      }))
    );

    return restaurant;
  });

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

  // Enforce visibility: only approved + active restaurants are visible to the public.
  // Owners can see their own restaurant regardless; admins can see all.
  const isVisible = detail.approvalStatus === "approved" && detail.subscriptionStatus === "active";
  const isOwner = req.session.ownerAccountId !== undefined && req.session.restaurantId === detail.id;
  const isAdmin = !!req.session.adminAccountId;

  if (!isVisible && !isOwner && !isAdmin) {
    res.status(404).json({ error: "Restaurant not found" });
    return;
  }

  res.json(GetRestaurantResponse.parse(detail));
});

router.patch("/restaurants/:restaurantId/profile", ownerOnly, async (req, res): Promise<void> => {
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

router.put("/restaurants/:restaurantId/gallery", ownerOnly, async (req, res): Promise<void> => {
  const params = ReplaceRestaurantGalleryParams.safeParse(req.params);
  const body = ReplaceRestaurantGalleryBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message ?? "Invalid body" : params.error.message });
    return;
  }

  const detail = await replaceImages(params.data.restaurantId, "venue", body.data.images);
  res.json(ReplaceRestaurantGalleryResponse.parse(detail));
});

router.put("/restaurants/:restaurantId/menu-gallery", ownerOnly, async (req, res): Promise<void> => {
  const params = ReplaceMenuGalleryParams.safeParse(req.params);
  const body = ReplaceMenuGalleryBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message ?? "Invalid body" : params.error.message });
    return;
  }

  const detail = await replaceImages(params.data.restaurantId, "menu", body.data.images);
  res.json(ReplaceMenuGalleryResponse.parse(detail));
});

router.post("/restaurants/:restaurantId/packages", ownerOnly, async (req, res): Promise<void> => {
  const restaurantId = Number(req.params.restaurantId);
  if (isNaN(restaurantId)) { res.status(400).json({ error: "Invalid restaurantId" }); return; }
  const body = CreateMealPackageBody.safeParse(req.body);
  if (!body.success) { res.status(400).json({ error: body.error.message }); return; }

  const [pkg] = await db.insert(mealPackagesTable).values({
    restaurantId,
    mealType: body.data.mealType,
    title: body.data.title ?? "",
    imageUrl: body.data.imageUrl ?? "",
    price: body.data.price ?? 0,
    shortDescription: body.data.shortDescription ?? "",
    isActive: body.data.isActive ?? false,
  }).returning();

  res.status(201).json(UpdateMealPackageResponse.parse(pkg));
});

router.delete("/restaurants/:restaurantId/packages/:packageId", ownerOnly, async (req, res): Promise<void> => {
  const restaurantId = Number(req.params.restaurantId);
  const packageId = Number(req.params.packageId);
  if (isNaN(restaurantId) || isNaN(packageId)) { res.status(400).json({ error: "Invalid params" }); return; }

  const [deleted] = await db
    .delete(mealPackagesTable)
    .where(and(eq(mealPackagesTable.id, packageId), eq(mealPackagesTable.restaurantId, restaurantId)))
    .returning();

  if (!deleted) { res.status(404).json({ error: "Package not found" }); return; }
  res.status(204).send();
});

router.patch("/restaurants/:restaurantId/packages/:packageId", ownerOnly, async (req, res): Promise<void> => {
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

router.put("/restaurants/:restaurantId/menu-items", ownerOnly, async (req, res): Promise<void> => {
  const params = ReplaceMenuItemsParams.safeParse(req.params);
  const body = ReplaceMenuItemsBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message ?? "Invalid body" : params.error.message });
    return;
  }

  await db.delete(menuItemsTable).where(eq(menuItemsTable.restaurantId, params.data.restaurantId));
  if (body.data.items.length > 0) {
    await db.insert(menuItemsTable).values(
      body.data.items.map((item) => ({
        restaurantId: params.data.restaurantId,
        category: item.category,
        name: item.name,
        price: item.price,
        sortOrder: item.sortOrder,
      }))
    );
  }

  const detail = await getRestaurantDetail(params.data.restaurantId);
  res.json(ReplaceMenuItemsResponse.parse(detail));
});

router.post("/restaurants/:restaurantId/rate", async (req, res): Promise<void> => {
  const params = RateRestaurantParams.safeParse(req.params);
  const body = RateRestaurantBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message ?? "Invalid body" : params.error.message });
    return;
  }

  const [existing] = await db.select({ rating: restaurantsTable.rating, ratingCount: restaurantsTable.ratingCount })
    .from(restaurantsTable).where(eq(restaurantsTable.id, params.data.restaurantId));
  if (!existing) {
    res.status(404).json({ error: "Restaurant not found" });
    return;
  }

  const oldCount = existing.ratingCount;
  const oldRating = parseFloat(existing.rating);
  const newCount = oldCount + 1;
  const newRating = ((oldRating * oldCount) + body.data.stars) / newCount;

  const [updated] = await db
    .update(restaurantsTable)
    .set({ rating: newRating.toFixed(1), ratingCount: newCount })
    .where(eq(restaurantsTable.id, params.data.restaurantId))
    .returning({ rating: restaurantsTable.rating, ratingCount: restaurantsTable.ratingCount });

  res.json({ rating: updated.rating, ratingCount: updated.ratingCount });
});

router.post("/restaurants/:restaurantId/events", async (req, res): Promise<void> => {
  const params = RecordRestaurantEventParams.safeParse(req.params);
  const body = RecordRestaurantEventBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message ?? "Invalid body" : params.error.message });
    return;
  }

  const analyticsUpdates =
    body.data.eventType === "call"
      ? { callClicks: sql`${restaurantAnalyticsTable.callClicks} + 1` }
      : body.data.eventType === "location"
      ? { locationClicks: sql`${restaurantAnalyticsTable.locationClicks} + 1` }
      : { shareClicks: sql`${restaurantAnalyticsTable.shareClicks} + 1` };
  await db
    .update(restaurantAnalyticsTable)
    .set(analyticsUpdates)
    .where(eq(restaurantAnalyticsTable.restaurantId, params.data.restaurantId));

  const [analytics] = await db.select().from(restaurantAnalyticsTable).where(eq(restaurantAnalyticsTable.restaurantId, params.data.restaurantId));
  res.status(201).json({ callClicks: analytics.callClicks, locationClicks: analytics.locationClicks, shareClicks: analytics.shareClicks });
});

export default router;
