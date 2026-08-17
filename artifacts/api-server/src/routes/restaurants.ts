import { Router, type IRouter } from "express";
import { and, asc, count, desc, eq, ilike, inArray, isNull, sql, gte } from "drizzle-orm";
import bcrypt from "bcrypt";
import {
  branchMessagesTable,
  citiesTable,
  db,
  mealPackagesTable,
  menuItemsTable,
  ownerAccountsTable,
  restaurantAnalyticsTable,
  restaurantAnalyticsDailyTable,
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
import { isLocked, recordFailure, reset } from "../lib/loginRateLimiter";
import { logAudit } from "../lib/adminAuditLog";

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
    // Fetch gallery images only when needed for detail view; for list view (>1 restaurant) skip to save DB load
    ids.length === 1
      ? db.select().from(restaurantImagesTable).where(inArray(restaurantImagesTable.restaurantId, ids)).orderBy(asc(restaurantImagesTable.sortOrder))
      : Promise.resolve([] as (typeof restaurantImagesTable.$inferSelect)[]),
    // Fetch menu items only for single-restaurant detail view
    ids.length === 1
      ? db.select().from(menuItemsTable).where(inArray(menuItemsTable.restaurantId, ids)).orderBy(asc(menuItemsTable.sortOrder)).limit(300)
      : Promise.resolve([] as (typeof menuItemsTable.$inferSelect)[]),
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
    subscriptionStatus: restaurant.subscriptionStatus,
    subscriptionEndsAt: restaurant.subscriptionEndsAt,
    packages: packages.filter((item) => item.restaurantId === restaurant.id && (includeInactivePackages || item.isActive)),
    venueGallery: images.filter((item) => item.restaurantId === restaurant.id && item.imageType === "venue").map(({ imageType, restaurantId, ...image }) => image),
    menuGallery: images.filter((item) => item.restaurantId === restaurant.id && item.imageType === "menu").map(({ imageType, restaurantId, ...image }) => image),
    menuItems: menuItems.filter((item) => item.restaurantId === restaurant.id).map(({ restaurantId, ...item }) => item),
    analytics: analyticsRows.find((item) => item.restaurantId === restaurant.id) ?? { visitClicks: 0, callClicks: 0, locationClicks: 0, shareClicks: 0 },
    createdAt: restaurant.createdAt instanceof Date ? restaurant.createdAt.toISOString() : restaurant.createdAt,
  }));
}

async function getRestaurantDetail(id: number, options?: { includeInactivePackages?: boolean; skipOwnerCheck?: boolean }) {
  const query = db.select({ restaurant: restaurantsTable }).from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, id), isNull(restaurantsTable.deletedAt)));
  let rows: { restaurant: typeof restaurantsTable.$inferSelect }[];
  if (options?.skipOwnerCheck) {
    rows = await query;
  } else {
    // Public-facing: hide restaurants belonging to deactivated owners
    rows = await db.select({ restaurant: restaurantsTable }).from(restaurantsTable)
      .innerJoin(ownerAccountsTable, eq(restaurantsTable.ownerAccountId, ownerAccountsTable.id))
      .where(and(eq(restaurantsTable.id, id), isNull(restaurantsTable.deletedAt), eq(ownerAccountsTable.isActive, true as unknown as boolean)));
  }
  const restaurant = rows[0]?.restaurant;
  if (!restaurant) {
    return undefined;
  }
  const [detail] = await buildRestaurantDetails([restaurant], options);
  return detail;
}

router.get("/cuisine-types", async (_req, res): Promise<void> => {
  const rows = await db
    .selectDistinct({ cuisineType: restaurantsTable.cuisineType })
    .from(restaurantsTable)
    .innerJoin(ownerAccountsTable, eq(restaurantsTable.ownerAccountId, ownerAccountsTable.id))
    .where(and(eq(restaurantsTable.approvalStatus, "approved"), eq(restaurantsTable.subscriptionStatus, "active"), isNull(restaurantsTable.deletedAt), eq(ownerAccountsTable.isActive, true as unknown as boolean), sql`${restaurantsTable.subscriptionEndsAt}::date >= CURRENT_DATE`, sql`${restaurantsTable.cuisineType} IS NOT NULL AND ${restaurantsTable.cuisineType} != ''`))
    .orderBy(asc(restaurantsTable.cuisineType));
  res.json(rows.map((r) => r.cuisineType).filter(Boolean));
});

