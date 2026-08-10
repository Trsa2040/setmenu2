import { Router, type IRouter } from "express";
import { and, asc, eq, ilike, inArray, isNull, sql } from "drizzle-orm";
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

async function buildRestaurantDetails(restaurants: RestaurantRow[], { includeInactivePackages = false } = {}) {
  const ids = restaurants.map((restaurant) => restaurant.id);
  if (ids.length === 0) {
    return [];
  }

  const uniqueCityIds = [...new Set(restaurants.map((r) => r.cityId))];
  const [packages, images, menuItems, analyticsRows, cities] = await Promise.all([
    db.select().from(mealPackagesTable).where(inArray(mealPackagesTable.restaurantId, ids)).orderBy(asc(mealPackagesTable.id)),
    db.select().from(restaurantImagesTable).where(inArray(restaurantImagesTable.restaurantId, ids)).orderBy(asc(restaurantImagesTable.sortOrder)),
    db.select().from(menuItemsTable).where(inArray(menuItemsTable.restaurantId, ids)).orderBy(asc(menuItemsTable.sortOrder)).limit(ids.length * 300),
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
    packages: packages.filter((item) => item.restaurantId === restaurant.id && (includeInactivePackages || item.isActive)),
    venueGallery: images.filter((item) => item.restaurantId === restaurant.id && item.imageType === "venue").map(({ imageType, restaurantId, ...image }) => image),
    menuGallery: images.filter((item) => item.restaurantId === restaurant.id && item.imageType === "menu").map(({ imageType, restaurantId, ...image }) => image),
    menuItems: menuItems.filter((item) => item.restaurantId === restaurant.id).map(({ restaurantId, ...item }) => item),
    analytics: analyticsRows.find((item) => item.restaurantId === restaurant.id) ?? { callClicks: 0, locationClicks: 0, shareClicks: 0 },
  }));
}

async function getRestaurantDetail(id: number, options?: { includeInactivePackages?: boolean }) {
  const [restaurant] = await db.select().from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, id), isNull(restaurantsTable.deletedAt)));
  if (!restaurant) {
    return undefined;
  }
  const [detail] = await buildRestaurantDetails([restaurant], options);
  return detail;
}

router.get("/restaurants", async (req, res): Promise<void> => {
  await ensureSetMenuSeeded();
  const parsed = ListRestaurantsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const filters = [eq(restaurantsTable.approvalStatus, "approved"), eq(restaurantsTable.subscriptionStatus, "active"), isNull(restaurantsTable.deletedAt)];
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

  const restaurants = await db.select().from(restaurantsTable).where(and(...filters)).orderBy(asc(restaurantsTable.id)).limit(500);
  const details = await buildRestaurantDetails(restaurants);
  res.json(ListRestaurantsResponse.parse(details));
});

