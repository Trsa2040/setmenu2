import { subscriptionPlan } from "../lib/usage-billing";
import { priorityRankSql } from "../lib/ad-placements";
import { Router, type IRouter } from "express";
import { and, asc, count, desc, eq, ilike, inArray, isNull, sql, gte } from "drizzle-orm";
import bcrypt from "bcrypt";
import { MENU_TEXT_LIMITS, PACKAGE_TEXT_LIMITS, parseOptionalMenuText } from "../lib/menuTranslations";
import { requiredPackageFieldsError } from "../lib/branchSetup";
import {
  adsTable,
  adminAccountsTable,
  branchMessagesTable,
  citiesTable,
  db,
  mealPackagesTable,
  menuItemsTable,
  ownerAccountsTable,
  ownerToAdminMessagesTable,
  restaurantAnalyticsTable,
  restaurantAnalyticsDailyTable,
  restaurantImagesTable,
  restaurantsTable,
  visitorRestaurantRatingsTable,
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
import { allowRequest, ipKey } from "../lib/ipRateLimiter";
import { isLocked, isCountExceeded, recordEvent, recordFailure, reset } from "../lib/loginRateLimiter";
import { logAudit } from "../lib/adminAuditLog";
import { isAllowedImageUrl, isManagedPrivateObjectPath } from "../lib/uploadValidation";
import { parseBranchTranslations } from "../lib/branchTranslations";
import { validatePriceCurrency } from "../lib/priceCurrency";
import { publicationStartedSql } from "../lib/venue-publication";
import { businessDate } from "../lib/billing-calendar";
import { isPopulatedPublicPackage } from "../lib/publicPackages";

const ownerOnly = requireOwner();

// Module-level sliding-window counter for public restaurant detail views (prevent ID enumeration)
const _detailRateStore = new Map<string, { count: number; windowStart: number }>();
const DETAIL_RATE_MAX = 200;
const DETAIL_RATE_WINDOW_MS = 15 * 60 * 1000;

// Module-level IP+restaurant rating dedup store (persists for the process lifetime; keyed by `ip:restaurantId`)
const _ratingIpStore = new Map<string, true>();
const RATING_IP_STORE_MAX = 500_000; // prune if it grows too large

const router: IRouter = Router();

type RestaurantRow = typeof restaurantsTable.$inferSelect;

async function buildRestaurantDetails(restaurants: RestaurantRow[], { includeInactivePackages = false } = {}) {
  const ids = restaurants.map((restaurant) => restaurant.id);
  if (ids.length === 0) {
    return [];
  }

  const uniqueCityIds = [...new Set(restaurants.map((r) => r.cityId))];
  const todayStr = businessDate();
  const [packages, images, coverImages, menuItems, analyticsRows, cities, activeAds] = await Promise.all([
    db.select().from(mealPackagesTable).where(inArray(mealPackagesTable.restaurantId, ids)).orderBy(asc(mealPackagesTable.id)),
    // Fetch full gallery only for single-restaurant detail view; for list view fetch only the first venue image per restaurant
    ids.length === 1
      ? db.select().from(restaurantImagesTable).where(inArray(restaurantImagesTable.restaurantId, ids)).orderBy(asc(restaurantImagesTable.sortOrder))
      : Promise.resolve([] as (typeof restaurantImagesTable.$inferSelect)[]),
    // For list view: fetch first venue image per restaurant (cover photo)
    ids.length > 1
      ? db.select({
          restaurantId: restaurantImagesTable.restaurantId,
          url: restaurantImagesTable.url,
          sortOrder: restaurantImagesTable.sortOrder,
        })
        .from(restaurantImagesTable)
        .where(and(inArray(restaurantImagesTable.restaurantId, ids), eq(restaurantImagesTable.imageType, "venue")))
        .orderBy(asc(restaurantImagesTable.sortOrder))
      : Promise.resolve([] as { restaurantId: number; url: string; sortOrder: number }[]),
    // Fetch menu items only for single-restaurant detail view
    ids.length === 1
      ? db.select().from(menuItemsTable).where(inArray(menuItemsTable.restaurantId, ids)).orderBy(asc(menuItemsTable.sortOrder)).limit(300)
      : Promise.resolve([] as (typeof menuItemsTable.$inferSelect)[]),
    db.select().from(restaurantAnalyticsTable).where(inArray(restaurantAnalyticsTable.restaurantId, ids)),
    db.select({ id: citiesTable.id, nameAr: citiesTable.nameAr, nameEn: citiesTable.nameEn }).from(citiesTable).where(inArray(citiesTable.id, uniqueCityIds)),
    // Active ads for single-restaurant detail view only
    ids.length === 1
      ? db.select().from(adsTable).where(and(eq(adsTable.placement, "page"), eq(adsTable.restaurantId, ids[0]), eq(adsTable.status, "active"), eq(adsTable.isActive, true), sql`${adsTable.startDate} <= ${todayStr}`, sql`${adsTable.endDate} >= ${todayStr}`)).orderBy(desc(adsTable.createdAt)).limit(20)
      : Promise.resolve([] as (typeof adsTable.$inferSelect)[]),
  ]);

  const cityMap = new Map(cities.map((c) => [c.id, { nameAr: c.nameAr, nameEn: c.nameEn }]));
  // Build cover-image map: first venue image per restaurant for list mode
  const coverImageMap = new Map<number, string>();
  for (const img of coverImages) {
    if (!coverImageMap.has(img.restaurantId)) coverImageMap.set(img.restaurantId, img.url);
  }

  return restaurants.map((restaurant) => ({
    id: restaurant.id,
    cityId: restaurant.cityId,
    cityNameAr: cityMap.get(restaurant.cityId)?.nameAr ?? "",
    cityNameEn: restaurant.cityEn?.trim() || cityMap.get(restaurant.cityId)?.nameEn || "",
    cityEn: restaurant.cityEn ?? null,
    kind: restaurant.kind,
    cuisineType: restaurant.cuisineType,
    name: restaurant.name,
    nameEn: restaurant.nameEn ?? null,
    summaryEn: restaurant.summaryEn ?? null,
    cuisineTypeEn: restaurant.cuisineTypeEn ?? null,
    logoUrl: restaurant.logoUrl,
    summary: restaurant.summary,
    phone: restaurant.phone,
    email: restaurant.email ?? null,
    googleMapsUrl: restaurant.googleMapsUrl,
    latitude: restaurant.latitude,
    longitude: restaurant.longitude,
    rating: restaurant.rating,
    ratingCount: restaurant.ratingCount,
    // Cover image: in detail view (single), derive from full gallery; in list view, from coverImageMap
    coverImageUrl: ids.length === 1
      ? (images.find((i) => i.restaurantId === restaurant.id && i.imageType === "venue")?.url ?? null)
      : (coverImageMap.get(restaurant.id) ?? null),
    requiresReApproval: restaurant.requiresReApproval ?? false,
    rejectionReason: restaurant.rejectionReason,
    // Admin/owner-only fields — included for full detail; stripped from public responses by the caller.
    shopLicenseImageUrl: restaurant.shopLicenseImageUrl,
    agreementFileUrl: restaurant.agreementFileUrl,
    commercialRegImageUrl: restaurant.commercialRegImageUrl,
    commercialRegNumber: restaurant.commercialRegNumber,
    commercialRegName: restaurant.commercialRegName,
    // Visibility fields — included so the detail-view can perform its own check;
    // stripped from the public LIST response by the Zod parse at the call site.
    approvalStatus: restaurant.approvalStatus,
    startDate: restaurant.startDate,
    subscriptionStatus: restaurant.subscriptionStatus,
    subscriptionEndsAt: restaurant.subscriptionEndsAt,
    packages: packages.filter((item) => item.restaurantId === restaurant.id && (includeInactivePackages || isPopulatedPublicPackage(item))),
    venueGallery: images.filter((item) => item.restaurantId === restaurant.id && item.imageType === "venue").map(({ imageType, restaurantId, ...image }) => image),
    menuGallery: images.filter((item) => item.restaurantId === restaurant.id && item.imageType === "menu").map(({ imageType, restaurantId, ...image }) => image),
    menuItems: menuItems.filter((item) => item.restaurantId === restaurant.id),
    // Only include analytics for single-restaurant detail view (not public list)
    ...(ids.length === 1 ? { analytics: analyticsRows.find((item) => item.restaurantId === restaurant.id) ?? { visitClicks: 0, callClicks: 0, locationClicks: 0, shareClicks: 0 } } : {}),
    // Advertising costs are private billing values, not visitor-facing offer prices.
    ...(ids.length === 1 ? { ads: activeAds.map(({ price: _advertisingCost, ...a }) => {
      const toD = (v: unknown) => (v as Date | null)?.toISOString?.().slice(0, 10) ?? String(v);
      const toI = (v: unknown) => (v as Date | null)?.toISOString?.() ?? String(v);
      return { ...a, startDate: toD(a.startDate), endDate: toD(a.endDate), createdAt: toI(a.createdAt), updatedAt: toI(a.updatedAt) };
    }) } : {}),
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
    // Public-facing: hide restaurants belonging to deactivated owners or inactive cities; allow admin-created (ownerAccountId IS NULL)
    rows = await db.select({ restaurant: restaurantsTable }).from(restaurantsTable)
      .leftJoin(ownerAccountsTable, eq(restaurantsTable.ownerAccountId, ownerAccountsTable.id))
      .where(and(
        eq(restaurantsTable.id, id),
        isNull(restaurantsTable.deletedAt),
        sql`(${ownerAccountsTable.id} IS NULL OR ${ownerAccountsTable.isActive} = true)`,
        sql`(${restaurantsTable.cityId} IS NULL OR EXISTS (SELECT 1 FROM set_menu_cities c WHERE c.id = ${restaurantsTable.cityId} AND c.is_active = true))`,
      ));
  }
  const restaurant = rows[0]?.restaurant;
  if (!restaurant) {
    return undefined;
  }
  const [detail] = await buildRestaurantDetails([restaurant], options);
  return detail;
}

/* ── Cities that have at least one active/approved restaurant ── */
router.get("/restaurants/cities", async (req, res): Promise<void> => {
  const cityIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("pub_cities", cityIp), 60, 60 * 1000)) {
    res.status(429).json({ error: "طلبات كثيرة جداً" }); return;
  }
  const rows = await db
    .select({ cityId: citiesTable.id, cityNameAr: citiesTable.nameAr, cityNameEn: citiesTable.nameEn, restaurantCount: count(restaurantsTable.id) })
    .from(restaurantsTable)
    .innerJoin(citiesTable, eq(citiesTable.id, restaurantsTable.cityId))
    .leftJoin(ownerAccountsTable, eq(restaurantsTable.ownerAccountId, ownerAccountsTable.id))
    .where(and(
      eq(restaurantsTable.approvalStatus, "approved"),
      publicationStartedSql(),
      eq(restaurantsTable.subscriptionStatus, "active"),
      isNull(restaurantsTable.deletedAt),
      sql`(${ownerAccountsTable.id} IS NULL OR ${ownerAccountsTable.isActive} = true)`,
      eq(citiesTable.isActive, true as unknown as boolean),
      sql`${restaurantsTable.subscriptionEndsAt}::date >= ${businessDate()}::date`,
    ))
    .groupBy(citiesTable.id, citiesTable.nameAr, citiesTable.nameEn)
    .orderBy(asc(citiesTable.nameAr));
  res.json(rows.map((r) => ({ cityId: r.cityId, cityNameAr: r.cityNameAr, cityNameEn: r.cityNameEn ?? "", restaurantCount: Number(r.restaurantCount) })));
});

router.get("/cuisine-types", async (req, res): Promise<void> => {
  const ctIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("pub_cuisine_types", ctIp), 60, 60 * 1000)) {
    res.status(429).json({ error: "طلبات كثيرة جداً" }); return;
  }
  const rows = await db
    .selectDistinct({ cuisineType: restaurantsTable.cuisineType })
    .from(restaurantsTable)
    .leftJoin(ownerAccountsTable, eq(restaurantsTable.ownerAccountId, ownerAccountsTable.id))
    .where(and(eq(restaurantsTable.approvalStatus, "approved"), publicationStartedSql(), eq(restaurantsTable.subscriptionStatus, "active"), isNull(restaurantsTable.deletedAt), sql`(${ownerAccountsTable.id} IS NULL OR ${ownerAccountsTable.isActive} = true)`, sql`${restaurantsTable.subscriptionEndsAt}::date >= ${businessDate()}::date`, sql`${restaurantsTable.cuisineType} IS NOT NULL AND ${restaurantsTable.cuisineType} != ''`, sql`(${restaurantsTable.cityId} IS NULL OR EXISTS (SELECT 1 FROM set_menu_cities c WHERE c.id = ${restaurantsTable.cityId} AND c.is_active = true))`))
    .orderBy(asc(restaurantsTable.cuisineType));
  res.json(rows.map((r) => r.cuisineType).filter(Boolean));
});