router.get("/restaurants", async (req, res): Promise<void> => {
  await ensureSetMenuSeeded();
  const parsed = ListRestaurantsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const filters = [eq(restaurantsTable.approvalStatus, "approved"), eq(restaurantsTable.subscriptionStatus, "active"), isNull(restaurantsTable.deletedAt), eq(ownerAccountsTable.isActive, true as unknown as boolean), sql`${restaurantsTable.subscriptionEndsAt}::date >= CURRENT_DATE`];
  if (parsed.data.cityId !== undefined) {
    filters.push(eq(restaurantsTable.cityId, parsed.data.cityId));
  }
  if (parsed.data.search) {
    const escapedQ = parsed.data.search.replace(/[%_\\]/g, "\\$&");
    const q = `%${escapedQ}%`;
    filters.push(sql`(${restaurantsTable.name} ilike ${q} ESCAPE '\\' OR ${restaurantsTable.summary} ilike ${q} ESCAPE '\\' OR ${restaurantsTable.cuisineType} ilike ${q} ESCAPE '\\')`);
  }
  if (parsed.data.kind) {
    filters.push(eq(restaurantsTable.kind, parsed.data.kind));
  }
  if (parsed.data.cuisineType) {
    filters.push(ilike(restaurantsTable.cuisineType, parsed.data.cuisineType));
  }
  if (parsed.data.venueType) {
    filters.push(eq(restaurantsTable.venueType, parsed.data.venueType));
  }
  if (parsed.data.minRating !== undefined) {
    filters.push(sql`CAST(${restaurantsTable.rating} AS NUMERIC) >= ${parsed.data.minRating}`);
  }

  const rawLimit = parseInt(String(parsed.data.limit ?? "200"), 10);
  const rawOffset = parseInt(String(parsed.data.offset ?? "0"), 10);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 500) : 200;
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;

  // Sort options: popular (default), rating, newest
  const sortParam = typeof req.query.sort === "string" ? req.query.sort.trim() : "popular";
  const orderClause =
    sortParam === "rating"  ? [desc(restaurantsTable.rating), desc(restaurantsTable.ratingCount), asc(restaurantsTable.name), asc(restaurantsTable.id)] :
    sortParam === "newest"  ? [desc(restaurantsTable.createdAt), asc(restaurantsTable.id)] :
    sortParam === "name"    ? [asc(restaurantsTable.name), asc(restaurantsTable.id)] :
    /* popular (default) */ [desc(restaurantsTable.ratingCount), desc(restaurantsTable.rating), asc(restaurantsTable.name), asc(restaurantsTable.id)];

  const [restaurants, [{ total }]] = await Promise.all([
    db.select({ restaurant: restaurantsTable }).from(restaurantsTable)
      .innerJoin(ownerAccountsTable, eq(restaurantsTable.ownerAccountId, ownerAccountsTable.id))
      .where(and(...filters)).orderBy(...orderClause).limit(limit).offset(offset)
      .then((rows) => rows.map((r) => r.restaurant)),
    db.select({ total: count() }).from(restaurantsTable)
      .innerJoin(ownerAccountsTable, eq(restaurantsTable.ownerAccountId, ownerAccountsTable.id))
      .where(and(...filters)),
  ]);
  const details = await buildRestaurantDetails(restaurants);
  res.setHeader("X-Total-Count", total);
  res.setHeader("X-Limit", limit);
  res.setHeader("X-Offset", offset);
  res.json(ListRestaurantsResponse.parse(details));
});