router.post("/restaurants", async (req, res): Promise<void> => {
  const body = CreateRestaurantBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  // Enforce non-empty required fields that the schema allows as empty string
  if (!body.data.password.trim() || body.data.password.length < 8) {
    res.status(400).json({ error: "كلمة المرور يجب أن تكون 8 أحرف على الأقل" }); return;
  }
  if (!body.data.commercialRegImageUrl.trim()) {
    res.status(400).json({ error: "صورة السجل التجاري مطلوبة" }); return;
  }
  if (!body.data.commercialRegName.trim()) {
    res.status(400).json({ error: "اسم السجل التجاري مطلوب" }); return;
  }
  const crNumber  = body.data.commercialRegNumber.trim();
  const regName   = body.data.commercialRegName.trim();
  const regEmail  = body.data.email.trim().toLowerCase();
  const regName2  = body.data.name.trim();
  const regPhone  = body.data.phone.trim();

  if (!crNumber) {
    res.status(400).json({ error: "رقم السجل التجاري مطلوب" }); return;
  }
  if (!/^\d{10}$/.test(crNumber)) {
    res.status(400).json({ error: "رقم السجل التجاري يجب أن يكون 10 أرقام" }); return;
  }
  if (regPhone && !/^(\+?966|05)\d{8}$/.test(regPhone)) {
    res.status(400).json({ error: "رقم الجوال يجب أن يكون بصيغة سعودية صحيحة (05XXXXXXXX)" }); return;
  }
  if (!regName2) { res.status(400).json({ error: "اسم المنشأة مطلوب" }); return; }
  if (regName2.length > 100) { res.status(400).json({ error: "اسم المنشأة لا يتجاوز 100 حرف" }); return; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regEmail)) {
    res.status(400).json({ error: "البريد الإلكتروني غير صالح" }); return;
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
      .where(eq(ownerAccountsTable.email, regEmail))
      .limit(1);
    if (existingOwner) {
      ownerAccountId = existingOwner.id;
    } else {
      const [newOwner] = await tx
        .insert(ownerAccountsTable)
        .values({ name: regName2, email: regEmail, passwordHash: ownerPasswordHash })
        .returning();
      ownerAccountId = newOwner.id;
    }

    const [restaurant] = await tx.insert(restaurantsTable).values({
      ownerAccountId,
      cityId: body.data.cityId,
      kind,
      name: regName2,
      logoUrl: "",
      summary: "",
      phone: regPhone,
      googleMapsUrl: "",
      latitude: null,
      longitude: null,
      cuisineType: null,
      email: regEmail,
      passwordHash: restaurantPasswordHash,
      commercialRegImageUrl: body.data.commercialRegImageUrl?.trim() ?? null,
      commercialRegName: regName || null,
      commercialRegNumber: crNumber,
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

  const isOwnerSession = req.session.ownerAccountId !== undefined;
  const isAdminSession = !!req.session.adminAccountId;
  const detail = await getRestaurantDetail(parsed.data.restaurantId, { includeInactivePackages: isOwnerSession || isAdminSession });
  if (!detail) {
    res.status(404).json({ error: "Restaurant not found" });
    return;
  }

  // Enforce visibility: only approved + active restaurants are visible to the public.
  // Owners can see their own restaurant regardless; admins can see all.
  const isVisible = detail.approvalStatus === "approved" && detail.subscriptionStatus === "active";
  const isOwner = isOwnerSession && req.session.restaurantId === detail.id;
  const isAdmin = isAdminSession;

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

  // Trim string fields before persisting
  const sanitized = {
    ...body.data,
    ...(body.data.summary       != null ? { summary:       body.data.summary.trim()       } : {}),
    ...(body.data.phone         != null ? { phone:         body.data.phone.trim()         } : {}),
    ...(body.data.googleMapsUrl != null ? { googleMapsUrl: body.data.googleMapsUrl.trim() } : {}),
    ...(body.data.logoUrl       != null ? { logoUrl:       body.data.logoUrl.trim()       } : {}),
    ...(body.data.cuisineType   != null ? { cuisineType:   body.data.cuisineType.trim() || null } : {}),
  };

  // Validate Google Maps URL prefix
  if (sanitized.googleMapsUrl && !/^https:\/\/(maps\.google\.com|goo\.gl\/maps|maps\.app\.goo\.gl)/.test(sanitized.googleMapsUrl)) {
    res.status(400).json({ error: "رابط الخريطة يجب أن يكون من Google Maps (maps.google.com أو goo.gl/maps)" }); return;
  }
  // Validate phone format if provided
  if (sanitized.phone && !/^(\+?966|05)\d{8}$/.test(sanitized.phone)) {
    res.status(400).json({ error: "رقم الجوال يجب أن يكون بصيغة سعودية صحيحة (05XXXXXXXX)" }); return;
  }
  await db.update(restaurantsTable).set(sanitized).where(eq(restaurantsTable.id, params.data.restaurantId));
  const detail = await getRestaurantDetail(params.data.restaurantId, { includeInactivePackages: true });
  res.json(UpdateRestaurantProfileResponse.parse(detail));
});

async function replaceImages(restaurantId: number, imageType: "venue" | "menu", images: { url: string; alt: string; sortOrder: number }[]) {
  await db.delete(restaurantImagesTable).where(and(eq(restaurantImagesTable.restaurantId, restaurantId), eq(restaurantImagesTable.imageType, imageType)));
  if (images.length > 0) {
    await db.insert(restaurantImagesTable).values(images.map((image) => ({ ...image, restaurantId, imageType })));
  }
  return getRestaurantDetail(restaurantId, { includeInactivePackages: true });
}

const MAX_GALLERY_IMAGES = 15;
const MAX_MENU_GALLERY_IMAGES = 20;

router.put("/restaurants/:restaurantId/gallery", ownerOnly, async (req, res): Promise<void> => {
  const params = ReplaceRestaurantGalleryParams.safeParse(req.params);
  const body = ReplaceRestaurantGalleryBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message ?? "Invalid body" : params.error.message });
    return;
  }
  if (body.data.images.length > MAX_GALLERY_IMAGES) {
    res.status(400).json({ error: `لا يمكن رفع أكثر من ${MAX_GALLERY_IMAGES} صورة في معرض المكان` });
    return;
  }
  if (body.data.images.some((img) => !img.url.trim())) {
    res.status(400).json({ error: "جميع روابط الصور يجب أن تكون غير فارغة" });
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
  if (body.data.images.length > MAX_MENU_GALLERY_IMAGES) {
    res.status(400).json({ error: `لا يمكن رفع أكثر من ${MAX_MENU_GALLERY_IMAGES} صورة في معرض المنيو` });
    return;
  }
  if (body.data.images.some((img) => !img.url.trim())) {
    res.status(400).json({ error: "جميع روابط الصور يجب أن تكون غير فارغة" });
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

  const pkgTitle = (body.data.title ?? "").trim();
  const pkgDesc  = (body.data.shortDescription ?? "").trim();
  if (pkgTitle.length > 100) { res.status(400).json({ error: "اسم الباقة لا يتجاوز 100 حرف" }); return; }
  if (pkgDesc.length > 300) { res.status(400).json({ error: "وصف الباقة لا يتجاوز 300 حرف" }); return; }
  const pkgPrice = body.data.price ?? 0;
  if (!Number.isFinite(pkgPrice) || pkgPrice < 0 || pkgPrice > 99999) {
    res.status(400).json({ error: "السعر يجب أن يكون بين 0 و99,999" }); return;
  }

  const [pkg] = await db.insert(mealPackagesTable).values({
    restaurantId,
    mealType: body.data.mealType,
    title: pkgTitle,
    imageUrl: body.data.imageUrl ?? "",
    price: pkgPrice,
    shortDescription: pkgDesc,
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

  // Sanitize and validate optional fields
  const sanitized = { ...body.data };
  if (sanitized.title !== undefined) {
    sanitized.title = sanitized.title.trim();
    if (!sanitized.title) { res.status(400).json({ error: "اسم الباقة لا يمكن أن يكون فارغاً" }); return; }
    if (sanitized.title.length > 100) { res.status(400).json({ error: "اسم الباقة لا يتجاوز 100 حرف" }); return; }
  }
  if (sanitized.shortDescription !== undefined) {
    sanitized.shortDescription = sanitized.shortDescription.trim();
    if (sanitized.shortDescription.length > 300) { res.status(400).json({ error: "الوصف لا يتجاوز 300 حرف" }); return; }
  }
  if (sanitized.price !== undefined && (!Number.isFinite(sanitized.price) || sanitized.price < 0 || sanitized.price > 99999)) {
    res.status(400).json({ error: "السعر يجب أن يكون بين 0 و99,999" }); return;
  }

  const [mealPackage] = await db
    .update(mealPackagesTable)
    .set(sanitized)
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

  if (body.data.items.length > 300) {
    res.status(400).json({ error: "لا يمكن إضافة أكثر من 300 عنصر في المنيو" });
    return;
  }
  const invalidItems = body.data.items.filter(
    (item) => !item.name.trim() || !Number.isFinite(Number(item.price)) || Number(item.price) < 0 || Number(item.price) > 99999
  );
  if (invalidItems.length > 0) {
    res.status(400).json({ error: "جميع عناصر المنيو يجب أن يكون لها اسم غير فارغ وسعر بين 0 و99,999" });
    return;
  }
  const validCategories = ["breakfast", "lunch", "dinner", "general"];

  await db.delete(menuItemsTable).where(eq(menuItemsTable.restaurantId, params.data.restaurantId));
  if (body.data.items.length > 0) {
    await db.insert(menuItemsTable).values(
      body.data.items.map((item) => ({
        restaurantId: params.data.restaurantId,
        category: validCategories.includes(item.category.trim()) ? item.category.trim() : "general",
        name: item.name.trim(),
        price: Math.min(99999, Math.max(0, Number(item.price))),
        sortOrder: item.sortOrder,
      }))
    );
  }

  const detail = await getRestaurantDetail(params.data.restaurantId, { includeInactivePackages: true });
  res.json(ReplaceMenuItemsResponse.parse(detail));
});

router.post("/restaurants/:restaurantId/rate", async (req, res): Promise<void> => {
  const params = RateRestaurantParams.safeParse(req.params);
  const body = RateRestaurantBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message ?? "Invalid body" : params.error.message });
    return;
  }

  // Atomic increment using SQL expressions to prevent lost updates from concurrent ratings
  const [updated] = await db
    .update(restaurantsTable)
    .set({
      ratingCount: sql`${restaurantsTable.ratingCount} + 1`,
      rating: sql`ROUND(
        ((${restaurantsTable.rating}::numeric * ${restaurantsTable.ratingCount}) + ${body.data.stars})
        / (${restaurantsTable.ratingCount} + 1),
        1
      )::text`,
    })
    .where(and(eq(restaurantsTable.id, params.data.restaurantId), isNull(restaurantsTable.deletedAt), eq(restaurantsTable.approvalStatus, "approved")))
    .returning({ rating: restaurantsTable.rating, ratingCount: restaurantsTable.ratingCount });

  if (!updated) {
    res.status(404).json({ error: "Restaurant not found" });
    return;
  }

  res.json({ rating: updated.rating, ratingCount: updated.ratingCount });
});

router.post("/restaurants/:restaurantId/events", async (req, res): Promise<void> => {
  const params = RecordRestaurantEventParams.safeParse(req.params);
  const body = RecordRestaurantEventBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message ?? "Invalid body" : params.error.message });
    return;
  }

  // Verify the restaurant has an analytics row before incrementing
  const [existing] = await db
    .select({ id: restaurantAnalyticsTable.restaurantId })
    .from(restaurantAnalyticsTable)
    .where(eq(restaurantAnalyticsTable.restaurantId, params.data.restaurantId))
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: "المنشأة غير موجودة" });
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