router.get("/restaurants", async (req, res): Promise<void> => {
  const listIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("pub_restaurants", listIp), 120, 60 * 1000)) {
    res.status(429).json({ error: "طلبات كثيرة جداً" }); return;
  }
  await ensureSetMenuSeeded();
  const parsed = ListRestaurantsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  // Allow restaurants without an owner (ownerAccountId IS NULL) — they are admin-created and always visible
  // Only show restaurants in active cities
  const filters = [eq(restaurantsTable.approvalStatus, "approved"), eq(restaurantsTable.subscriptionStatus, "active"), isNull(restaurantsTable.deletedAt), sql`(${ownerAccountsTable.id} IS NULL OR ${ownerAccountsTable.isActive} = true)`, sql`${restaurantsTable.subscriptionEndsAt}::date >= ${businessDate()}::date`, sql`(${restaurantsTable.cityId} IS NULL OR EXISTS (SELECT 1 FROM set_menu_cities c WHERE c.id = ${restaurantsTable.cityId} AND c.is_active = true))`];
  filters.push(publicationStartedSql());
  if (parsed.data.countryId !== undefined) {
    filters.push(sql`EXISTS (SELECT 1 FROM set_menu_cities c WHERE c.id = ${restaurantsTable.cityId} AND c.country_id = ${parsed.data.countryId})`);
  }
  if (parsed.data.cityId !== undefined) {
    filters.push(eq(restaurantsTable.cityId, parsed.data.cityId));
  }
  if (parsed.data.search) {
    const searchTruncated = parsed.data.search.slice(0, 100); // max 100 chars to limit ILIKE pattern work
    const escapedQ = searchTruncated.replace(/[%_\\]/g, "\\$&");
    const q = `%${escapedQ}%`;
    filters.push(sql`(${restaurantsTable.name} ilike ${q} ESCAPE '\\' OR ${restaurantsTable.summary} ilike ${q} ESCAPE '\\' OR ${restaurantsTable.cuisineType} ilike ${q} ESCAPE '\\')`);
  }
  if (parsed.data.kind) {
    filters.push(eq(restaurantsTable.kind, parsed.data.kind));
  }
  if (parsed.data.cuisineType) {
    // Support comma-separated multi-value: cuisineType=saudi,turkish → OR match
    const cuisineValues = parsed.data.cuisineType.split(",").map((v) => v.trim()).filter(Boolean);
    if (cuisineValues.length === 1) {
      filters.push(ilike(restaurantsTable.cuisineType, cuisineValues[0]));
    } else if (cuisineValues.length > 1) {
      filters.push(sql`${restaurantsTable.cuisineType} ILIKE ANY (ARRAY[${sql.join(cuisineValues.map((v) => sql`${v}`), sql`, `)}])`);
    }
  }
  if (parsed.data.minRating !== undefined) {
    filters.push(sql`CAST(${restaurantsTable.rating} AS NUMERIC) >= ${parsed.data.minRating}`);
  }
  if (parsed.data.maxRating !== undefined) {
    filters.push(sql`CAST(${restaurantsTable.rating} AS NUMERIC) <= ${parsed.data.maxRating}`);
  }
  if (parsed.data.mealType) {
    filters.push(sql`EXISTS (SELECT 1 FROM ${mealPackagesTable} mp
      WHERE mp.restaurant_id = ${restaurantsTable.id} AND mp.meal_type = ${parsed.data.mealType}
      AND mp.is_active = true AND mp.price > 0 AND btrim(mp.image_url) <> ''
      AND (btrim(mp.title) <> '' OR btrim(coalesce(mp.title_en, '')) <> ''))`);
  }

  const rawLimit = parseInt(String(parsed.data.limit ?? "200"), 10);
  const rawOffset = parseInt(String(parsed.data.offset ?? "0"), 10);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 500) : 200;
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;

  // Sort options: popular (default), rating, newest
  const sortParam = typeof req.query.sort === "string" ? req.query.sort.trim() : "popular";
  const orderClause =
    sortParam === "rating"  ? [sql`${restaurantsTable.rating}::numeric DESC NULLS LAST`, sql`${restaurantsTable.ratingCount} DESC NULLS LAST`, asc(restaurantsTable.name), asc(restaurantsTable.id)] :
    sortParam === "newest"  ? [desc(restaurantsTable.createdAt), asc(restaurantsTable.id)] :
    sortParam === "name"    ? [asc(restaurantsTable.name), asc(restaurantsTable.id)] :
    /* popular (default) */ [sql`${restaurantsTable.ratingCount} DESC NULLS LAST`, sql`${restaurantsTable.rating}::numeric DESC NULLS LAST`, asc(restaurantsTable.name), asc(restaurantsTable.id)];

  const [restaurants, [{ total }]] = await Promise.all([
    db.select({ restaurant: restaurantsTable }).from(restaurantsTable)
      .leftJoin(ownerAccountsTable, eq(restaurantsTable.ownerAccountId, ownerAccountsTable.id))
      .where(and(...filters)).orderBy(priorityRankSql(businessDate()), ...orderClause).limit(limit).offset(offset)
      .then((rows) => rows.map((r) => r.restaurant)),
    db.select({ total: count() }).from(restaurantsTable)
      .leftJoin(ownerAccountsTable, eq(restaurantsTable.ownerAccountId, ownerAccountsTable.id))
      .where(and(...filters)),
  ]);
  const details = await buildRestaurantDetails(restaurants);
  // Strip internal visibility fields from the public list response
  const publicDetails = details.map(({ approvalStatus: _a, subscriptionStatus: _s, subscriptionEndsAt: _e, requiresReApproval: _r, rejectionReason: _rj, agreementFileUrl: _af, shopLicenseImageUrl: _sl, commercialRegImageUrl: _ci, commercialRegNumber: _cn, commercialRegName: _cm, ...pub }) => pub);
  res.setHeader("X-Total-Count", total);
  res.setHeader("X-Limit", limit);
  res.setHeader("X-Offset", offset);
  res.setHeader("Cache-Control", "public, no-cache");
  res.json(ListRestaurantsResponse.parse(publicDetails));
});