router.post("/restaurants", async (req, res): Promise<void> => {
  // Rate-limit registrations by IP to prevent spam / account farming
  const ip = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  const rlKey = `restaurant_register:${ip}`;
  if (isLocked(rlKey)) {
    res.status(429).json({ error: "محاولات تسجيل كثيرة جداً. يرجى المحاولة لاحقاً" });
    return;
  }

  const body = CreateRestaurantBody.safeParse(req.body);
  if (!body.success) {
    recordFailure(rlKey);
    res.status(400).json({ error: body.error.message });
    return;
  }

  // Helper: record a failure and respond with 400
  const fail400 = (msg: string) => { recordFailure(rlKey); res.status(400).json({ error: msg }); };

  // Enforce non-empty required fields that the schema allows as empty string
  if (!body.data.password.trim() || body.data.password.length < 8) {
    fail400("كلمة المرور يجب أن تكون 8 أحرف على الأقل"); return;
  }
  if (body.data.password.length > 128) {
    fail400("كلمة المرور لا يتجاوز طولها 128 حرفاً"); return;
  }
  if (!/\d/.test(body.data.password)) {
    fail400("كلمة المرور يجب أن تحتوي على رقم واحد على الأقل"); return;
  }
  if (!/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~]/.test(body.data.password)) {
    fail400("كلمة المرور يجب أن تحتوي على رمز خاص واحد على الأقل (!@#$%...)"); return;
  }
  if (!body.data.commercialRegImageUrl.trim()) {
    fail400("صورة السجل التجاري مطلوبة"); return;
  }
  if (body.data.commercialRegImageUrl.length > 1000) {
    fail400("رابط صورة السجل التجاري طويل جداً"); return;
  }
  if (!body.data.commercialRegImageUrl.startsWith("https://")) {
    fail400("رابط صورة السجل التجاري يجب أن يبدأ بـ https://"); return;
  }
  if (body.data.shopLicenseImageUrl && body.data.shopLicenseImageUrl.length > 1000) {
    fail400("رابط صورة رخصة المحل طويل جداً"); return;
  }
  if (body.data.shopLicenseImageUrl && !body.data.shopLicenseImageUrl.startsWith("https://")) {
    fail400("رابط صورة رخصة المحل يجب أن يبدأ بـ https://"); return;
  }
  if (!body.data.commercialRegName.trim()) {
    fail400("اسم السجل التجاري مطلوب"); return;
  }
  const crNumber  = body.data.commercialRegNumber.trim();
  const regName   = body.data.commercialRegName.trim();
  const regEmail  = body.data.email.trim().toLowerCase();
  const regName2  = body.data.name.trim();
  const regPhone  = body.data.phone.trim();

  if (!crNumber) {
    fail400("رقم السجل التجاري مطلوب"); return;
  }
  if (!/^\d{10}$/.test(crNumber)) {
    fail400("رقم السجل التجاري يجب أن يكون 10 أرقام"); return;
  }
  if (regPhone && !/^(05\d{8}|\+9665\d{8})$/.test(regPhone)) {
    fail400("رقم الجوال يجب أن يكون بصيغة سعودية صحيحة (05XXXXXXXX)"); return;
  }
  if (!regName2) { fail400("اسم المنشأة مطلوب"); return; }
  if (regName2.length > 100) { fail400("اسم المنشأة لا يتجاوز 100 حرف"); return; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regEmail)) {
    fail400("البريد الإلكتروني غير صالح"); return;
  }
  if (regEmail.length > 254) {
    fail400("البريد الإلكتروني طويل جداً"); return;
  }

  // Validate cityId exists
  const [cityRow] = await db.select({ id: citiesTable.id }).from(citiesTable).where(eq(citiesTable.id, body.data.cityId)).limit(1);
  if (!cityRow) { fail400("المدينة المحددة غير موجودة"); return; }

  const endsAt = new Date();
  endsAt.setDate(endsAt.getDate() + 30);

  const kind = body.data.kind ?? "restaurant";

  // Hash passwords once before entering the transaction
  const ownerPasswordHash = await bcrypt.hash(body.data.password, 12);
  const restaurantPasswordHash = await bcrypt.hash(body.data.password, 12);

  // Wrap all inserts in a transaction: if any step fails, none are committed
  let created: typeof restaurantsTable.$inferSelect;
  try {
    created = await db.transaction(async (tx) => {
    // Check for duplicate restaurant email before proceeding
    const [existingRestaurant] = await tx
      .select({ id: restaurantsTable.id })
      .from(restaurantsTable)
      .where(and(eq(restaurantsTable.email, regEmail), isNull(restaurantsTable.deletedAt)))
      .limit(1);
    if (existingRestaurant) {
      throw Object.assign(new Error("duplicate_email"), { status: 409 });
    }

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
  } catch (err: unknown) {
    const e = err as { message?: string; status?: number; code?: string; constraint?: string };
    if (e?.message === "duplicate_email") {
      res.status(409).json({ error: "البريد الإلكتروني مسجّل مسبقاً" });
      return;
    }
    // Catch DB-level unique constraint violations (e.g. duplicate commercial reg number)
    if (e?.code === "23505") {
      if (e?.constraint?.includes("commercial_reg_number")) {
        res.status(409).json({ error: "رقم السجل التجاري مسجّل مسبقاً" });
      } else if (e?.constraint?.includes("email")) {
        res.status(409).json({ error: "البريد الإلكتروني مسجّل مسبقاً" });
      } else {
        res.status(409).json({ error: "بيانات مكررة — تحقق من رقم السجل التجاري والبريد الإلكتروني" });
      }
      return;
    }
    throw err;
  }

  reset(rlKey); // clear rate-limit counter on success

  // Authenticate the owner immediately after successful registration.
  // Regenerate session first to prevent session-fixation attacks.
  const ownerIdToSet = created.ownerAccountId ?? undefined;
  await new Promise<void>((resolve, reject) =>
    req.session.regenerate((err) => (err ? reject(err) : resolve()))
  );
  req.session.ownerAccountId = ownerIdToSet;

  await logAudit(req, "create_restaurant", {
    targetType: "restaurant",
    targetId: created.id,
    targetName: created.name,
    details: `تسجيل منشأة جديدة — النوع: ${created.kind}`,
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

  const isAdminSession = !!req.session.adminAccountId;

  // Determine if the requesting owner actually owns this specific restaurant
  // (must be checked before bypassing visibility filters)
  let isOwner = false;
  if (req.session.ownerAccountId !== undefined) {
    const [ownerCheck] = await db
      .select({ id: restaurantsTable.id })
      .from(restaurantsTable)
      .where(and(
        eq(restaurantsTable.id, parsed.data.restaurantId),
        eq(restaurantsTable.ownerAccountId, req.session.ownerAccountId),
        isNull(restaurantsTable.deletedAt),
      ))
      .limit(1);
    isOwner = !!ownerCheck;
  }

  const detail = await getRestaurantDetail(parsed.data.restaurantId, {
    includeInactivePackages: isOwner || isAdminSession,
    skipOwnerCheck: isOwner || isAdminSession,
  });
  if (!detail) {
    res.status(404).json({ error: "Restaurant not found" });
    return;
  }

  // Enforce visibility: only approved + active restaurants are visible to the public.
  // Owners can see their own restaurant regardless; admins can see all.
  const subscriptionCurrent = detail.subscriptionEndsAt
    ? new Date(detail.subscriptionEndsAt).setHours(23, 59, 59, 999) >= Date.now()
    : false;
  const isVisible = detail.approvalStatus === "approved" && detail.subscriptionStatus === "active" && subscriptionCurrent;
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

  // Max-length guards
  if (sanitized.summary && sanitized.summary.length > 500) {
    res.status(400).json({ error: "النبذة التعريفية لا تتجاوز 500 حرف" }); return;
  }
  if (sanitized.googleMapsUrl && sanitized.googleMapsUrl.length > 500) {
    res.status(400).json({ error: "رابط الخريطة طويل جداً" }); return;
  }
  if (sanitized.cuisineType && sanitized.cuisineType.length > 60) {
    res.status(400).json({ error: "نوع المطبخ لا يتجاوز 60 حرفاً" }); return;
  }
  if (sanitized.logoUrl && sanitized.logoUrl.length > 1000) {
    res.status(400).json({ error: "رابط الشعار طويل جداً" }); return;
  }
  // Validate Google Maps URL prefix
  if (sanitized.googleMapsUrl && !/^https:\/\/(maps\.google\.com|goo\.gl\/maps|maps\.app\.goo\.gl)/.test(sanitized.googleMapsUrl)) {
    res.status(400).json({ error: "رابط الخريطة يجب أن يكون من Google Maps (maps.google.com أو goo.gl/maps)" }); return;
  }
  // Validate phone format if provided
  if (sanitized.phone && !/^(05\d{8}|\+9665\d{8})$/.test(sanitized.phone)) {
    res.status(400).json({ error: "رقم الجوال يجب أن يكون بصيغة سعودية صحيحة (05XXXXXXXX)" }); return;
  }
  // Validate latitude/longitude ranges if provided (cast from request body directly)
  const rawLat = (req.body as Record<string, unknown>).latitude;
  const rawLon = (req.body as Record<string, unknown>).longitude;
  if (rawLat != null) {
    const lat = parseFloat(String(rawLat));
    if (isNaN(lat) || lat < -90 || lat > 90) { res.status(400).json({ error: "خط العرض يجب أن يكون بين -90 و 90" }); return; }
    (sanitized as Record<string, unknown>).latitude = String(rawLat);
  }
  if (rawLon != null) {
    const lon = parseFloat(String(rawLon));
    if (isNaN(lon) || lon < -180 || lon > 180) { res.status(400).json({ error: "خط الطول يجب أن يكون بين -180 و 180" }); return; }
    (sanitized as Record<string, unknown>).longitude = String(rawLon);
  }
  const [existing] = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name, phone: restaurantsTable.phone, googleMapsUrl: restaurantsTable.googleMapsUrl, latitude: restaurantsTable.latitude, longitude: restaurantsTable.longitude, cuisineType: restaurantsTable.cuisineType, venueType: restaurantsTable.venueType, approvalStatus: restaurantsTable.approvalStatus })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, params.data.restaurantId), isNull(restaurantsTable.deletedAt)))
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: "المنشأة غير موجودة" });
    return;
  }

  // Detect changes to significant fields that require re-approval
  const rawBody = req.body as Record<string, unknown>;
  const requiresReApproval =
    (sanitized.phone         != null && sanitized.phone         !== existing.phone)                          ||
    (sanitized.googleMapsUrl != null && sanitized.googleMapsUrl !== existing.googleMapsUrl)                 ||
    (rawLat                  != null && String(rawLat)          !== String(existing.latitude  ?? ""))        ||
    (rawLon                  != null && String(rawLon)          !== String(existing.longitude ?? ""))        ||
    (sanitized.cuisineType   != null && sanitized.cuisineType   !== (existing.cuisineType ?? null))          ||
    (sanitized.venueType     != null && sanitized.venueType     !== existing.venueType);

  const finalUpdate: Record<string, unknown> = { ...sanitized };
  if (requiresReApproval && (existing.approvalStatus === "approved" || existing.approvalStatus === "hidden")) {
    finalUpdate.approvalStatus = "pending";
    finalUpdate.requiresReApproval = true;
  }

  await db.update(restaurantsTable).set(finalUpdate as Partial<typeof restaurantsTable.$inferInsert>).where(eq(restaurantsTable.id, params.data.restaurantId));

  const postTasks: Promise<unknown>[] = [
    logAudit(req, "update_restaurant_profile", {
      targetType: "restaurant",
      targetId: params.data.restaurantId,
      targetName: existing.name ?? undefined,
      details: requiresReApproval ? "تحديث ملف المطعم (يستلزم إعادة الموافقة)" : "تحديث ملف المطعم",
    }),
  ];
  if (requiresReApproval && (existing.approvalStatus === "approved" || existing.approvalStatus === "hidden")) {
    postTasks.push(
      db.insert(branchMessagesTable).values({
        restaurantId: params.data.restaurantId,
        subject: "⏳ تعديلاتك قيد المراجعة",
        body: "قمت بتحديث بيانات تشغيلية مهمة في ملف المنشأة (مثل رقم الجوال أو موقع الخريطة أو نوع المطبخ). لذلك تم إعادة ملفك إلى حالة «قيد المراجعة» لمراجعة التعديلات من قِبل فريق سيت منيو.\n\nسيتم إشعارك فور اتخاذ القرار. شكراً لتفهّمك.",
        isRead: false,
      }),
    );
  }
  await Promise.all(postTasks);

  const detail = await getRestaurantDetail(params.data.restaurantId, { includeInactivePackages: true, skipOwnerCheck: true });
  res.json(UpdateRestaurantProfileResponse.parse(detail));
});