router.post("/restaurants", async (req, res): Promise<void> => {
  // Rate-limit registrations by IP to prevent spam / account farming
  const ip = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  const rlKey = `restaurant_register:${ip}`;
  // Hard cap: 3 successful registrations per IP per hour
  const rlSuccessKey = `restaurant_register_ok:${ip}`;
  if (isLocked(rlKey)) {
    res.status(429).json({ error: "محاولات تسجيل كثيرة جداً. يرجى المحاولة لاحقاً" });
    return;
  }
  if (isCountExceeded(rlSuccessKey, 3, 60 * 60 * 1000)) {
    res.status(429).json({ error: "تم تجاوز الحد المسموح به من التسجيلات (3 في الساعة). يرجى المحاولة لاحقاً." });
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
  if (!isManagedPrivateObjectPath(body.data.commercialRegImageUrl)) {
    fail400("يجب رفع صورة السجل التجاري عبر المنصة"); return;
  }
  if (body.data.shopLicenseImageUrl && body.data.shopLicenseImageUrl.length > 1000) {
    fail400("رابط صورة رخصة المحل طويل جداً"); return;
  }
  if (body.data.shopLicenseImageUrl && !isManagedPrivateObjectPath(body.data.shopLicenseImageUrl)) {
    fail400("يجب رفع صورة رخصة المحل عبر المنصة"); return;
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

  // Validate cityId exists and is active
  const [cityRow] = await db.select({ id: citiesTable.id, isActive: citiesTable.isActive }).from(citiesTable).where(eq(citiesTable.id, body.data.cityId)).limit(1);
  if (!cityRow) { fail400("المدينة المحددة غير موجودة"); return; }
  if (!cityRow.isActive) { fail400("المدينة المحددة غير متاحة للتسجيل حالياً"); return; }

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
    // Check for duplicate restaurant name
    const [existingName] = await tx
      .select({ id: restaurantsTable.id })
      .from(restaurantsTable)
      .where(and(eq(restaurantsTable.name, body.data.name), isNull(restaurantsTable.deletedAt)))
      .limit(1);
    if (existingName) {
      throw Object.assign(new Error("duplicate_name"), { status: 409 });
    }

    // Check for duplicate restaurant email before proceeding
    const [existingRestaurant] = await tx
      .select({ id: restaurantsTable.id })
      .from(restaurantsTable)
      .where(and(eq(restaurantsTable.email, regEmail), isNull(restaurantsTable.deletedAt)))
      .limit(1);
    if (existingRestaurant) {
      throw Object.assign(new Error("duplicate_email"), { status: 409 });
    }

    // Check for duplicate phone number
    if (regPhone) {
      const [existingPhone] = await tx
        .select({ id: restaurantsTable.id })
        .from(restaurantsTable)
        .where(and(eq(restaurantsTable.phone, regPhone), isNull(restaurantsTable.deletedAt)))
        .limit(1);
      if (existingPhone) {
        throw Object.assign(new Error("duplicate_phone"), { status: 409 });
      }
    }

    // Reject if any restaurant (including soft-deleted) already holds this CR number.
    // The DB unique constraint is unconditional, so even a deleted record blocks reuse.
    const [existingCR] = await tx
      .select({ id: restaurantsTable.id })
      .from(restaurantsTable)
      .where(eq(restaurantsTable.commercialRegNumber, crNumber))
      .limit(1);
    if (existingCR) {
      throw Object.assign(new Error("duplicate_cr"), { status: 409 });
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
      // Enforce max 10 branches per owner
      const [{ branchCount }] = await tx
        .select({ branchCount: count() })
        .from(restaurantsTable)
        .where(and(eq(restaurantsTable.ownerAccountId, ownerAccountId), isNull(restaurantsTable.deletedAt)));
      if (branchCount >= 10) {
        throw Object.assign(new Error("max_branches_exceeded"), { status: 409 });
      }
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
      subscriptionStatus: "expired",
      subscriptionEndsAt: endsAt.toISOString().slice(0, 10),
    }).returning();

    await tx.insert(restaurantAnalyticsTable).values({ restaurantId: restaurant.id });

    // The approval workflow sends the owner notification after review.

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
    if (e?.message === "duplicate_name") {
      res.status(409).json({ error: "هذا الاسم مستخدم من قِبل منشأة أخرى" });
      return;
    }
    if (e?.message === "duplicate_email") {
      res.status(409).json({ error: "البريد الإلكتروني مسجّل مسبقاً" });
      return;
    }
    if (e?.message === "duplicate_phone") {
      res.status(409).json({ error: "رقم الهاتف مستخدم من قِبَل منشأة أخرى" });
      return;
    }
    if (e?.message === "max_branches_exceeded") {
      res.status(409).json({ error: "لا يمكن إضافة أكثر من 10 فروع لحساب واحد" });
      return;
    }
    // Catch DB-level unique constraint violations (e.g. duplicate commercial reg number)
    if (e?.code === "23505") {
      if ((e as NodeJS.ErrnoException & { message?: string })?.message === "duplicate_cr") {
      res.status(409).json({ error: "رقم السجل التجاري مسجل مسبقاً" });
      return;
    }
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

  // Track successful registrations per IP: max 3 per hour
  recordEvent(rlSuccessKey, 60 * 60 * 1000);
  reset(rlKey); // clear failure counter on success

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

  // IP-based sliding-window rate limit: max 200 detail views per IP per 15-min window
  {
    const ip = req.ip ?? "anon";
    const now = Date.now();
    let bkt = _detailRateStore.get(ip);
    if (!bkt || now - bkt.windowStart > DETAIL_RATE_WINDOW_MS) { bkt = { count: 0, windowStart: now }; }
    bkt.count += 1;
    _detailRateStore.set(ip, bkt);
    if (bkt.count > DETAIL_RATE_MAX) {
      res.status(429).json({ error: "طلبات كثيرة جداً، يرجى المحاولة لاحقاً" }); return;
    }
  }

  let isAdminSession = false;
  if (req.session.adminAccountId !== undefined) {
    const [activeAdmin] = await db.select({ id: adminAccountsTable.id })
      .from(adminAccountsTable)
      .where(and(
        eq(adminAccountsTable.id, req.session.adminAccountId),
        eq(adminAccountsTable.isActive, true),
      ))
      .limit(1);
    isAdminSession = Boolean(activeAdmin);
  }

  // Determine if the requesting owner actually owns this specific restaurant
  // (must be checked before bypassing visibility filters)
  let isOwner = false;
  if (req.session.ownerAccountId !== undefined) {
    const [ownerCheck] = await db
      .select({ id: restaurantsTable.id })
      .from(restaurantsTable)
      .innerJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
      .where(and(
        eq(restaurantsTable.id, parsed.data.restaurantId),
        eq(restaurantsTable.ownerAccountId, req.session.ownerAccountId),
        eq(ownerAccountsTable.isActive, true),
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
  // Owners can see their own approved restaurant regardless of subscription status (they need access to manage it).
  // Admins can see all.
  const today = businessDate();
  const subscriptionCurrent = !!detail.subscriptionEndsAt && detail.subscriptionEndsAt.slice(0, 10) >= today;
  const publicationStarted = !detail.startDate || detail.startDate <= today;
  const isVisible = detail.approvalStatus === "approved" && detail.subscriptionStatus === "active" && subscriptionCurrent && publicationStarted;
  const isAdmin = isAdminSession;
  // Owners bypass subscription checks but still require approvalStatus !== rejected/hidden
  const ownerCanView = isOwner && detail.approvalStatus !== "rejected" && detail.approvalStatus !== "hidden";

  if (!isVisible && !ownerCanView && !isAdmin) {
    res.status(404).json({ error: "Restaurant not found" });
    return;
  }

  // Strip internal/sensitive fields based on auth context:
  // - Public visitors: strip everything except core display fields
  // - Owners: strip adminNotes (internal admin content) but keep subscription fields
  // - Admins: full data
  const responseData = isAdmin
    ? detail
    : isOwner
      ? (() => {
          const { adminNotes: _an, ...ownerView } = detail as typeof detail & { adminNotes?: unknown };
          return ownerView;
        })()
      : (() => {
          const { rejectionReason: _rj, agreementFileUrl: _af, commercialRegImageUrl: _ci, shopLicenseImageUrl: _sl, commercialRegNumber: _cn, commercialRegName: _cm, subscriptionEndsAt: _sea, subscriptionStatus: _ss, adminNotes: _an, approvalStatus: _as, analytics: _analytics, ...pub } = detail as typeof detail & { rejectionReason?: unknown; shopLicenseImageUrl?: unknown; commercialRegImageUrl?: unknown; commercialRegNumber?: unknown; commercialRegName?: unknown; subscriptionEndsAt?: unknown; subscriptionStatus?: unknown; adminNotes?: unknown; approvalStatus?: unknown; analytics?: unknown };
          return pub;
        })();

  res.setHeader("Vary", "Cookie");
  res.setHeader(
    "Cache-Control",
    isAdmin || isOwner
      ? "private, no-store"
      : "public, no-cache",
  );
  res.json(GetRestaurantResponse.parse(responseData));
});

router.patch("/restaurants/:restaurantId/profile", ownerOnly, async (req, res): Promise<void> => {
  const profIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_profile", profIp), 30, 60 * 1000)) {
    res.status(429).json({ error: "طلبات كثيرة جداً" }); return;
  }
  const params = UpdateRestaurantProfileParams.safeParse(req.params);
  const body = UpdateRestaurantProfileBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message ?? "Invalid body" : params.error.message });
    return;
  }

  // Normalize email if provided
  const rawEmail = typeof (req.body as Record<string, unknown>).email === "string"
    ? ((req.body as Record<string, unknown>).email as string).trim().toLowerCase()
    : undefined;

  // Trim string fields before persisting
  const sanitized = {
    ...body.data,
    ...(body.data.name          != null ? { name:          body.data.name.trim()          } : {}),
    ...(body.data.summary       != null ? { summary:       body.data.summary.trim()       } : {}),
    ...(body.data.phone         != null ? { phone:         body.data.phone.trim()         } : {}),
    ...(body.data.googleMapsUrl != null ? { googleMapsUrl: body.data.googleMapsUrl.trim() } : {}),
    ...(body.data.logoUrl       != null ? { logoUrl:       body.data.logoUrl.trim()       } : {}),
    ...(body.data.cuisineType   != null ? { cuisineType:   body.data.cuisineType.trim() || null } : {}),
  };
  const translations = parseBranchTranslations(req.body as Record<string, unknown>);
  if (translations.error) { res.status(400).json({ error: translations.error }); return; }
  Object.assign(sanitized, translations.data);

  // Max-length guards
  if (sanitized.name != null && sanitized.name.length === 0) {
    res.status(400).json({ error: "اسم المنشأة لا يمكن أن يكون فارغاً" }); return;
  }
  if (sanitized.name && sanitized.name.length > 100) {
    res.status(400).json({ error: "اسم المنشأة لا يتجاوز 100 حرف" }); return;
  }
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
  if (sanitized.logoUrl && !isAllowedImageUrl(sanitized.logoUrl)) {
    res.status(400).json({ error: "رابط الشعار غير صالح" }); return;
  }
  // Validate Google Maps URL — must be a known Google Maps domain AND not contain a suspicious path component
  if (sanitized.googleMapsUrl) {
    let gmUrl: URL | null = null;
    try { gmUrl = new URL(sanitized.googleMapsUrl); } catch { /* invalid URL handled below */ }
    const allowedHosts = ["maps.google.com", "goo.gl", "maps.app.goo.gl", "www.google.com"];
    if (!gmUrl || !allowedHosts.includes(gmUrl.hostname) || (gmUrl.hostname === "www.google.com" && !gmUrl.pathname.startsWith("/maps"))) {
      res.status(400).json({ error: "رابط الخريطة يجب أن يكون من Google Maps (maps.google.com أو goo.gl/maps)" }); return;
    }
  }
  // Validate phone format if provided
  if (sanitized.phone && !/^(05\d{8}|\+9665\d{8})$/.test(sanitized.phone)) {
    res.status(400).json({ error: "رقم الجوال يجب أن يكون بصيغة سعودية صحيحة (05XXXXXXXX)" }); return;
  }
  // Validate latitude/longitude ranges if provided (cast from request body directly)
  const rawLat = (req.body as Record<string, unknown>).latitude;
  const rawLon = (req.body as Record<string, unknown>).longitude;
  if (rawLat != null) {
    const lat = typeof rawLat === "number" ? rawLat : parseFloat(String(rawLat));
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) { res.status(400).json({ error: "خط العرض يجب أن يكون بين -90 و 90" }); return; }
    (sanitized as Record<string, unknown>).latitude = String(lat);
  }
  if (rawLon != null) {
    const lon = typeof rawLon === "number" ? rawLon : parseFloat(String(rawLon));
    if (!Number.isFinite(lon) || lon < -180 || lon > 180) { res.status(400).json({ error: "خط الطول يجب أن يكون بين -180 و 180" }); return; }
    (sanitized as Record<string, unknown>).longitude = String(lon);
  }
  const [existing] = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name, nameEn: restaurantsTable.nameEn, cuisineTypeEn: restaurantsTable.cuisineTypeEn, kind: restaurantsTable.kind, email: restaurantsTable.email, phone: restaurantsTable.phone, logoUrl: restaurantsTable.logoUrl, googleMapsUrl: restaurantsTable.googleMapsUrl, latitude: restaurantsTable.latitude, longitude: restaurantsTable.longitude, cuisineType: restaurantsTable.cuisineType, approvalStatus: restaurantsTable.approvalStatus, commercialRegNumber: restaurantsTable.commercialRegNumber })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, params.data.restaurantId), isNull(restaurantsTable.deletedAt)))
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: "المنشأة غير موجودة" });
    return;
  }

  // Enforce phone uniqueness (after existing is fetched)
  if (sanitized.phone && sanitized.phone !== existing.phone) {
    const [phoneConflictProfile] = await db.select({ id: restaurantsTable.id }).from(restaurantsTable)
      .where(and(eq(restaurantsTable.phone, sanitized.phone), isNull(restaurantsTable.deletedAt), sql`${restaurantsTable.id} != ${params.data.restaurantId}`))
      .limit(1);
    if (phoneConflictProfile) { res.status(409).json({ error: "رقم الهاتف مستخدم من قِبَل منشأة أخرى" }); return; }
  }

  // Handle name update: trim, validate, check uniqueness (case-insensitive)
  let nameChanged = false;
  if (sanitized.name != null && sanitized.name.toLowerCase() !== (existing.name ?? "").toLowerCase()) {
    const [nameConflict] = await db
      .select({ id: restaurantsTable.id })
      .from(restaurantsTable)
      .where(and(sql`LOWER(TRIM(${restaurantsTable.name})) = LOWER(TRIM(${sanitized.name}))`, isNull(restaurantsTable.deletedAt), sql`${restaurantsTable.id} != ${params.data.restaurantId}`))
      .limit(1);
    if (nameConflict) {
      res.status(409).json({ error: "هذا الاسم مستخدم من قِبل منشأة أخرى" }); return;
    }
    nameChanged = true;
  }

  // Handle email update: normalize, validate format, check uniqueness
  if (rawEmail !== undefined) {
    if (rawEmail.length === 0) {
      res.status(400).json({ error: "البريد الإلكتروني لا يمكن أن يكون فارغاً" }); return;
    }
    if (rawEmail.length > 254) {
      res.status(400).json({ error: "البريد الإلكتروني لا يتجاوز 254 حرفاً" }); return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      res.status(400).json({ error: "البريد الإلكتروني غير صالح" }); return;
    }
    if (rawEmail !== existing.email?.toLowerCase()) {
      const [emailConflict] = await db
        .select({ id: restaurantsTable.id })
        .from(restaurantsTable)
        .where(and(eq(restaurantsTable.email, rawEmail), isNull(restaurantsTable.deletedAt), sql`${restaurantsTable.id} != ${params.data.restaurantId}`))
        .limit(1);
      if (emailConflict) {
        res.status(409).json({ error: "هذا البريد الإلكتروني مستخدم من قِبل منشأة أخرى" }); return;
      }
      (sanitized as Record<string, unknown>).email = rawEmail;
    }
  }

  // Handle commercialRegNumber update: validate + check uniqueness
  const rawCrNumber = typeof (req.body as Record<string, unknown>).commercialRegNumber === "string"
    ? ((req.body as Record<string, unknown>).commercialRegNumber as string).trim()
    : null;
  if (rawCrNumber !== null) {
    if (!/^\d{10}$/.test(rawCrNumber)) {
      res.status(400).json({ error: "رقم السجل التجاري يجب أن يكون 10 أرقام" }); return;
    }
    if (rawCrNumber !== existing.commercialRegNumber) {
      const [crConflict] = await db.select({ id: restaurantsTable.id }).from(restaurantsTable)
        .where(and(eq(restaurantsTable.commercialRegNumber, rawCrNumber), isNull(restaurantsTable.deletedAt)))
        .limit(1);
      if (crConflict && crConflict.id !== params.data.restaurantId) {
        res.status(409).json({ error: "رقم السجل التجاري مسجل مسبقاً" }); return;
      }
      (sanitized as Record<string, unknown>).commercialRegNumber = rawCrNumber;
    }
  }

  // kind update
  const rawKind = (req.body as Record<string, unknown>).kind;
  if (rawKind !== undefined) {
    if (typeof rawKind !== "string" || (rawKind !== "restaurant" && rawKind !== "cafe")) {
      res.status(400).json({ error: "نوع المنشأة يجب أن يكون 'restaurant' أو 'cafe'" }); return;
    }
    (sanitized as Record<string, unknown>).kind = rawKind;
  }

  // Detect changes to significant fields that require re-approval
  const requiresReApproval =
    (sanitized.nameEn !== undefined && sanitized.nameEn !== existing.nameEn) ||
    (sanitized.cuisineTypeEn !== undefined && sanitized.cuisineTypeEn !== existing.cuisineTypeEn) ||
    nameChanged                                                                                               ||
    (rawEmail                != null && rawEmail                !== (existing.email?.toLowerCase() ?? ""))   ||
    (sanitized.phone         != null && sanitized.phone         !== existing.phone)                          ||
    (sanitized.logoUrl       != null && sanitized.logoUrl       !== (existing.logoUrl ?? ""))                ||
    (sanitized.googleMapsUrl != null && sanitized.googleMapsUrl !== existing.googleMapsUrl)                 ||
    (rawLat                  != null && String(rawLat)          !== String(existing.latitude  ?? ""))        ||
    (rawLon                  != null && String(rawLon)          !== String(existing.longitude ?? ""))        ||
    (sanitized.cuisineType   != null && sanitized.cuisineType   !== (existing.cuisineType ?? null))          ||
    (typeof rawKind === "string" && (rawKind === "restaurant" || rawKind === "cafe") && rawKind !== existing.kind) ||
    (rawCrNumber             != null && rawCrNumber             !== existing.commercialRegNumber);

  const finalUpdate: Record<string, unknown> = { ...sanitized, updatedAt: new Date() };
  if (requiresReApproval) {
    finalUpdate.requiresReApproval = true;
    // Only demote to pending when currently approved or hidden (not already pending/draft)
    if (existing.approvalStatus === "approved" || existing.approvalStatus === "hidden") {
      finalUpdate.approvalStatus = "pending";
    }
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
        subject: "⏳ تعديلاتك قيد المراجعة | Your edits are under review",
        body: "قمت بتحديث بيانات تشغيلية مهمة في ملف المنشأة (مثل رقم الجوال أو موقع الخريطة أو نوع المطبخ أو رقم السجل التجاري). لذلك تم إعادة ملفك إلى حالة «قيد المراجعة» لمراجعة التعديلات من قِبل فريق سيت منيو.\n\nسيتم إشعارك فور اتخاذ القرار. شكراً لتفهّمك.\n\n---\n\nYou updated key operational details in your venue profile (such as phone number, map location, cuisine type, or commercial registration). Your profile has been set to under review by the Set Menu team.\n\nWe will notify you once a decision is made. Thank you for your understanding.",
        isRead: false,
      }),
    );
    // Also notify admin so the re-review request appears in their inbox
    postTasks.push(
      db.insert(ownerToAdminMessagesTable).values({
        restaurantId: params.data.restaurantId,
        subject: `🔄 طلب إعادة مراجعة — ${existing.name ?? `#${params.data.restaurantId}`}`,
        body: `قامت المنشأة «${existing.name ?? `#${params.data.restaurantId}`}» بتحديث بيانات تشغيلية جوهرية (رقم الجوال أو الموقع أو نوع المطبخ أو رقم السجل التجاري) وتحتاج إلى إعادة الموافقة عليها.\n\nيرجى مراجعة الملف واتخاذ الإجراء المناسب.`,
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
  const urls = images.map((i) => i.url);
  if (new Set(urls).size !== urls.length) {
    res?.status(400).json({ error: "لا يمكن تكرار نفس رابط الصورة في القائمة" });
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
  const galleryIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_gallery", galleryIp), 20, 60 * 1000)) {
    res.status(429).json({ error: "طلبات كثيرة جداً" }); return;
  }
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
  if (body.data.images.some((img) => !isAllowedImageUrl(img.url))) {
    res.status(400).json({ error: "أحد روابط الصور غير صالح" });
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
  const mgIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_menu_gallery", mgIp), 20, 60 * 1000)) {
    res.status(429).json({ error: "طلبات كثيرة جداً" }); return;
  }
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
  if (body.data.images.some((img) => !isAllowedImageUrl(img.url))) {
    res.status(400).json({ error: "أحد روابط الصور غير صالح" });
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
  const pkgIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_packages", pkgIp), 30, 60 * 1000)) {
    res.status(429).json({ error: "طلبات كثيرة جداً" }); return;
  }
  const restaurantId = Number(req.params.restaurantId);
  if (isNaN(restaurantId)) { res.status(400).json({ error: "Invalid restaurantId" }); return; }
  const body = CreateMealPackageBody.safeParse(req.body);
  if (!body.success) { res.status(400).json({ error: body.error.message }); return; }

  const pkgTitle = (body.data.title ?? "").trim();
  const text = parseOptionalMenuText(body.data, PACKAGE_TEXT_LIMITS);
  if (!text.data) { res.status(400).json({ error: text.error }); return; }
  const pkgDesc  = (body.data.shortDescription ?? "").trim();
  const [packageBranch] = await db.select({ kind: restaurantsTable.kind }).from(restaurantsTable)
    .where(eq(restaurantsTable.id, restaurantId)).limit(1);
  if (!packageBranch) { res.status(404).json({ error: "Branch not found" }); return; }
  const requiredError = requiredPackageFieldsError({
    title: pkgTitle, titleEn: text.data.titleEn, ingredients: text.data.ingredients,
    ingredientsEn: text.data.ingredientsEn, price: body.data.price, imageUrl: body.data.imageUrl,
  }, packageBranch.kind);
  if (requiredError) { res.status(400).json({ error: requiredError }); return; }
  if (pkgTitle.length > 100) { res.status(400).json({ error: "اسم الباقة لا يتجاوز 100 حرف" }); return; }
  if (pkgDesc.length > 300) { res.status(400).json({ error: "وصف الباقة لا يتجاوز 300 حرف" }); return; }
  if (body.data.imageUrl && body.data.imageUrl.length > 1000) { res.status(400).json({ error: "رابط صورة الباقة طويل جداً" }); return; }
  if (body.data.imageUrl && !isAllowedImageUrl(body.data.imageUrl)) { res.status(400).json({ error: "رابط صورة الباقة غير صالح" }); return; }
  const pkgPrice = body.data.price ?? 0;
  const currencyCode = body.data.currencyCode ?? (await subscriptionPlan()).currency;
  const currencyError = await validatePriceCurrency(currencyCode, pkgPrice);
  if (currencyError) { res.status(400).json({ error: currencyError }); return; }

  // Enforce max 20 active packages and max 50 total packages per branch
  const [{ pkgCount }, { totalPkgCount }] = await Promise.all([
    db.select({ pkgCount: count() }).from(mealPackagesTable)
      .where(and(eq(mealPackagesTable.restaurantId, restaurantId), eq(mealPackagesTable.isActive, true)))
      .then((r) => r[0]),
    db.select({ totalPkgCount: count() }).from(mealPackagesTable)
      .where(eq(mealPackagesTable.restaurantId, restaurantId))
      .then((r) => r[0]),
  ]);
  if (Number(pkgCount) >= 20) {
    res.status(400).json({ error: "لا يمكن إضافة أكثر من 20 باقة نشطة لكل فرع" }); return;
  }
  if (Number(totalPkgCount) >= 50) {
    res.status(400).json({ error: "لا يمكن إضافة أكثر من 50 باقة (نشطة وغير نشطة) لكل فرع" }); return;
  }

  const [pkg] = await db.insert(mealPackagesTable).values({
    restaurantId,
    mealType: body.data.mealType,
    title: pkgTitle,
    imageUrl: body.data.imageUrl ?? "",
    price: pkgPrice,
    currencyCode,
    shortDescription: pkgDesc,
    ...text.data,
    isActive: body.data.isActive ?? false,
  }).returning();

  res.status(201).json(UpdateMealPackageResponse.parse(pkg));
});

router.delete("/restaurants/:restaurantId/packages/:packageId", ownerOnly, async (req, res): Promise<void> => {
  const pkgDelIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_packages", pkgDelIp), 30, 60 * 1000)) {
    res.status(429).json({ error: "طلبات كثيرة جداً" }); return;
  }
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
  const pkgPatchIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_packages", pkgPatchIp), 30, 60 * 1000)) {
    res.status(429).json({ error: "طلبات كثيرة جداً" }); return;
  }
  const params = UpdateMealPackageParams.safeParse(req.params);
  const body = UpdateMealPackageBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message ?? "Invalid body" : params.error.message });
    return;
  }

  // Sanitize and validate optional fields
  const text = parseOptionalMenuText(body.data, PACKAGE_TEXT_LIMITS);
  if (!text.data) { res.status(400).json({ error: text.error }); return; }
  const sanitized = { ...body.data, ...text.data };
  if ("ingredients" in text.data && !text.data.ingredients?.trim()) {
    res.status(400).json({ error: "مكونات الباقة مطلوبة" }); return;
  }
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
  if (sanitized.imageUrl && !isAllowedImageUrl(sanitized.imageUrl)) {
    res.status(400).json({ error: "رابط صورة الباقة غير صالح" }); return;
  }
  const [existingPackage] = await db.select({ currencyCode: mealPackagesTable.currencyCode, price: mealPackagesTable.price, ingredients: mealPackagesTable.ingredients, title: mealPackagesTable.title, titleEn: mealPackagesTable.titleEn, ingredientsEn: mealPackagesTable.ingredientsEn, imageUrl: mealPackagesTable.imageUrl }).from(mealPackagesTable)
    .where(and(eq(mealPackagesTable.id, params.data.packageId), eq(mealPackagesTable.restaurantId, params.data.restaurantId))).limit(1);
  if (!existingPackage) { res.status(404).json({ error: "Package not found" }); return; }
  // A pause/delete remains possible for old incomplete packages; saves and activation require every field.
  if (sanitized.isActive !== false || Object.keys(sanitized).some((key) => key !== "isActive")) {
    const [packageBranch] = await db.select({ kind: restaurantsTable.kind }).from(restaurantsTable)
      .where(eq(restaurantsTable.id, params.data.restaurantId)).limit(1);
    // Omitted fields are absent from `sanitized`; an explicit null/blank must not fall back to the stored value.
    const requiredError = requiredPackageFieldsError({ ...existingPackage, ...sanitized }, packageBranch?.kind ?? "restaurant");
    if (requiredError) { res.status(400).json({ error: requiredError }); return; }
  }
  if (sanitized.price !== undefined || sanitized.currencyCode !== undefined) {
    const currencyError = await validatePriceCurrency(sanitized.currencyCode ?? existingPackage.currencyCode, sanitized.price ?? existingPackage.price);
    if (currencyError) { res.status(400).json({ error: currencyError }); return; }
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

/* ── Owner: daily analytics for a branch ── */
router.get("/restaurants/:restaurantId/daily-analytics", ownerOnly, async (req, res): Promise<void> => {
  const daIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("daily_analytics", daIp), 120, 60 * 1000)) {
    res.status(429).json({ error: "طلبات كثيرة جداً" }); return;
  }
  const restaurantId = parseInt(String(req.params.restaurantId), 10);
  if (isNaN(restaurantId) || restaurantId <= 0) { res.status(400).json({ error: "معرّف المنشأة غير صالح" }); return; }
  // Owners: verify they own this branch; admins: just verify it exists
  if (req.session.ownerAccountId) {
    const [branch] = await db
      .select({ id: restaurantsTable.id })
      .from(restaurantsTable)
      .where(and(eq(restaurantsTable.id, restaurantId), eq(restaurantsTable.ownerAccountId, req.session.ownerAccountId), isNull(restaurantsTable.deletedAt)))
      .limit(1);
    if (!branch) { res.status(404).json({ error: "الفرع غير موجود" }); return; }
  } else {
    const [branch] = await db.select({ id: restaurantsTable.id }).from(restaurantsTable).where(and(eq(restaurantsTable.id, restaurantId), isNull(restaurantsTable.deletedAt))).limit(1);
    if (!branch) { res.status(404).json({ error: "الفرع غير موجود" }); return; }
  }

  const isValidDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
  const rawDateFrom = typeof req.query.dateFrom === "string" ? req.query.dateFrom.trim() : "";
  const rawDateTo   = typeof req.query.dateTo   === "string" ? req.query.dateTo.trim()   : "";
  if (rawDateFrom && !isValidDate(rawDateFrom)) { res.status(400).json({ error: "dateFrom يجب أن يكون بصيغة YYYY-MM-DD" }); return; }
  if (rawDateTo   && !isValidDate(rawDateTo))   { res.status(400).json({ error: "dateTo يجب أن يكون بصيغة YYYY-MM-DD" });   return; }

  // Default: last 30 days
  const effectiveDateFrom = rawDateFrom || new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
  const effectiveDateTo   = rawDateTo || new Date().toISOString().slice(0, 10);

  const rows = await db
    .select()
    .from(restaurantAnalyticsDailyTable)
    .where(and(
      eq(restaurantAnalyticsDailyTable.restaurantId, restaurantId),
      sql`${restaurantAnalyticsDailyTable.day}::date >= ${effectiveDateFrom}::date`,
      sql`${restaurantAnalyticsDailyTable.day}::date <= ${effectiveDateTo}::date`,
    ))
    .orderBy(asc(restaurantAnalyticsDailyTable.day))
    .limit(365); // max 1 year of daily data

  res.json(rows);
});

router.get("/restaurants/:restaurantId/menu-items", async (req, res): Promise<void> => {
  const menuIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("pub_menu_items", menuIp), 120, 60 * 1000)) {
    res.status(429).json({ error: "طلبات كثيرة جداً" }); return;
  }
  const restaurantId = parseInt(String(req.params.restaurantId), 10);
  if (isNaN(restaurantId) || restaurantId <= 0) { res.status(400).json({ error: "معرّف المنشأة غير صالح" }); return; }
  // Allow owner to see their own items; public visitors see only active/approved restaurants
  const ownerSession = req.session?.ownerAccountId;
  const [restaurantCheck] = ownerSession
    ? await db.select({ id: restaurantsTable.id }).from(restaurantsTable).where(and(eq(restaurantsTable.id, restaurantId), eq(restaurantsTable.ownerAccountId, ownerSession), isNull(restaurantsTable.deletedAt))).limit(1)
    : await db.select({ id: restaurantsTable.id }).from(restaurantsTable)
        .leftJoin(ownerAccountsTable, eq(restaurantsTable.ownerAccountId, ownerAccountsTable.id))
        .where(and(eq(restaurantsTable.id, restaurantId), isNull(restaurantsTable.deletedAt), eq(restaurantsTable.approvalStatus, "approved"), publicationStartedSql(), eq(restaurantsTable.subscriptionStatus, "active"), sql`${restaurantsTable.subscriptionEndsAt}::date >= ${businessDate()}::date`, sql`(${ownerAccountsTable.id} IS NULL OR ${ownerAccountsTable.isActive} = true)`, sql`(${restaurantsTable.cityId} IS NULL OR EXISTS (SELECT 1 FROM set_menu_cities c WHERE c.id = ${restaurantsTable.cityId} AND c.is_active = true))`))
        .limit(1);
  if (!restaurantCheck) { res.status(404).json({ error: "المنشأة غير موجودة" }); return; }
  const category = typeof req.query.category === "string" ? req.query.category.trim() : null;
  const items = await db
    .select()
    .from(menuItemsTable)
    .where(and(
      eq(menuItemsTable.restaurantId, restaurantId),
      category ? eq(menuItemsTable.category, category) : undefined,
    ))
    .orderBy(asc(menuItemsTable.sortOrder))
    .limit(300);
  res.json(items);
});