async function replaceImages(restaurantId: number, imageType: "venue" | "menu", images: { url: string; alt: string; sortOrder: number }[], res?: import("express").Response): Promise<Awaited<ReturnType<typeof getRestaurantDetail>> | null> {
  // Validate sortOrder: must be non-negative integers, unique within the set
  for (const img of images) {
    if (!Number.isInteger(img.sortOrder) || img.sortOrder < 0) {
      res?.status(400).json({ error: "قيم الترتيب يجب أن تكون أعداداً صحيحة غير سالبة" });
      return null;
    }
  }
  const sortOrders = images.map((i) => i.sortOrder);
  if (new Set(sortOrders).size !== sortOrders.length) {
    res?.status(400).json({ error: "قيم الترتيب يجب أن تكون فريدة" });
    return null;
  }
  await db.delete(restaurantImagesTable).where(and(eq(restaurantImagesTable.restaurantId, restaurantId), eq(restaurantImagesTable.imageType, imageType)));
  if (images.length > 0) {
    await db.insert(restaurantImagesTable).values(images.map((image) => ({ ...image, restaurantId, imageType })));
  }
  return getRestaurantDetail(restaurantId, { includeInactivePackages: true, skipOwnerCheck: true });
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
  if (body.data.images.some((img) => img.url.length > 1000)) {
    res.status(400).json({ error: "رابط الصورة طويل جداً (الحد الأقصى 1000 حرف)" });
    return;
  }
  if (body.data.images.some((img) => !img.url.startsWith("https://"))) {
    res.status(400).json({ error: "جميع روابط الصور يجب أن تبدأ بـ https://" });
    return;
  }
  if (body.data.images.some((img) => img.alt && img.alt.length > 200)) {
    res.status(400).json({ error: "نص بديل الصورة لا يتجاوز 200 حرف" });
    return;
  }

  const detail = await replaceImages(params.data.restaurantId, "venue", body.data.images, res);
  if (!detail) return;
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
  if (body.data.images.some((img) => img.url.length > 1000)) {
    res.status(400).json({ error: "رابط الصورة طويل جداً (الحد الأقصى 1000 حرف)" });
    return;
  }
  if (body.data.images.some((img) => !img.url.startsWith("https://"))) {
    res.status(400).json({ error: "جميع روابط الصور يجب أن تبدأ بـ https://" });
    return;
  }
  if (body.data.images.some((img) => img.alt && img.alt.length > 200)) {
    res.status(400).json({ error: "نص بديل الصورة لا يتجاوز 200 حرف" });
    return;
  }

  const detail = await replaceImages(params.data.restaurantId, "menu", body.data.images, res);
  if (!detail) return;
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
  if (body.data.imageUrl && body.data.imageUrl.length > 1000) { res.status(400).json({ error: "رابط صورة الباقة طويل جداً" }); return; }
  if (body.data.imageUrl && !body.data.imageUrl.startsWith("https://")) { res.status(400).json({ error: "رابط صورة الباقة يجب أن يبدأ بـ https://" }); return; }
  const pkgPrice = body.data.price ?? 0;
  if (!Number.isFinite(pkgPrice) || !Number.isInteger(pkgPrice) || pkgPrice < 0 || pkgPrice > 99999) {
    res.status(400).json({ error: "السعر يجب أن يكون رقماً صحيحاً بين 0 و99,999" }); return;
  }

  // Enforce max 20 active packages per branch
  const [{ pkgCount }] = await db
    .select({ pkgCount: count() })
    .from(mealPackagesTable)
    .where(and(eq(mealPackagesTable.restaurantId, restaurantId), eq(mealPackagesTable.isActive, true)));
  if (Number(pkgCount) >= 20) {
    res.status(400).json({ error: "لا يمكن إضافة أكثر من 20 باقة لكل فرع" }); return;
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
  if (sanitized.imageUrl !== undefined && sanitized.imageUrl.length > 1000) {
    res.status(400).json({ error: "رابط صورة الباقة طويل جداً" }); return;
  }
  if (sanitized.imageUrl && !sanitized.imageUrl.startsWith("https://")) {
    res.status(400).json({ error: "رابط صورة الباقة يجب أن يبدأ بـ https://" }); return;
  }
  if (sanitized.price !== undefined && (!Number.isFinite(sanitized.price) || !Number.isInteger(sanitized.price) || sanitized.price < 0 || sanitized.price > 99999)) {
    res.status(400).json({ error: "السعر يجب أن يكون رقماً صحيحاً بين 0 و99,999" }); return;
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
  const longNameItem = body.data.items.find((item) => item.name.trim().length > 100);
  if (longNameItem) {
    res.status(400).json({ error: "اسم الصنف لا يتجاوز 100 حرف" });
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

  const detail = await getRestaurantDetail(params.data.restaurantId, { includeInactivePackages: true, skipOwnerCheck: true });
  res.json(ReplaceMenuItemsResponse.parse(detail));
});

router.post("/restaurants/:restaurantId/rate", async (req, res): Promise<void> => {
  // IP-based rate limit: max 10 ratings per IP per 15 min (anti-abuse)
  const rateIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  const rateRlKey = `rate_restaurant:${rateIp}`;
  if (isLocked(rateRlKey)) {
    res.status(429).json({ error: "طلبات كثيرة جداً. يرجى المحاولة لاحقاً" });
    return;
  }
  recordFailure(rateRlKey); // count every call toward the limit

  const params = RateRestaurantParams.safeParse(req.params);
  const body = RateRestaurantBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message ?? "Invalid body" : params.error.message });
    return;
  }

  // Session-scoped dedup: prevent the same visitor from rating the same restaurant twice
  const restaurantId = params.data.restaurantId;
  const alreadyRated = req.session.ratedRestaurantIds ?? [];
  if (alreadyRated.includes(restaurantId)) {
    res.status(409).json({ error: "لقد أرسلت تقييمك لهذه المنشأة بالفعل" });
    return;
  }

  // Prevent owner self-rating their own restaurant
  if (req.session.ownerAccountId) {
    const [ownerBranch] = await db
      .select({ id: restaurantsTable.id })
      .from(restaurantsTable)
      .where(and(eq(restaurantsTable.id, restaurantId), eq(restaurantsTable.ownerAccountId, req.session.ownerAccountId)))
      .limit(1);
    if (ownerBranch) {
      res.status(403).json({ error: "لا يمكنك تقييم منشأتك الخاصة" });
      return;
    }
  }

  // Atomic increment — also guard against integer overflow (max 2 billion ratings)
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
    .where(and(
      eq(restaurantsTable.id, params.data.restaurantId),
      isNull(restaurantsTable.deletedAt),
      eq(restaurantsTable.approvalStatus, "approved"),
      eq(restaurantsTable.subscriptionStatus, "active"),
      sql`${restaurantsTable.subscriptionEndsAt}::date >= CURRENT_DATE`,
      sql`${restaurantsTable.ratingCount} < 2000000000`,
    ))
    .returning({ rating: restaurantsTable.rating, ratingCount: restaurantsTable.ratingCount });

  if (!updated) {
    res.status(404).json({ error: "Restaurant not found" });
    return;
  }

  // Record in session so this visitor cannot rate this restaurant again (cap at 500 to prevent unbounded growth)
  const updatedRated = [...alreadyRated, restaurantId];
  req.session.ratedRestaurantIds = updatedRated.length > 500 ? updatedRated.slice(-500) : updatedRated;

  res.json({ rating: updated.rating, ratingCount: updated.ratingCount });
});