router.put("/restaurants/:restaurantId/menu-items", ownerOnly, async (req, res): Promise<void> => {
  const menuRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_menu_items", menuRlIp), 30, 60 * 1000)) {
    res.status(429).json({ error: "طلبات كثيرة جداً" }); return;
  }
  const params = ReplaceMenuItemsParams.safeParse(req.params);
  const body = ReplaceMenuItemsBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message ?? "Invalid body" : params.error.message });
    return;
  }

  // Verify the restaurant exists and is not soft-deleted (ownership verified by ownerOnly + getRestaurantDetail)
  const [restaurant] = await db
    .select({ id: restaurantsTable.id, deletedAt: restaurantsTable.deletedAt, ownerAccountId: restaurantsTable.ownerAccountId })
    .from(restaurantsTable)
    .where(eq(restaurantsTable.id, params.data.restaurantId))
    .limit(1);
  if (!restaurant || restaurant.deletedAt) {
    res.status(404).json({ error: "المنشأة غير موجودة" }); return;
  }
  if (restaurant.ownerAccountId !== req.session.ownerAccountId) {
    res.status(403).json({ error: "غير مصرح" }); return;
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
  const rows: (typeof menuItemsTable.$inferInsert)[] = [];
  for (const item of body.data.items) {
    const text = parseOptionalMenuText(item, MENU_TEXT_LIMITS);
    if (!text.data) { res.status(400).json({ error: text.error }); return; }
    const currencyCode = item.currencyCode ?? "SAR";
    if (currencyCode !== "SAR") {
      res.status(400).json({ error: "عملة أصناف المنيو يجب أن تكون SAR" }); return;
    }
    const currencyError = await validatePriceCurrency(currencyCode, item.price);
    if (currencyError) { res.status(400).json({ error: currencyError }); return; }
    rows.push({
        restaurantId: params.data.restaurantId,
        category: validCategories.includes(item.category.trim()) ? item.category.trim() : "general",
        name: item.name.trim(),
        price: item.price,
        currencyCode,
        sortOrder: item.sortOrder,
        ...text.data,
    });
  }
  // Replacing a menu must never leave it empty if insertion fails.
  await db.transaction(async (tx) => {
    await tx.delete(menuItemsTable).where(eq(menuItemsTable.restaurantId, params.data.restaurantId));
    if (rows.length) await tx.insert(menuItemsTable).values(rows);
  });

  const detail = await getRestaurantDetail(params.data.restaurantId, { includeInactivePackages: true, skipOwnerCheck: true });
  res.json(ReplaceMenuItemsResponse.parse(detail));
});

router.get("/restaurants/:restaurantId/ratings", async (req, res): Promise<void> => {
  const ratingsRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("public_ratings", ratingsRlIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const restaurantId = parseInt(String(req.params.restaurantId), 10);
  if (isNaN(restaurantId) || restaurantId <= 0) { res.status(400).json({ error: "معرّف المنشأة غير صالح" }); return; }
  // Return aggregate rating info only (no individual ratings stored in this schema)
  const [row] = await db
    .select({ rating: restaurantsTable.rating, ratingCount: restaurantsTable.ratingCount })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, restaurantId), isNull(restaurantsTable.deletedAt), eq(restaurantsTable.approvalStatus, "approved"), publicationStartedSql()))
    .limit(1);
  if (!row) { res.status(404).json({ error: "المنشأة غير موجودة" }); return; }
  res.json({ rating: row.rating, ratingCount: row.ratingCount });
});

router.post("/restaurants/:restaurantId/rate", async (req, res): Promise<void> => {
  if (!req.session.visitorAccountId) {
    res.status(401).json({ error: "يلزم التحقق من رقم الجوال قبل إضافة تقييم" });
    return;
  }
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

  // Enforce integer stars within bounds on the server side
  if (!Number.isInteger(body.data.stars) || body.data.stars < 1 || body.data.stars > 5) {
    res.status(400).json({ error: "التقييم يجب أن يكون عدداً صحيحاً بين 1 و5" }); return;
  }

  const restaurantId = params.data.restaurantId;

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

  const { insertedRating, updated } = await db.transaction(async (tx) => {
    const [insertedRating] = await tx
      .insert(visitorRestaurantRatingsTable)
      .values({ visitorId: req.session.visitorAccountId!, restaurantId, stars: body.data.stars })
      .onConflictDoNothing()
      .returning({ id: visitorRestaurantRatingsTable.id });
    if (!insertedRating) return { insertedRating: false, updated: undefined };

    const [updated] = await tx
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
        eq(restaurantsTable.id, restaurantId),
        isNull(restaurantsTable.deletedAt),
        eq(restaurantsTable.approvalStatus, "approved"),
        publicationStartedSql(),
        eq(restaurantsTable.subscriptionStatus, "active"),
        sql`${restaurantsTable.subscriptionEndsAt}::date >= ${businessDate()}::date`,
        sql`${restaurantsTable.ratingCount} < 2000000000`,
      ))
      .returning({ rating: restaurantsTable.rating, ratingCount: restaurantsTable.ratingCount });
    if (!updated) {
      await tx.delete(visitorRestaurantRatingsTable).where(eq(visitorRestaurantRatingsTable.id, insertedRating.id));
    }
    return { insertedRating: true, updated };
  });

  if (!insertedRating) {
    res.status(409).json({ error: "لقد أرسلت تقييمك لهذه المنشأة بالفعل" });
    return;
  }
  if (!updated) {
    res.status(404).json({ error: "المنشأة غير موجودة أو غير متاحة للتقييم" });
    return;
  }

  // Cache the state in the session for a faster UI response; the database
  // uniqueness rule remains the authoritative duplicate protection.
  const alreadyRated = req.session.ratedRestaurantIds ?? [];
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

  // Session-based per-restaurant-per-event dedup: at most 1 of each event type per session per restaurant per hour
  if (req.session) {
    const eventKey = `evt_${params.data.restaurantId}_${body.data.eventType}`;
    const sessionData = req.session as unknown as Record<string, unknown>;
    const sessionEvents = (sessionData.trackedEvents ?? {}) as Record<string, number>;
    const lastTracked = sessionEvents[eventKey] ?? 0;
    if (Date.now() - lastTracked < 60 * 60 * 1000) {
      res.status(200).json({ deduplicated: true });
      return;
    }
    // Prune expired entries (older than 2 hours) to cap session storage growth
    const cutoff = Date.now() - 2 * 60 * 60 * 1000;
    const pruned: Record<string, number> = {};
    for (const [k, v] of Object.entries(sessionEvents)) {
      if (v > cutoff) pruned[k] = v;
    }
    pruned[eventKey] = Date.now();
    sessionData.trackedEvents = pruned;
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

  const initialAnalytics = {
    restaurantId: params.data.restaurantId,
    visitClicks: body.data.eventType === "view" ? 1 : 0,
    callClicks: body.data.eventType === "call" ? 1 : 0,
    locationClicks: body.data.eventType === "location" ? 1 : 0,
    shareClicks: body.data.eventType === "share" ? 1 : 0,
  };
  // Older development databases may not yet have the unique restaurant_id
  // index declared in the schema, so update-then-insert works with both shapes.
  const [updatedAnalytics] = await db
    .update(restaurantAnalyticsTable)
    .set(analyticsUpdates)
    .where(eq(restaurantAnalyticsTable.restaurantId, params.data.restaurantId))
    .returning({ id: restaurantAnalyticsTable.id });
  if (!updatedAnalytics) {
    await db.insert(restaurantAnalyticsTable).values(initialAnalytics);
  }
  // Atomic upsert: insert row with count=1 on first event of the day; on conflict increment only the relevant column
  await db.insert(restaurantAnalyticsDailyTable)
    .values({ ...initialAnalytics, day: today })
    .onConflictDoUpdate({
      target: [restaurantAnalyticsDailyTable.restaurantId, restaurantAnalyticsDailyTable.day],
      set: dailyUpdates,
    });

  const [analytics] = await db.select().from(restaurantAnalyticsTable).where(eq(restaurantAnalyticsTable.restaurantId, params.data.restaurantId));
  res.status(201).json({ visitClicks: analytics.visitClicks, callClicks: analytics.callClicks, locationClicks: analytics.locationClicks, shareClicks: analytics.shareClicks });
});

export default router;