router.post("/restaurants/:restaurantId/events", async (req, res): Promise<void> => {
  // IP-based rate limit: max 30 events per IP per 15 min (loose — analytics, not security)
  const evIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  const evRlKey = `restaurant_event:${evIp}`;
  if (isLocked(evRlKey)) {
    res.status(429).json({ error: "طلبات كثيرة جداً" });
    return;
  }
  recordFailure(evRlKey);

  const params = RecordRestaurantEventParams.safeParse(req.params);
  const body = RecordRestaurantEventBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message ?? "Invalid body" : params.error.message });
    return;
  }

  // Verify the restaurant exists and is not permanently deleted before accepting analytics
  const [existingRestaurant] = await db
    .select({ id: restaurantsTable.id })
    .from(restaurantsTable)
    .where(and(
      eq(restaurantsTable.id, params.data.restaurantId),
      isNull(restaurantsTable.deletedAt),
    ))
    .limit(1);
  if (!existingRestaurant) {
    res.status(404).json({ error: "المنشأة غير موجودة" });
    return;
  }

  const analyticsUpdates =
    body.data.eventType === "call"
      ? { callClicks: sql`${restaurantAnalyticsTable.callClicks} + 1` }
      : body.data.eventType === "location"
      ? { locationClicks: sql`${restaurantAnalyticsTable.locationClicks} + 1` }
      : body.data.eventType === "view"
      ? { visitClicks: sql`${restaurantAnalyticsTable.visitClicks} + 1` }
      : { shareClicks: sql`${restaurantAnalyticsTable.shareClicks} + 1` };

  const dailyUpdates =
    body.data.eventType === "call"
      ? { callClicks: sql`COALESCE(${restaurantAnalyticsDailyTable.callClicks}, 0) + 1` }
      : body.data.eventType === "location"
      ? { locationClicks: sql`COALESCE(${restaurantAnalyticsDailyTable.locationClicks}, 0) + 1` }
      : body.data.eventType === "view"
      ? { visitClicks: sql`COALESCE(${restaurantAnalyticsDailyTable.visitClicks}, 0) + 1` }
      : { shareClicks: sql`COALESCE(${restaurantAnalyticsDailyTable.shareClicks}, 0) + 1` };

  const today = new Date().toISOString().slice(0, 10);

  await Promise.all([
    db.update(restaurantAnalyticsTable).set(analyticsUpdates).where(eq(restaurantAnalyticsTable.restaurantId, params.data.restaurantId)),
    // Atomic upsert: insert row with count=1 on first event of the day; on conflict increment only the relevant column
    db.insert(restaurantAnalyticsDailyTable)
      .values({ restaurantId: params.data.restaurantId, day: today, visitClicks: body.data.eventType === "view" ? 1 : 0, callClicks: body.data.eventType === "call" ? 1 : 0, locationClicks: body.data.eventType === "location" ? 1 : 0, shareClicks: body.data.eventType === "share" ? 1 : 0 })
      .onConflictDoUpdate({
        target: [restaurantAnalyticsDailyTable.restaurantId, restaurantAnalyticsDailyTable.day],
        set: dailyUpdates,
      }),
  ]);

  const [analytics] = await db.select().from(restaurantAnalyticsTable).where(eq(restaurantAnalyticsTable.restaurantId, params.data.restaurantId));
  res.status(201).json({ visitClicks: analytics.visitClicks, callClicks: analytics.callClicks, locationClicks: analytics.locationClicks, shareClicks: analytics.shareClicks });
});

export default router;
