import { Router, type IRouter } from "express";
import { and, asc, count, desc, eq, gte, isNull, lte, ne, sql } from "drizzle-orm";
import { allowRequest, ipKey } from "../lib/ipRateLimiter";
import { adInvoicesTable, adsTable, branchMessagesTable, citiesTable, db, monthlyBillingInvoicesTable, ownerAccountsTable, restaurantsTable, subscriptionInvoicesTable } from "@workspace/db";
import { expireOverdueAds, firstOfNextMonth } from "../lib/billingCron";
import { ownerAdStatusSql, withOwnerAdStatus } from "../lib/ad-schedule";
import { businessDate } from "../lib/billing-calendar";
import { bookAdSlotsForRange, cancelAdBookingsAndRebalance, getAdPricingConfig, getAdSlotSummaries, getFiveDayAvailability, parseMapAdMediaSlides, parsePreferredSlot, updateAdPricingConfig } from "../lib/ad-slots";
import { publicationStartedSql } from "../lib/venue-publication";
import { subscriptionPlan } from "../lib/usage-billing";
import { validatePriceCurrency } from "../lib/priceCurrency";
import { requireAdmin } from "../middlewares/requireAdmin";
import { logAudit } from "../lib/adminAuditLog";
import { isAllowedImageUrl } from "../lib/uploadValidation";
import { calculateInvoiceDiscount, effectiveInvoiceAmount, invoiceAmount, pendingInvoiceUpdate } from "../lib/invoice-discounts";
import { invoiceNote } from "../lib/invoice-language";
import {
  CreateAdBody,
  CreateAdInvoiceBody,
  DeleteAdParams,
  DeleteAdResponse,
  ListAdInvoicesResponse,
  ListAdsQueryParams,
  ListAdsResponse,
  ListSubscriptionInvoicesResponse,
  UpdateAdBody,
  UpdateAdInvoiceBody,
  UpdateAdInvoiceParams,
  UpdateAdInvoiceResponse,
  UpdateAdParams,
  UpdateAdResponse,
  UpdateSubscriptionInvoiceBody,
  UpdateSubscriptionInvoiceParams,
  UpdateSubscriptionInvoiceResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/ad-pricing", async (req, res): Promise<void> => {
  const ip = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("ad_pricing_get", ip), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const config = await getAdPricingConfig();
  res.setHeader("Cache-Control", "no-store");
  res.json(config);
});

router.patch("/admin/ad-pricing", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const ip = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_ad_pricing_patch", ip), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const body = req.body as Record<string, unknown> | null;
  if (!body || typeof body !== "object") {
    res.status(400).json({ error: "بيانات التسعير غير صالحة" });
    return;
  }
  const actorId = `admin:${req.session.adminAccountId ?? "unknown"}`;
  const updated = await updateAdPricingConfig(body, actorId);
  await logAudit(req, "update_ad_pricing", {
    targetType: "settings",
    targetId: 1,
    targetName: "أسعار الإعلانات والخانات",
    details: JSON.stringify(updated),
  });
  res.setHeader("Cache-Control", "no-store");
  res.json(updated);
});

router.get("/ad-slots/availability", async (req, res): Promise<void> => {
  const ip = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("ad_slots_availability", ip), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  if (!req.session?.adminAccountId && !req.session?.ownerAccountId) {
    res.status(401).json({ error: "يجب تسجيل الدخول أولاً" });
    return;
  }

  const rawPlacement = typeof req.query.placement === "string" ? req.query.placement.trim() : "";
  const cityId = parseInt(String(req.query.cityId ?? ""), 10);
  const kind = typeof req.query.kind === "string" ? req.query.kind.trim() : "";
  const rawFromDate = typeof req.query.fromDate === "string" ? req.query.fromDate.trim() : undefined;

  if (!["priority", "page", "FIRST_APPEARANCE", "PAGE"].includes(rawPlacement)) {
    res.status(400).json({ error: "نوع الإعلان غير صالح (priority أو page)" });
    return;
  }
  if (!Number.isInteger(cityId) || cityId <= 0) {
    res.status(400).json({ error: "معرّف المدينة غير صالح" });
    return;
  }
  if (!["restaurant", "cafe"].includes(kind)) {
    res.status(400).json({ error: "القسم غير صالح (restaurant أو cafe)" });
    return;
  }
  if (rawFromDate && !/^\d{4}-\d{2}-\d{2}$/.test(rawFromDate)) {
    res.status(400).json({ error: "fromDate يجب أن يكون بصيغة YYYY-MM-DD" });
    return;
  }

  const availability = await getFiveDayAvailability({
    placement: rawPlacement,
    cityId,
    kind,
    fromDate: rawFromDate,
  });
  if (!availability) {
    res.status(400).json({ error: "نوع الإعلان غير مدعوم في جدول الخانات" });
    return;
  }
  res.setHeader("Cache-Control", "no-store");
  res.json(availability);
});

router.get("/visitor/promotions", async (req, res): Promise<void> => {
  const ip = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("visitor_promotions", ip), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const today = businessDate();
  await expireOverdueAds().catch(() => {});
  const rows = await db.select({
    restaurantId: adsTable.restaurantId,
    cityId: adsTable.cityId,
    kind: adsTable.kind,
    placement: adsTable.placement,
    startDate: adsTable.startDate,
    endDate: adsTable.endDate,
    title: adsTable.title,
    titleEn: adsTable.titleEn,
    description: adsTable.description,
    descriptionEn: adsTable.descriptionEn,
    imageUrl: adsTable.imageUrl,
    mediaSlides: adsTable.mediaSlides,
    slotOrder: sql<number | null>`(SELECT MIN(b.slot_order) FROM ad_daily_bookings b WHERE b.ad_id = ${adsTable.id} AND b.booking_date = ${today}::date AND b.status = 'CONFIRMED')`,
  }).from(adsTable)
    .innerJoin(restaurantsTable, eq(restaurantsTable.id, adsTable.restaurantId))
    .innerJoin(citiesTable, eq(citiesTable.id, restaurantsTable.cityId))
    .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
    .where(and(
      sql`${adsTable.placement} IN ('map', 'priority')`, eq(adsTable.status, "active"), eq(adsTable.isActive, true),
      lte(adsTable.startDate, today), gte(adsTable.endDate, today),
      eq(adsTable.cityId, restaurantsTable.cityId), eq(adsTable.kind, restaurantsTable.kind),
      eq(restaurantsTable.approvalStatus, "approved"), eq(restaurantsTable.subscriptionStatus, "active"),
      gte(restaurantsTable.subscriptionEndsAt, today),
      isNull(restaurantsTable.deletedAt), eq(citiesTable.isActive, true), publicationStartedSql(),
      sql`(${ownerAccountsTable.id} IS NULL OR ${ownerAccountsTable.isActive} = true)`,
      sql`(${adsTable.placement} <> 'map' OR (${restaurantsTable.latitude} IS NOT NULL AND ${restaurantsTable.longitude} IS NOT NULL))`,
      sql`(${adsTable.placement} <> 'priority' OR EXISTS (
        SELECT 1 FROM ad_daily_bookings b
        WHERE b.ad_id = ${adsTable.id} AND b.booking_date = ${today}::date AND b.status = 'CONFIRMED' AND b.slot_order IS NOT NULL
      ) OR NOT EXISTS (
        SELECT 1 FROM ad_daily_bookings b WHERE b.ad_id = ${adsTable.id}
      ))`,
    ))
    .orderBy(sql`COALESCE((SELECT MIN(b.slot_order) FROM ad_daily_bookings b WHERE b.ad_id = ${adsTable.id} AND b.booking_date = ${today}::date AND b.status = 'CONFIRMED'), 9999) ASC`);
  res.setHeader("Cache-Control", "no-store");
  res.json(rows);
});

router.get("/ads", async (req, res): Promise<void> => {
  const pubAdsRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("public_ads_list", pubAdsRlIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const query = ListAdsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const rawLimit  = Number(req.query.limit  ?? 50);
  const rawOffset = Number(req.query.offset ?? 0);
  const limit  = Number.isFinite(rawLimit)  && rawLimit  > 0 ? Math.min(rawLimit, 200) : 50;
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;

  const today = businessDate();
  const conditions = [eq(adsTable.status, "active"), eq(adsTable.isActive, true), lte(adsTable.startDate, today), gte(adsTable.endDate, today)];
  conditions.push(eq(adsTable.placement, "page"));
  conditions.push(sql`(
    EXISTS (
      SELECT 1 FROM ad_daily_bookings b
      WHERE b.ad_id = ${adsTable.id} AND b.booking_date = ${today}::date AND b.status = 'CONFIRMED' AND b.slot_order IS NOT NULL
    )
    OR NOT EXISTS (
      SELECT 1 FROM ad_daily_bookings b WHERE b.ad_id = ${adsTable.id}
    )
  )`);
  conditions.push(sql`EXISTS (SELECT 1 FROM ${restaurantsTable}
    WHERE ${restaurantsTable.id} = ${adsTable.restaurantId}
    AND ${restaurantsTable.approvalStatus} = 'approved'
    AND ${restaurantsTable.subscriptionStatus} = 'active'
    AND ${restaurantsTable.deletedAt} IS NULL
    AND ${restaurantsTable.subscriptionEndsAt} >= ${today}::date
    AND ${publicationStartedSql()})`);
  if (query.data.cityId) conditions.push(eq(adsTable.cityId, query.data.cityId));
  if (query.data.kind) conditions.push(eq(adsTable.kind, query.data.kind));
  if (query.data.restaurantId) conditions.push(eq(adsTable.restaurantId, query.data.restaurantId));

  const [ads, [{ total }]] = await Promise.all([
    db.select().from(adsTable).where(and(...conditions)).orderBy(
      sql`COALESCE((SELECT MIN(b.slot_order) FROM ad_daily_bookings b WHERE b.ad_id = ${adsTable.id} AND b.booking_date = ${today}::date AND b.status = 'CONFIRMED'), 9999) ASC`,
      desc(adsTable.createdAt),
    ).limit(limit).offset(offset),
    db.select({ total: count() }).from(adsTable).where(and(...conditions)),
  ]);

  res.setHeader("X-Total-Count", String(total));
  res.setHeader("Cache-Control", "no-store");
  // The price column stores the venue's advertising cost, not a consumer offer price.
  res.json(ListAdsResponse.parse(ads.map(({ price: _advertisingCost, ...ad }) => ad)));
});

router.get("/admin/ads", requireAdmin(), async (req, res): Promise<void> => {
  const adminAdsRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_ads_list", adminAdsRlIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const rawRestaurantId = req.query.restaurantId ? parseInt(String(req.query.restaurantId), 10) : null;
  if (rawRestaurantId !== null && (!Number.isInteger(rawRestaurantId) || isNaN(rawRestaurantId) || rawRestaurantId <= 0)) {
    res.status(400).json({ error: "restaurantId غير صالح" }); return;
  }
  const filterRestaurantId = rawRestaurantId;
  const validAdStatuses = ["active", "paused", "ended"] as const;
  const rawStatus = typeof req.query.status === "string" ? req.query.status.trim() : "";
  if (rawStatus && !validAdStatuses.includes(rawStatus as typeof validAdStatuses[number])) {
    res.status(400).json({ error: `status غير صالح. القيم المتاحة: ${validAdStatuses.join(", ")}` }); return;
  }
  const filterStatus = rawStatus && validAdStatuses.includes(rawStatus as typeof validAdStatuses[number]) ? rawStatus as typeof validAdStatuses[number] : null;
  const rawCityId = req.query.cityId ? parseInt(String(req.query.cityId), 10) : null;
  const filterCityId = rawCityId !== null && !isNaN(rawCityId) && rawCityId > 0 ? rawCityId : null;
  const rawSearch = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const escapedSearch = rawSearch ? rawSearch.replace(/[%_\\]/g, "\\$&") : "";
  const rawLimit  = Number(req.query.limit  ?? 100);
  const rawOffset = Number(req.query.offset ?? 0);
  const adLimit  = Number.isFinite(rawLimit)  && rawLimit  > 0 ? Math.min(rawLimit,  500) : 100;
  const adOffset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;

  // isActive filter: only ads where today is between startDate and endDate
  const filterIsActive = req.query.isActive === "true" ? true : req.query.isActive === "false" ? false : null;

  const isValidDateAd = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
  const rawAdDateFrom = typeof req.query.dateFrom === "string" ? req.query.dateFrom.trim() : "";
  const rawAdDateTo   = typeof req.query.dateTo   === "string" ? req.query.dateTo.trim()   : "";
  if (rawAdDateFrom && !isValidDateAd(rawAdDateFrom)) { res.status(400).json({ error: "dateFrom يجب أن يكون بصيغة YYYY-MM-DD" }); return; }
  if (rawAdDateTo   && !isValidDateAd(rawAdDateTo))   { res.status(400).json({ error: "dateTo يجب أن يكون بصيغة YYYY-MM-DD" });   return; }

  const validAdListSorts: Record<string, ReturnType<typeof desc>> = {
    createdAt: desc(adsTable.createdAt),
    startDate: desc(adsTable.startDate),
    endDate: desc(adsTable.endDate),
    price: desc(adsTable.price),
  };
  const rawAdListSort = typeof req.query.sort === "string" ? req.query.sort.trim() : "createdAt";
  if (rawAdListSort && !validAdListSorts[rawAdListSort]) {
    res.status(400).json({ error: `sort غير صالح. القيم المتاحة: ${Object.keys(validAdListSorts).join(", ")}` }); return;
  }
  const adListOrderBy = validAdListSorts[rawAdListSort] ?? validAdListSorts.createdAt;

  const today = businessDate();
  await expireOverdueAds().catch(() => {});

  const adConditions = [sql`${adsTable.status} <> 'deleted'`];
  if (filterRestaurantId !== null) adConditions.push(eq(adsTable.restaurantId, filterRestaurantId));
  if (filterCityId !== null) adConditions.push(eq(adsTable.cityId, filterCityId));
  if (filterStatus) adConditions.push(eq(ownerAdStatusSql(today), filterStatus));
  if (filterIsActive === true)  adConditions.push(sql`${adsTable.startDate} <= ${today}::date AND ${adsTable.endDate} >= ${today}::date`);
  if (filterIsActive === false) adConditions.push(sql`NOT (${adsTable.startDate} <= ${today}::date AND ${adsTable.endDate} >= ${today}::date)`);
  if (escapedSearch) adConditions.push(sql`(${adsTable.title} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${restaurantsTable.name} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\')`);
  if (rawAdDateFrom) adConditions.push(sql`${adsTable.startDate}::date >= ${rawAdDateFrom}::date`);
  if (rawAdDateTo)   adConditions.push(sql`${adsTable.startDate}::date <= ${rawAdDateTo}::date`);
  const whereClause = adConditions.length > 0 ? and(...adConditions) : undefined;

  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: adsTable.id,
        placement: adsTable.placement,
        preferredSlot: adsTable.preferredSlot,
        restaurantId: adsTable.restaurantId,
        cityId: adsTable.cityId,
        kind: adsTable.kind,
        imageUrl: adsTable.imageUrl,
        mediaSlides: adsTable.mediaSlides,
        title: adsTable.title,
        titleEn: adsTable.titleEn,
        description: adsTable.description,
        descriptionEn: adsTable.descriptionEn,
        startDate: adsTable.startDate,
        endDate: adsTable.endDate,
        price: adsTable.price,
        currency: adsTable.currency,
        status: adsTable.status,
        isActive: adsTable.isActive,
        restaurantName: restaurantsTable.name,
        restaurantNameEn: restaurantsTable.nameEn,
        logoUrl: restaurantsTable.logoUrl,
        ownerName: ownerAccountsTable.name,
        ownerEmail: ownerAccountsTable.email,
        cityNameAr: citiesTable.nameAr,
        cityNameEn: citiesTable.nameEn,
        invoiceStatus: adInvoicesTable.status,
        invoiceId: adInvoicesTable.id,
        createdAt: adsTable.createdAt,
        coverImageUrl: sql<string | null>`(SELECT url FROM set_menu_restaurant_images WHERE restaurant_id = ${restaurantsTable.id} AND image_type = 'venue' ORDER BY sort_order ASC LIMIT 1)`,
      })
      .from(adsTable)
      .innerJoin(restaurantsTable, eq(restaurantsTable.id, adsTable.restaurantId))
      .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
      .innerJoin(citiesTable, eq(citiesTable.id, adsTable.cityId))
      .leftJoin(adInvoicesTable, and(eq(adInvoicesTable.adId, adsTable.id), ne(adInvoicesTable.status, "deleted")))
      .where(whereClause)
      .orderBy(adListOrderBy)
      .limit(adLimit)
      .offset(adOffset),
    db
      .select({ total: sql<number>`count(distinct ${adsTable.id})` })
      .from(adsTable)
      .innerJoin(restaurantsTable, eq(restaurantsTable.id, adsTable.restaurantId))
      .innerJoin(citiesTable, eq(citiesTable.id, adsTable.cityId))
      .where(whereClause),
  ]);

  const slotSummaries = await getAdSlotSummaries(rows.map((r) => r.id), today);

  res.setHeader("X-Total-Count", String(total));
  res.json(rows.map((r) => {
    const startDate = (r.startDate as unknown) instanceof Date ? (r.startDate as unknown as Date).toISOString().slice(0, 10) : String(r.startDate);
    const endDate = (r.endDate as unknown) instanceof Date ? (r.endDate as unknown as Date).toISOString().slice(0, 10) : String(r.endDate);
    const effective = withOwnerAdStatus({ ...r, startDate, endDate }, today);
    return {
      ...effective,
      invoiceStatus: r.invoiceStatus ?? null,
      invoiceId: r.invoiceId ?? null,
      slotSummary: slotSummaries[r.id] ?? null,
      startDate: (r.startDate as unknown) instanceof Date ? (r.startDate as unknown as Date).toISOString() : r.startDate,
      endDate: (r.endDate as unknown) instanceof Date ? (r.endDate as unknown as Date).toISOString() : r.endDate,
      createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt,
    };
  }));
});

router.post("/admin/ads", requireAdmin(["super_admin", "ads_specialist"]), async (req, res): Promise<void> => {
  const postAdRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_ads_post", postAdRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const body = CreateAdBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  // Business-rule validation
  const placement = body.data.placement ?? "page";
  const isPriority = placement === "priority";
  const trimTitle = isPriority ? "إعلان الظهور الأول" : (body.data.title ?? "").trim();
  const trimDesc  = isPriority ? "" : (body.data.description ?? "").trim();
  const resolvedImageUrl = isPriority ? "" : (body.data.imageUrl ?? "").trim();
  if (!isPriority && !trimTitle) { res.status(400).json({ error: "عنوان الإعلان مطلوب" }); return; }
  if (!Number.isFinite(body.data.price) || body.data.price < 0) { res.status(400).json({ error: "السعر يجب أن يكون رقماً موجباً أو صفراً" }); return; }
  const startMs = body.data.startDate.getTime();
  const endMs   = body.data.endDate.getTime();
  if (isNaN(startMs) || isNaN(endMs)) { res.status(400).json({ error: "تواريخ الإعلان غير صالحة" }); return; }
  if (endMs < startMs) { res.status(400).json({ error: "تاريخ انتهاء الإعلان يجب أن يكون بعد تاريخ البداية" }); return; }
  const todayAdMs = new Date().setHours(0, 0, 0, 0);
  if (startMs < todayAdMs) { res.status(400).json({ error: "تاريخ بداية الإعلان لا يمكن أن يكون في الماضي" }); return; }
  if (!isPriority) {
    if (trimTitle.length > 100) { res.status(400).json({ error: "عنوان الإعلان لا يتجاوز 100 حرف" }); return; }
    if (trimDesc.length > 300) { res.status(400).json({ error: "وصف الإعلان لا يتجاوز 300 حرف" }); return; }
    if (!resolvedImageUrl) { res.status(400).json({ error: "صورة الإعلان مطلوبة" }); return; }
    if (resolvedImageUrl.length > 1000) { res.status(400).json({ error: "رابط صورة الإعلان طويل جداً" }); return; }
    if (!isAllowedImageUrl(resolvedImageUrl)) { res.status(400).json({ error: "رابط صورة الإعلان غير صالح" }); return; }
  }

  const today = businessDate();
  // Enforce per-restaurant active ad cap (max 10 active ads per restaurant)
  if (body.data.restaurantId) {
    const [{ adCount }] = await db
      .select({ adCount: sql<number>`count(*)` })
      .from(adsTable)
      .where(and(eq(adsTable.restaurantId, body.data.restaurantId), eq(adsTable.status, "active"), gte(adsTable.endDate, today)));
    if (Number(adCount) >= 10) {
      res.status(409).json({ error: "لا يمكن إنشاء أكثر من 10 إعلانات نشطة لنفس المنشأة" });
      return;
    }
  }

  // Validate that the target restaurant exists, is not deleted, and is approved
  if (body.data.restaurantId) {
    const [targetRestaurant] = await db
      .select({ id: restaurantsTable.id, approvalStatus: restaurantsTable.approvalStatus, cityId: restaurantsTable.cityId, kind: restaurantsTable.kind })
      .from(restaurantsTable)
      .where(and(eq(restaurantsTable.id, body.data.restaurantId), isNull(restaurantsTable.deletedAt)))
      .limit(1);
    if (!targetRestaurant) { res.status(404).json({ error: "المنشأة المختارة غير موجودة أو محذوفة" }); return; }
    if (targetRestaurant.cityId !== body.data.cityId || targetRestaurant.kind !== body.data.kind) {
      res.status(400).json({ error: "مدينة الإعلان وقسمه يجب أن يطابقا بيانات المنشأة" }); return;
    }
    if (targetRestaurant.approvalStatus !== "approved") { res.status(409).json({ error: "لا يمكن إنشاء إعلان لمنشأة غير معتمدة" }); return; }
  }
  // Validate cityId if provided
  if (body.data.cityId) {
    const [city] = await db.select({ id: citiesTable.id }).from(citiesTable).where(eq(citiesTable.id, body.data.cityId)).limit(1);
    if (!city) { res.status(400).json({ error: "المدينة المختارة غير موجودة" }); return; }
  }

  const requestedSlot = placement === "map" ? null : parsePreferredSlot((req.body as Record<string, unknown>)?.preferredSlot, placement);
  const parsedSlides = placement === "map"
    ? parseMapAdMediaSlides((req.body as Record<string, unknown>)?.mediaSlides, isAllowedImageUrl)
    : { slides: null };
  if (parsedSlides.error) { res.status(400).json({ error: parsedSlides.error }); return; }
  const [ad] = await db
    .insert(adsTable)
    .values({
      restaurantId: body.data.restaurantId,
      cityId: body.data.cityId,
      kind: body.data.kind,
      placement,
      preferredSlot: requestedSlot,
      mediaSlides: parsedSlides.slides,
      imageUrl: resolvedImageUrl,
      title: trimTitle,
      titleEn: isPriority ? "Top listing ad" : (body.data.titleEn?.trim() || null),
      description: trimDesc,
      descriptionEn: body.data.descriptionEn?.trim() || null,
      startDate: body.data.startDate.toISOString(),
      endDate: body.data.endDate.toISOString(),
      price: body.data.price,
      currency: "SAR",
      // New advertisements require explicit approval and billing, never implicit free publication.
      status: "paused",
      isActive: false,
    })
    .returning();

  await logAudit(req, "create_ad", {
    targetType: "ad",
    targetId: ad.id,
    targetName: ad.title,
    details: `إنشاء إعلان جديد — المنشأة #${ad.restaurantId}`,
  });

  res.status(201).json(UpdateAdResponse.parse(ad));
});

router.patch("/admin/ads/:adId", requireAdmin(["super_admin", "ads_specialist"]), async (req, res): Promise<void> => {
  const patchAdRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_ads_patch", patchAdRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const params = UpdateAdParams.safeParse(req.params);
  const body = UpdateAdBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message : params.error.message });
    return;
  }

  // Compare against the stored range when an approval or edit omits dates.
  const [existing] = await db.select().from(adsTable).where(eq(adsTable.id, params.data.adId)).limit(1);
  if (!existing) { res.status(404).json({ error: "الإعلان غير موجود" }); return; }

  // Prevent any update to an already-ended ad (treat as immutable)
  if (existing?.status === "ended") {
    res.status(409).json({ error: "لا يمكن تعديل إعلان انتهى. أنشئ إعلاناً جديداً." });
    return;
  }

  const updates: Record<string, unknown> = {};
  if (body.data.titleEn !== undefined) updates.titleEn = body.data.titleEn?.trim() || null;
  if (body.data.descriptionEn !== undefined) updates.descriptionEn = body.data.descriptionEn?.trim() || null;
  if (body.data.imageUrl !== undefined) {
    if (body.data.imageUrl && body.data.imageUrl.length > 1000) { res.status(400).json({ error: "رابط صورة الإعلان طويل جداً" }); return; }
    if (body.data.imageUrl && !isAllowedImageUrl(body.data.imageUrl)) { res.status(400).json({ error: "رابط صورة الإعلان غير صالح" }); return; }
    updates.imageUrl = body.data.imageUrl;
  }
  if (body.data.title !== undefined) {
    const trimmedTitle = body.data.title.trim();
    if (!trimmedTitle) { res.status(400).json({ error: "عنوان الإعلان لا يمكن أن يكون فارغاً" }); return; }
    if (trimmedTitle.length > 100) { res.status(400).json({ error: "عنوان الإعلان لا يتجاوز 100 حرف" }); return; }
    updates.title = trimmedTitle;
  }
  if (body.data.description !== undefined) {
    const trimmedDesc = body.data.description.trim();
    if (trimmedDesc.length > 300) { res.status(400).json({ error: "وصف الإعلان لا يتجاوز 300 حرف" }); return; }
    updates.description = trimmedDesc;
  }
  const today = businessDate();
  const dateChanged = body.data.startDate !== undefined || body.data.endDate !== undefined;
  const effectiveStart = body.data.startDate?.toISOString().slice(0, 10) ?? existing.startDate;
  const effectiveEnd = body.data.endDate?.toISOString().slice(0, 10) ?? existing.endDate;
  if (dateChanged && effectiveEnd < effectiveStart) {
    res.status(400).json({ error: "تاريخ انتهاء الإعلان يجب ألا يسبق تاريخ البداية" }); return;
  }
  if ((body.data.status === "active" || body.data.isActive === true) && effectiveEnd < today) {
    res.status(409).json({ error: "لا يمكن تفعيل إعلان انتهت صلاحيته. عدّل تاريخ الانتهاء أولاً." }); return;
  }

  if (body.data.startDate   !== undefined) updates.startDate   = body.data.startDate.toISOString();
  if (body.data.endDate     !== undefined) updates.endDate     = body.data.endDate.toISOString();
  if (body.data.price       !== undefined) {
    if (!Number.isFinite(body.data.price) || body.data.price < 0) { res.status(400).json({ error: "السعر يجب أن يكون رقماً موجباً أو صفراً" }); return; }
    updates.price = body.data.price;
  }
  if (body.data.status !== undefined) {
    updates.status = body.data.status;
  }
  if (body.data.isActive !== undefined) updates.isActive = body.data.isActive;

  // Recompute the public flag on schedule or status changes unless explicitly supplied.
  if (body.data.isActive === undefined && (dateChanged || body.data.status !== undefined)) {
    updates.isActive = (body.data.status ?? existing.status) === "active" && effectiveEnd >= today;
  }

  const actorId = `admin:${req.session.adminAccountId ?? "unknown"}`;
  const outcome = await db.transaction(async tx => {
    const [current] = await tx.select().from(adsTable).where(eq(adsTable.id, existing.id)).for("update");
    if (!current || current.updatedAt.getTime() !== existing.updatedAt.getTime()) return { error: "تغير الإعلان، حدّث القائمة وحاول مجدداً" };
    const publishing = (body.data.status ?? current.status) === "active" && (updates.isActive ?? current.isActive);
    if (publishing) {
      if ((current.approvedStartDate && current.approvedStartDate !== effectiveStart) || (current.approvedEndDate && current.approvedEndDate !== effectiveEnd)) {
        return { error: "تغيير فترة الإعلان يتطلب اعتماداً وفاتورة جديدة؛ الفاتورة القديمة تخص فترتها الأصلية" };
      }
      const [settled] = await tx.select({ id: adInvoicesTable.id }).from(adInvoicesTable)
        .where(and(eq(adInvoicesTable.adId, current.id), eq(adInvoicesTable.status, "paid"))).limit(1);
      if (!settled) return { error: "اعتمد الإعلان من إجراء إصدار الفاتورة أو التفعيل المجاني أولاً" };
      const bookingResult = await bookAdSlotsForRange(tx, {
        adId: current.id,
        restaurantId: current.restaurantId,
        cityId: current.cityId,
        kind: current.kind,
        placement: current.placement,
        startDate: effectiveStart,
        endDate: effectiveEnd,
        actorId,
        preferredSlot: parsePreferredSlot(current.preferredSlot, current.placement),
      });
      if (bookingResult.error) return { error: bookingResult.error };
    } else if (body.data.status !== undefined || body.data.isActive === false) {
      await cancelAdBookingsAndRebalance(tx, {
        adId: current.id,
        actorId,
        reason: body.data.status === "paused" ? "إيقاف الإعلان مؤقتاً من الإدارة" : "إنهاء أو تعطيل الإعلان من الإدارة",
      });
    }
    const [ad] = await tx.update(adsTable).set(updates).where(eq(adsTable.id, current.id)).returning();
    return { ad };
  });
  if (!outcome.ad) { res.status(409).json({ error: outcome.error }); return; }
  const ad = outcome.ad;

  // Always log the update, noting which fields were changed
  const changedFields = Object.keys(updates).join(", ");
  const postTasks: Promise<unknown>[] = [
    logAudit(req, "update_ad", {
      targetType: "ad",
      targetId: ad.id,
      targetName: ad.title,
      details: `تعديل إعلان — الحقول المُعدَّلة: ${changedFields || "لا شيء"}`,
    }),
  ];

  // Additional notification for status transitions
  if (body.data.status !== undefined) {
    const statusLabel = body.data.status === "active" ? "تفعيل إعلان" : body.data.status === "paused" ? "إيقاف إعلان مؤقت" : "تحديث حالة إعلان";
    if (body.data.status === "active") {
      postTasks.push(
        db.insert(branchMessagesTable).values({
          restaurantId: ad.restaurantId,
          subject: `✅ تم تفعيل إعلانك — ${ad.title} | Ad activated`,
          body: `يسعدنا إبلاغك بأن إعلانك «${ad.title}» قد تم مراجعته وتفعيله على المنصة. يمكنك الآن رؤية إعلانك نشطاً في صفحة إعلاناتك.\n\nشكراً لثقتك بمنصة سيت منيو.\n\n---\n\nYour advertisement "${ad.title}" has been reviewed and activated on Set Menu. You can now see it active on your ads page.\n\nThank you for trusting Set Menu.`,
          isRead: false,
        }),
      );
    } else if (body.data.status === "paused") {
      postTasks.push(
        db.insert(branchMessagesTable).values({
          restaurantId: ad.restaurantId,
          subject: `⏸ تم إيقاف إعلانك مؤقتاً — ${ad.title} | Ad paused`,
          body: `تم إيقاف إعلانك «${ad.title}» مؤقتاً من قِبل فريق سيت منيو. للاستفسار يرجى التواصل مع فريق الدعم.\n\n---\n\nYour advertisement "${ad.title}" has been temporarily paused by the Set Menu team. Please contact support if you have any questions.`,
          isRead: false,
        }),
      );
    }
    postTasks.push(
      logAudit(req, "update_ad_status", {
        targetType: "ad",
        targetId: ad.id,
        targetName: ad.title,
        details: `${statusLabel} — الحالة الجديدة: ${body.data.status}`,
      }),
    );
  }
  await Promise.all(postTasks);

  res.json(UpdateAdResponse.parse(ad));
});

router.delete("/admin/ads/:adId", requireAdmin(["super_admin", "ads_specialist"]), async (req, res): Promise<void> => {
  const delAdRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_ads_delete", delAdRlIp), 15, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const params = DeleteAdParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [existingAd] = await db
    .select({ id: adsTable.id, title: adsTable.title, restaurantId: adsTable.restaurantId, status: adsTable.status })
    .from(adsTable)
    .where(eq(adsTable.id, params.data.adId))
    .limit(1);
  if (!existingAd || existingAd.status === "deleted") { res.status(404).json({ error: "الإعلان غير موجود" }); return; }

  const delActorId = `admin:${req.session.adminAccountId ?? "unknown"}`;
  await db.transaction(async (tx) => {
    await cancelAdBookingsAndRebalance(tx, {
      adId: params.data.adId,
      actorId: delActorId,
      reason: "أرشفة الإعلان من الإدارة",
    });
    await tx
      .update(adInvoicesTable)
      .set({ status: "cancelled" })
      .where(and(eq(adInvoicesTable.adId, params.data.adId), eq(adInvoicesTable.status, "pending")));
    await tx
      .update(adsTable)
      .set({ status: "deleted", isActive: false, updatedAt: new Date() })
      .where(eq(adsTable.id, params.data.adId));
  });

  await logAudit(req, "archive_ad", {
    targetType: "ad",
    targetId: params.data.adId,
    targetName: existingAd.title ?? `#${params.data.adId}`,
    details: `نقل إعلان إلى الأرشيف — المنشأة #${existingAd.restaurantId}`,
  });

  res.json(DeleteAdResponse.parse({ success: true }));
});

router.get("/admin/ads/archived", requireAdmin(["super_admin", "ads_specialist"]), async (req, res): Promise<void> => {
  const rlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_ads_archived_list", rlIp), 60, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }

  const rows = await db
    .select({
      id: adsTable.id,
      restaurantId: adsTable.restaurantId,
      cityId: adsTable.cityId,
      kind: adsTable.kind,
      placement: adsTable.placement,
      imageUrl: adsTable.imageUrl,
      title: adsTable.title,
      titleEn: adsTable.titleEn,
      description: adsTable.description,
      startDate: adsTable.startDate,
      endDate: adsTable.endDate,
      price: adsTable.price,
      currency: adsTable.currency,
      status: adsTable.status,
      createdAt: adsTable.createdAt,
      archivedAt: adsTable.updatedAt,
      restaurantName: restaurantsTable.name,
      restaurantDeletedAt: restaurantsTable.deletedAt,
      cityNameAr: citiesTable.nameAr,
    })
    .from(adsTable)
    .innerJoin(restaurantsTable, eq(restaurantsTable.id, adsTable.restaurantId))
    .innerJoin(citiesTable, eq(citiesTable.id, adsTable.cityId))
    .where(eq(adsTable.status, "deleted"))
    .orderBy(desc(adsTable.updatedAt), desc(adsTable.id))
    .limit(200);

  res.json(rows.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
    archivedAt: r.archivedAt.toISOString(),
    restaurantArchived: Boolean(r.restaurantDeletedAt),
  })));
});

router.post("/admin/ads/:adId/restore", requireAdmin(["super_admin", "ads_specialist"]), async (req, res): Promise<void> => {
  const rlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_ads_restore", rlIp), 20, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const params = DeleteAdParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }

  const [ad] = await db
    .select({ id: adsTable.id, title: adsTable.title, restaurantId: adsTable.restaurantId, status: adsTable.status, endDate: adsTable.endDate })
    .from(adsTable)
    .where(eq(adsTable.id, params.data.adId))
    .limit(1);
  if (!ad) { res.status(404).json({ error: "الإعلان غير موجود" }); return; }
  if (ad.status !== "deleted") { res.status(409).json({ error: "الإعلان غير مؤرشف" }); return; }

  const [restaurant] = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name, deletedAt: restaurantsTable.deletedAt })
    .from(restaurantsTable)
    .where(eq(restaurantsTable.id, ad.restaurantId))
    .limit(1);
  if (!restaurant || restaurant.deletedAt) {
    res.status(409).json({ error: "المنشأة المرتبطة بهذا الإعلان مؤرشفة. يرجى استعادة المنشأة أولاً." });
    return;
  }

  const restoredStatus = ad.endDate < businessDate() ? "ended" : "paused";
  const [restored] = await db
    .update(adsTable)
    .set({ status: restoredStatus, isActive: false, updatedAt: new Date() })
    .where(eq(adsTable.id, ad.id))
    .returning();

  await logAudit(req, "restore_ad", {
    targetType: "ad",
    targetId: ad.id,
    targetName: ad.title,
    details: `استعادة إعلان من الأرشيف (${restoredStatus}) — المنشأة: ${restaurant.name}`,
  });

  res.json(UpdateAdResponse.parse(restored));
});

router.delete("/admin/ads/:adId/permanent", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const rlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_ads_perm_delete", rlIp), 10, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const params = DeleteAdParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }

  const [ad] = await db
    .select({ id: adsTable.id, title: adsTable.title, restaurantId: adsTable.restaurantId, status: adsTable.status })
    .from(adsTable)
    .where(eq(adsTable.id, params.data.adId))
    .limit(1);
  if (!ad) { res.status(404).json({ error: "الإعلان غير موجود" }); return; }
  if (ad.status !== "deleted") {
    res.status(409).json({ error: "يجب أرشفة الإعلان أولاً قبل الحذف النهائي." });
    return;
  }

  await db.transaction(async (tx) => {
    await tx.delete(adInvoicesTable).where(eq(adInvoicesTable.adId, ad.id));
    await tx.delete(adsTable).where(eq(adsTable.id, ad.id));
  });

  await logAudit(req, "permanent_delete_ad", {
    targetType: "ad",
    targetId: ad.id,
    targetName: ad.title,
    details: `حذف نهائي لإعلان مؤرشف — المنشأة #${ad.restaurantId}`,
  });

  res.json({ ok: true });
});

router.get("/admin/ad-invoices", requireAdmin(["super_admin", "ads_specialist"]), async (req, res): Promise<void> => {
  const adInvRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_ad_invoices_list", adInvRlIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const rawAdInvRestId = req.query.restaurantId ? String(req.query.restaurantId).trim() : null;
  const filterRestaurantId = rawAdInvRestId ? (/^\d+$/.test(rawAdInvRestId) ? parseInt(rawAdInvRestId, 10) : null) : null;
  if (rawAdInvRestId && (filterRestaurantId === null || filterRestaurantId <= 0)) {
    res.status(400).json({ error: "restaurantId يجب أن يكون رقماً صحيحاً موجباً" }); return;
  }
  const filterStatus = typeof req.query.status === "string" && req.query.status.trim() ? req.query.status.trim() : null;
  const rawSearch = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const escapedSearch = rawSearch ? rawSearch.replace(/[%_\\]/g, "\\$&") : "";
  const rawInvLimit  = parseInt(String(req.query.limit  ?? "200"), 10);
  const rawInvOffset = parseInt(String(req.query.offset ?? "0"),   10);
  const invLimit  = Number.isFinite(rawInvLimit)  && rawInvLimit  > 0 ? Math.min(rawInvLimit, 500) : 200;
  const invOffset = Number.isFinite(rawInvOffset) && rawInvOffset >= 0 ? rawInvOffset : 0;

  const rawFromDate = (typeof req.query.dateFrom === "string" ? req.query.dateFrom.trim() : null) ?? (typeof req.query.fromDate === "string" ? req.query.fromDate.trim() : null);
  const rawToDate   = (typeof req.query.dateTo   === "string" ? req.query.dateTo.trim()   : null) ?? (typeof req.query.toDate   === "string" ? req.query.toDate.trim()   : null);
  const isValidAdDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
  if (rawFromDate && !isValidAdDate(rawFromDate)) { res.status(400).json({ error: "dateFrom يجب أن يكون بصيغة YYYY-MM-DD" }); return; }
  if (rawToDate   && !isValidAdDate(rawToDate))   { res.status(400).json({ error: "dateTo يجب أن يكون بصيغة YYYY-MM-DD" });   return; }
  const fromDateValid = rawFromDate || null;
  const toDateValid   = rawToDate   || null;

  const validAdInvSorts: Record<string, ReturnType<typeof desc>> = {
    createdAt: desc(adInvoicesTable.createdAt),
    dueDate: desc(adInvoicesTable.dueDate),
    amount: desc(effectiveInvoiceAmount(adInvoicesTable)),
  };
  const rawAdInvSort = typeof req.query.sort === "string" ? req.query.sort.trim() : "createdAt";
  if (rawAdInvSort && !validAdInvSorts[rawAdInvSort]) {
    res.status(400).json({ error: `sort غير صالح. القيم المتاحة: ${Object.keys(validAdInvSorts).join(", ")}` }); return;
  }
  const adInvOrderBy = validAdInvSorts[rawAdInvSort] ?? validAdInvSorts.createdAt;

  if (filterStatus && !["pending", "paid", "cancelled", "overdue"].includes(filterStatus)) {
    res.status(400).json({ error: `قيمة status غير صالحة. القيم المتاحة: pending, paid, cancelled, overdue` }); return;
  }

  // Dedicated ownerName / ownerEmail filters
  const filterAdOwnerName  = typeof req.query.ownerName  === "string" && req.query.ownerName.trim()  ? req.query.ownerName.trim()  : null;
  const filterAdOwnerEmail = typeof req.query.ownerEmail === "string" && req.query.ownerEmail.trim() ? req.query.ownerEmail.trim() : null;

  const conditions = [ne(adInvoicesTable.status, "deleted")];
  if (filterRestaurantId !== null) conditions.push(eq(adInvoicesTable.restaurantId, filterRestaurantId));
  if (filterStatus === "overdue") {
    const overdueToday = new Date().toISOString().slice(0, 10);
    conditions.push(
      eq(adInvoicesTable.status, "pending"),
      sql`${adInvoicesTable.dueDate} < ${overdueToday}::date`,
    );
  } else if (filterStatus) {
    conditions.push(eq(adInvoicesTable.status, filterStatus as "pending" | "paid" | "cancelled"));
  }
  if (escapedSearch) conditions.push(sql`(${restaurantsTable.name} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${restaurantsTable.phone} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${adInvoicesTable.notes} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${adsTable.title} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${ownerAccountsTable.name} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${ownerAccountsTable.email} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${ownerAccountsTable.phone} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\')`);
  if (filterAdOwnerName)  conditions.push(sql`${ownerAccountsTable.name}  ILIKE ${"%" + filterAdOwnerName.replace(/[%_\\]/g, "\\$&")  + "%"} ESCAPE '\\'`);
  if (filterAdOwnerEmail) conditions.push(sql`${ownerAccountsTable.email} ILIKE ${"%" + filterAdOwnerEmail.replace(/[%_\\]/g, "\\$&") + "%"} ESCAPE '\\'`);
  if (fromDateValid) conditions.push(sql`${adInvoicesTable.dueDate} >= ${fromDateValid}`);
  if (toDateValid)   conditions.push(sql`${adInvoicesTable.dueDate} <= ${toDateValid}`);
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  // Both queries join ownerAccountsTable because search/filter can reference it
  const [rows, [{ total: invTotal }]] = await Promise.all([
    db
      .select({
        id: adInvoicesTable.id,
        placement: adInvoicesTable.placement,
        isComplimentary: adInvoicesTable.isComplimentary,
        adId: adInvoicesTable.adId,
        restaurantId: adInvoicesTable.restaurantId,
        amount: effectiveInvoiceAmount(adInvoicesTable),
        currency: adInvoicesTable.currency,
        discount: adInvoicesTable.discount,
        status: adInvoicesTable.status,
        dueDate: adInvoicesTable.dueDate,
        paidAt: adInvoicesTable.paidAt,
        notes: adInvoicesTable.notes,
        createdAt: adInvoicesTable.createdAt,
        restaurantName: restaurantsTable.name,
        restaurantNameEn: restaurantsTable.nameEn,
        restaurantPhone: restaurantsTable.phone,
        adTitle: adsTable.title,
        adTitleEn: adsTable.titleEn,
        ownerName: ownerAccountsTable.name,
        ownerEmail: ownerAccountsTable.email,
        ownerPhone: ownerAccountsTable.phone,
      })
      .from(adInvoicesTable)
      .innerJoin(restaurantsTable, eq(restaurantsTable.id, adInvoicesTable.restaurantId))
      .innerJoin(adsTable, eq(adsTable.id, adInvoicesTable.adId))
      .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
      .where(whereClause)
      .orderBy(adInvOrderBy)
      .limit(invLimit)
      .offset(invOffset),
    db
      .select({ total: count() })
      .from(adInvoicesTable)
      .innerJoin(restaurantsTable, eq(restaurantsTable.id, adInvoicesTable.restaurantId))
      .innerJoin(adsTable, eq(adsTable.id, adInvoicesTable.adId))
      .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
      .where(whereClause),
  ]);

  res.setHeader("X-Total-Count", String(invTotal));
  res.json(ListAdInvoicesResponse.parse(rows.map((r) => ({
    ...r,
    discount: r.discount ?? undefined,
    restaurantPhone: r.restaurantPhone ?? null,
    ownerName: r.ownerName ?? null,
    ownerEmail: r.ownerEmail ?? null,
    ownerPhone: r.ownerPhone ?? null,
    notesEn: invoiceNote(r.notes, "en", r.adTitle, r.adTitleEn),
    dueDate: r.dueDate ? String(r.dueDate).slice(0, 10) : null,
    createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt,
    paidAt: r.paidAt instanceof Date ? r.paidAt.toISOString() : r.paidAt,
  }))));
});

router.post("/admin/ad-invoices", requireAdmin(["super_admin", "ads_specialist"]), async (req, res): Promise<void> => {
  const postAdInvRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_ad_invoices_post", postAdInvRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const body = CreateAdInvoiceBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  if ((body.data.isComplimentary || body.data.startDate !== undefined) && req.session.adminRole !== "super_admin") {
    res.status(403).json({ error: "التفعيل المجاني وتحديد تاريخ الاعتماد متاحان للمشرف العام فقط" }); return;
  }
  if (body.data.isComplimentary && (!body.data.approveAd || body.data.discount)) {
    res.status(400).json({ error: "التفعيل المجاني إجراء اعتماد مستقل ولا يُجمع مع خصم آخر" }); return;
  }
  if (!Number.isFinite(body.data.amount) || body.data.amount < 0 || (!body.data.isComplimentary && body.data.amount === 0) || body.data.amount > 1000000) {
    res.status(400).json({ error: "المبلغ يجب أن يكون أكبر من صفر ولا يتجاوز مليون ريال" }); return;
  }
  if (body.data.notes && body.data.notes.length > 500) {
    res.status(400).json({ error: "الملاحظات لا تتجاوز 500 حرف" }); return;
  }
  if (body.data.discount !== undefined && req.session.adminRole !== "super_admin") {
    res.status(403).json({ error: "الخصم متاح للإدارة العليا فقط" }); return;
  }
  const discount = body.data.discount ? calculateInvoiceDiscount(body.data.amount, body.data.discount) : null;
  const currency = "SAR";
  if (body.data.currency && body.data.currency !== currency) {
    res.status(400).json({ error: "تصدر فواتير الإعلانات الجديدة بالريال السعودي SAR" }); return;
  }
  const currencyError = await validatePriceCurrency(currency);
  if (currencyError) { res.status(400).json({ error: currencyError }); return; }
  if (body.data.discount && !discount) {
    res.status(400).json({ error: "قيمة الخصم غير صالحة أو تتجاوز المبلغ الأصلي" }); return;
  }

  // Verify restaurant exists, is approved, and not deleted
  const [adRestaurant] = await db
    .select({ id: restaurantsTable.id, approvalStatus: restaurantsTable.approvalStatus })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, body.data.restaurantId), isNull(restaurantsTable.deletedAt)))
    .limit(1);
  if (!adRestaurant) {
    res.status(404).json({ error: "المطعم غير موجود" }); return;
  }
  if (adRestaurant.approvalStatus !== "approved") {
    res.status(400).json({ error: "لا يمكن إنشاء فاتورة إعلان لمطعم لم يُعتمد بعد" }); return;
  }

  // Verify ad exists and belongs to this restaurant
  const [ad] = await db
    .select({ id: adsTable.id, restaurantId: adsTable.restaurantId })
    .from(adsTable)
    .where(eq(adsTable.id, body.data.adId))
    .limit(1);
  if (!ad) {
    res.status(404).json({ error: "الإعلان غير موجود" }); return;
  }
  if (ad.restaurantId !== body.data.restaurantId) {
    res.status(400).json({ error: "الإعلان لا ينتمي لهذا المطعم" }); return;
  }

  // Different placements must have independent invoices, even in the same billing period.
  // firstOfNextMonth() returns a string like "YYYY-MM-DD"
  const nextDueDateStr: string = firstOfNextMonth();
  const [existingAdPending] = await db
    .select({ id: adInvoicesTable.id })
    .from(adInvoicesTable)
    .where(and(
      eq(adInvoicesTable.restaurantId, body.data.restaurantId),
      eq(adInvoicesTable.adId, body.data.adId),
      eq(adInvoicesTable.status, "pending"),
      sql`DATE(${adInvoicesTable.dueDate}) = ${nextDueDateStr}`,
    ))
    .limit(1);
  if (existingAdPending) {
    res.status(409).json({ error: "يوجد فاتورة إعلان معلقة بالفعل لهذا المطعم في نفس فترة الفوترة" }); return;
  }

  // Allow admin to create an already-paid ad invoice (e.g. retroactive billing) or 0 SAR complimentary approval.
  // Standard paid ad approvals issue a pending invoice awaiting payment.
  const rawAdInvStatus = typeof (req.body as Record<string, unknown>).status === "string" ? (req.body as Record<string, unknown>).status as string : null;
  const adInvStatus = body.data.isComplimentary || rawAdInvStatus === "paid" ? "paid" : rawAdInvStatus === "cancelled" ? "cancelled" : "pending";
  const adInvPaidAt = !body.data.isComplimentary && adInvStatus === "paid" ? new Date() : null;

  const result = await db.transaction(async tx => {
    // Serialize issuance per venue, and lock the ad before approving it.
    const [venue] = await tx.select({ name: restaurantsTable.name, approvalStatus: restaurantsTable.approvalStatus, deletedAt: restaurantsTable.deletedAt, latitude: restaurantsTable.latitude, longitude: restaurantsTable.longitude, cityId: restaurantsTable.cityId, kind: restaurantsTable.kind })
      .from(restaurantsTable).where(eq(restaurantsTable.id, body.data.restaurantId)).for("update");
    if (!venue || venue.deletedAt || venue.approvalStatus !== "approved") return { error: "المنشأة غير معتمدة", status: 409 as const };
    const [currentAd] = await tx.select().from(adsTable).where(eq(adsTable.id, body.data.adId)).for("update");
    if (!currentAd || currentAd.restaurantId !== body.data.restaurantId) return { error: "الإعلان غير موجود لهذه المنشأة", status: 404 as const };
    const today = businessDate();
    const startDate = body.data.startDate?.toISOString().slice(0, 10) ?? currentAd.startDate;
    if (body.data.startDate && startDate < today) return { error: "تاريخ البدء يجب أن يكون اليوم أو لاحقاً", status: 400 as const };
    if (body.data.approveAd && (currentAd.status === "active" || currentAd.status === "ended" || currentAd.endDate < today || currentAd.endDate < startDate)) {
      return { error: "لا يمكن اعتماد إعلان نشط بالفعل أو خارج فترة صلاحيته", status: 409 as const };
    }
    if (body.data.approveAd && currentAd.placement === "map" &&
      (venue.latitude == null || venue.longitude == null || !Number.isFinite(Number(venue.latitude)) || !Number.isFinite(Number(venue.longitude)) || Math.abs(Number(venue.latitude)) > 90 || Math.abs(Number(venue.longitude)) > 180)) {
      return { error: "أضف إحداثيات صحيحة للمنشأة قبل اعتماد إعلان الخريطة", status: 409 as const };
    }
    const invoiceActorId = `admin:${req.session.adminAccountId ?? "unknown"}`;
    let slotBookingInfo: { confirmedDays: number; waitlistedDays: number; firstSlotOrder: number | null } | null = null;
    if (body.data.approveAd) {
      const bookingResult = await bookAdSlotsForRange(tx, {
        adId: currentAd.id,
        restaurantId: currentAd.restaurantId,
        cityId: venue.cityId,
        kind: venue.kind,
        placement: currentAd.placement,
        startDate,
        endDate: currentAd.endDate,
        actorId: invoiceActorId,
        preferredSlot: parsePreferredSlot(currentAd.preferredSlot, currentAd.placement),
      });
      if (bookingResult.error) return { error: bookingResult.error, status: 409 as const };
      if (bookingResult.booked) {
        slotBookingInfo = {
          confirmedDays: bookingResult.confirmedDays,
          waitlistedDays: bookingResult.waitlistedDays,
          firstSlotOrder: bookingResult.firstSlotOrder,
        };
      }
    }
    const [duplicate] = await tx.select({ id: adInvoicesTable.id }).from(adInvoicesTable).where(and(
      eq(adInvoicesTable.restaurantId, body.data.restaurantId), eq(adInvoicesTable.status, "pending"),
      eq(adInvoicesTable.adId, body.data.adId),
      sql`DATE(${adInvoicesTable.dueDate}) = ${nextDueDateStr}`,
    )).limit(1);
    if (duplicate) return { error: "توجد فاتورة إعلان معلقة لهذه الفترة", status: 409 as const };
    const [invoice] = await tx
    .insert(adInvoicesTable)
    .values({
      adId: body.data.adId,
      restaurantId: body.data.restaurantId,
      amount: body.data.isComplimentary ? 0 : body.data.amount,
      currency,
      discount,
      placement: currentAd.placement,
      isComplimentary: body.data.isComplimentary,
      dueDate: firstOfNextMonth(),
      notes: [body.data.notes, `نوع الإعلان: ${currentAd.placement === "map" ? "إعلان الخريطة" : currentAd.placement === "priority" ? "إعلان الظهور الأول" : "إعلان الصفحة"}`,
        `${startDate} → ${currentAd.endDate}`, ...(body.data.isComplimentary ? ["تفعيل مجاني معتمد من المشرف العام"] : [])].filter(Boolean).join("\n"),
      status: adInvStatus,
      ...(!body.data.isComplimentary && adInvPaidAt ? { paidAt: adInvPaidAt } : {}),
    })
    .returning();
    const amount = invoiceAmount(invoice);
    if (body.data.approveAd) {
      await tx.update(adsTable).set({ status: "active", isActive: true, startDate, approvedStartDate: startDate, approvedEndDate: currentAd.endDate,
        cityId: venue.cityId, kind: venue.kind, currency: "SAR", price: body.data.isComplimentary ? 0 : Math.round(amount) }).where(eq(adsTable.id, currentAd.id));
      await logAudit(req, "update_ad", { targetType: "ad", targetId: currentAd.id, targetName: currentAd.title, details: "اعتماد الإعلان وإصدار فاتورته في عملية واحدة" }, tx);
    }
    const subject = adInvStatus === "paid" ? "تمت تسوية فاتورة إعلانك" : adInvStatus === "cancelled" ? "تم إلغاء فاتورة إعلانك" : "فاتورة إعلان جديدة";
    const slotLine = slotBookingInfo
      ? (slotBookingInfo.waitlistedDays > 0 && slotBookingInfo.confirmedDays === 0
          ? "الحالة: في قائمة الانتظار — سيُرقّى تلقائياً فور شغور خانة"
          : slotBookingInfo.waitlistedDays > 0
            ? `الخانة المؤكدة: #${slotBookingInfo.firstSlotOrder ?? 1} (${slotBookingInfo.confirmedDays} يوم) + قائمة انتظار (${slotBookingInfo.waitlistedDays} يوم)`
            : `الخانة المؤكدة: #${slotBookingInfo.firstSlotOrder ?? 1}`)
      : null;
    const message = [
      `فاتورة إعلان «${currentAd.title}» لمنشأتك «${venue.name}».`,
      `المبلغ النهائي: ${amount.toFixed(2)} ${invoice.currency}`,
      `تاريخ الاستحقاق: ${firstOfNextMonth()}`,
      ...(slotLine ? [slotLine] : []),
    ].join("\n");
    // Explicit shared columns also support legacy message tables.
    await tx.execute(sql`INSERT INTO set_menu_branch_messages (restaurant_id, subject, body, is_read)
      VALUES (${body.data.restaurantId}, ${subject}, ${message}, false)`);
    await logAudit(req, "create_ad_invoice", { targetType: "invoice", targetId: invoice.id, targetName: currentAd.title,
      details: JSON.stringify({ subtotal: invoice.amount, amount, discount, currency: invoice.currency, approved: !!body.data.approveAd }) }, tx);
    return { invoice };
  });
  if (result.status !== undefined) { res.status(result.status).json({ error: result.error }); return; }
  const { invoice } = result;

  const [row] = await db
    .select({
      id: adInvoicesTable.id,
      placement: adInvoicesTable.placement,
      isComplimentary: adInvoicesTable.isComplimentary,
      adId: adInvoicesTable.adId,
      restaurantId: adInvoicesTable.restaurantId,
      amount: adInvoicesTable.amount,
      currency: adInvoicesTable.currency,
      discount: adInvoicesTable.discount,
      status: adInvoicesTable.status,
      dueDate: adInvoicesTable.dueDate,
      paidAt: adInvoicesTable.paidAt,
      notes: adInvoicesTable.notes,
      createdAt: adInvoicesTable.createdAt,
      restaurantName: restaurantsTable.name,
      restaurantNameEn: restaurantsTable.nameEn,
      adTitle: adsTable.title,
      adTitleEn: adsTable.titleEn,
    })
    .from(adInvoicesTable)
    .innerJoin(restaurantsTable, eq(restaurantsTable.id, adInvoicesTable.restaurantId))
    .innerJoin(adsTable, eq(adsTable.id, adInvoicesTable.adId))
    .where(eq(adInvoicesTable.id, invoice.id));

  res.status(201).json(UpdateAdInvoiceResponse.parse({ ...row, amount: invoiceAmount(invoice), discount: discount ?? undefined,
    notesEn: invoiceNote(row?.notes ?? null, "en", row?.adTitle, row?.adTitleEn),
    paidAt: row?.paidAt instanceof Date ? row.paidAt.toISOString() : row?.paidAt,
    createdAt: row?.createdAt instanceof Date ? row.createdAt.toISOString() : row?.createdAt }));
});

router.patch("/admin/ad-invoices/:invoiceId", requireAdmin(["super_admin", "ads_specialist"]), async (req, res): Promise<void> => {
  const patchAdInvRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_ad_invoices_patch", patchAdInvRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const params = UpdateAdInvoiceParams.safeParse(req.params);
  const body = UpdateAdInvoiceBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message : params.error.message });
    return;
  }

  if (body.data.notes !== undefined && body.data.notes.length > 500) {
    res.status(400).json({ error: "الملاحظات لا تتجاوز 500 حرف" }); return;
  }

  if (body.data.status !== "paid" && body.data.status !== "cancelled") {
    res.status(400).json({ error: "حالة الفاتورة غير صالحة" }); return;
  }
  const updates: Record<string, unknown> = { status: body.data.status };
  if (body.data.notes !== undefined) updates.notes = body.data.notes;
  if (body.data.status === "paid") updates.paidAt = new Date();

  const [row] = await db
    .update(adInvoicesTable)
    .set(updates)
    .where(pendingInvoiceUpdate(adInvoicesTable, params.data.invoiceId, body.data.status, body.data.expectedAmount))
    .returning();

  if (!row) {
    const [existing] = await db.select({ id: adInvoicesTable.id }).from(adInvoicesTable).where(eq(adInvoicesTable.id, params.data.invoiceId));
    res.status(existing ? 409 : 404).json({ error: existing ? "تغيّرت حالة الفاتورة أو مبلغها؛ راجع الفاتورة وحاول مجدداً" : "الفاتورة غير موجودة", code: existing ? "INVOICE_CHANGED" : "INVOICE_NOT_FOUND" }); return;
  }

  const [joined] = await db
    .select({
      restaurantName: restaurantsTable.name,
      adTitle: adsTable.title,
      ownerName: ownerAccountsTable.name,
      ownerEmail: ownerAccountsTable.email,
    })
    .from(adInvoicesTable)
    .innerJoin(restaurantsTable, eq(restaurantsTable.id, adInvoicesTable.restaurantId))
    .innerJoin(adsTable, eq(adsTable.id, adInvoicesTable.adId))
    .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
    .where(eq(adInvoicesTable.id, params.data.invoiceId));

  // Notify the restaurant owner when an ad invoice status changes
  if (body.data.status === "paid" || body.data.status === "cancelled") {
    const subject = body.data.status === "paid" ? "تمت تسوية فاتورة إعلانك" : "تم إلغاء فاتورة إعلانك";
    const message = body.data.status === "paid"
      ? `تم تأكيد تسوية فاتورة الإعلان «${joined?.adTitle ?? ""}» الخاصة بمنشأتك بمبلغ ${invoiceAmount(row).toFixed(2)} ${row.currency}.`
      : `تم إلغاء فاتورة الإعلان «${joined?.adTitle ?? ""}» الخاصة بمنشأتك من قِبل الإدارة.`;
    await db.execute(sql`INSERT INTO ${branchMessagesTable} (restaurant_id, subject, body, is_read)
      VALUES (${row.restaurantId}, ${subject}, ${message}, false)`)
      .catch(err => req.log.error({ err, invoiceId: row.id }, "Could not send ad invoice settlement notice"));
  }

  const statusLabelAdInv = body.data.status === "paid" ? "سداد فاتورة إعلان" : "إلغاء فاتورة إعلان";
  await logAudit(req, `ad_invoice_${body.data.status}`, {
    targetType: "invoice",
    targetId: row.id,
    targetName: joined?.adTitle ?? `#${params.data.invoiceId}`,
    details: `${statusLabelAdInv} — ${joined?.restaurantName ?? ""} — ${invoiceAmount(row).toFixed(2)} USD`,
  });

  res.json(UpdateAdInvoiceResponse.parse({
    ...row,
    amount: invoiceAmount(row),
    discount: row.discount ?? undefined,
    restaurantName: joined?.restaurantName ?? "",
    adTitle: joined?.adTitle ?? "",
    ownerName: joined?.ownerName ?? null,
    ownerEmail: joined?.ownerEmail ?? null,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
    paidAt: row.paidAt instanceof Date ? row.paidAt.toISOString() : row.paidAt,
  }));
});

router.get("/admin/subscription-invoices", requireAdmin(["super_admin", "finance_manager"]), async (req, res): Promise<void> => {
  const adsSubInvRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_sub_invoices_ads", adsSubInvRlIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const filterRestaurantId = req.query.restaurantId ? parseInt(String(req.query.restaurantId), 10) : null;
  const filterStatus = typeof req.query.status === "string" && req.query.status.trim() ? req.query.status.trim() : null;
  const rawSearch = typeof req.query.search === "string" ? req.query.search.trim() : "";
  if (filterRestaurantId !== null && isNaN(filterRestaurantId)) {
    res.status(400).json({ error: "restaurantId غير صالح" }); return;
  }
  const escapedSearch = rawSearch ? rawSearch.replace(/[%_\\]/g, "\\$&") : "";
  const rawSubLimit  = parseInt(String(req.query.limit  ?? "200"), 10);
  const rawSubOffset = parseInt(String(req.query.offset ?? "0"),   10);
  const subLimit  = Number.isFinite(rawSubLimit)  && rawSubLimit  > 0 ? Math.min(rawSubLimit, 500) : 200;
  const subOffset = Number.isFinite(rawSubOffset) && rawSubOffset >= 0 ? rawSubOffset : 0;

  const rawSubFromDate = (typeof req.query.dateFrom === "string" ? req.query.dateFrom.trim() : null) ?? (typeof req.query.fromDate === "string" ? req.query.fromDate.trim() : null);
  const rawSubToDate   = (typeof req.query.dateTo   === "string" ? req.query.dateTo.trim()   : null) ?? (typeof req.query.toDate   === "string" ? req.query.toDate.trim()   : null);
  const subFromDateValid = rawSubFromDate && /^\d{4}-\d{2}-\d{2}$/.test(rawSubFromDate) ? rawSubFromDate : null;
  const subToDateValid   = rawSubToDate   && /^\d{4}-\d{2}-\d{2}$/.test(rawSubToDate)   ? rawSubToDate   : null;

  const subConditions = [ne(subscriptionInvoicesTable.status, "deleted")];
  if (filterRestaurantId !== null) subConditions.push(eq(subscriptionInvoicesTable.restaurantId, filterRestaurantId));
  if (filterStatus === "overdue") {
    subConditions.push(eq(subscriptionInvoicesTable.status, "pending"), sql`${subscriptionInvoicesTable.dueDate} < ${businessDate()}::date`);
  } else if (filterStatus) subConditions.push(eq(subscriptionInvoicesTable.status, filterStatus as "pending" | "paid" | "cancelled"));
  if (escapedSearch) subConditions.push(sql`(${restaurantsTable.name} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${subscriptionInvoicesTable.notes} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\')`);
  if (subFromDateValid) subConditions.push(sql`${subscriptionInvoicesTable.dueDate} >= ${subFromDateValid}`);
  if (subToDateValid)   subConditions.push(sql`${subscriptionInvoicesTable.dueDate} <= ${subToDateValid}`);
  const subWhere = subConditions.length > 0 ? and(...subConditions) : undefined;

  const [rows, [{ total: subTotal }]] = await Promise.all([
    db
      .select({
        id: subscriptionInvoicesTable.id,
        restaurantId: subscriptionInvoicesTable.restaurantId,
        amount: effectiveInvoiceAmount(subscriptionInvoicesTable),
        currency: subscriptionInvoicesTable.currency,
        taxInclusive: subscriptionInvoicesTable.taxInclusive,
        discount: subscriptionInvoicesTable.discount,
        period: monthlyBillingInvoicesTable,
        status: subscriptionInvoicesTable.status,
        dueDate: subscriptionInvoicesTable.dueDate,
        paidAt: subscriptionInvoicesTable.paidAt,
        notes: subscriptionInvoicesTable.notes,
        createdAt: subscriptionInvoicesTable.createdAt,
        restaurantName: restaurantsTable.name,
        ownerName: ownerAccountsTable.name,
        ownerEmail: ownerAccountsTable.email,
      })
      .from(subscriptionInvoicesTable)
      .innerJoin(restaurantsTable, eq(restaurantsTable.id, subscriptionInvoicesTable.restaurantId))
      .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
      .leftJoin(monthlyBillingInvoicesTable, eq(monthlyBillingInvoicesTable.invoiceId, subscriptionInvoicesTable.id))
      .where(subWhere)
      .orderBy(desc(subscriptionInvoicesTable.createdAt))
      .limit(subLimit)
      .offset(subOffset),
    db
      .select({ total: count() })
      .from(subscriptionInvoicesTable)
      .innerJoin(restaurantsTable, eq(restaurantsTable.id, subscriptionInvoicesTable.restaurantId))
      .where(subWhere),
  ]);

  res.setHeader("X-Total-Count", String(subTotal));
  res.json(ListSubscriptionInvoicesResponse.parse(rows.map((r) => ({
    ...r,
    ...(r.period ?? {}),
    dailyRate: r.period?.dailyRate ?? r.period?.dailyRateUsd ?? undefined,
    currency: r.currency,
    id: r.id,
    discount: r.discount ?? undefined,
    ownerName: r.ownerName ?? null,
    ownerEmail: r.ownerEmail ?? null,
    createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt,
    paidAt: r.paidAt instanceof Date ? r.paidAt.toISOString() : r.paidAt,
  }))));
});

router.post("/admin/subscription-invoices", requireAdmin(["super_admin", "finance_manager"]), async (req, res): Promise<void> => {
  res.status(409).json({ error: "Subscription invoices are generated from completed monthly usage." });
});

router.patch("/admin/subscription-invoices/:invoiceId", requireAdmin(["super_admin", "finance_manager"]), async (req, res): Promise<void> => {
  const adsSubInvPatchRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("ads_sub_inv_patch", adsSubInvPatchRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const params = UpdateSubscriptionInvoiceParams.safeParse(req.params);
  const body = UpdateSubscriptionInvoiceBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message : params.error.message });
    return;
  }

  // Fetch invoice first to get restaurantId and notes for subscription activation
  const [existing] = await db
    .select({ restaurantId: subscriptionInvoicesTable.restaurantId, notes: subscriptionInvoicesTable.notes, amount: subscriptionInvoicesTable.amount, status: subscriptionInvoicesTable.status, discount: subscriptionInvoicesTable.discount })
    .from(subscriptionInvoicesTable)
    .where(eq(subscriptionInvoicesTable.id, params.data.invoiceId))
    .limit(1);

  if (!existing) { res.status(404).json({ error: "الفاتورة غير موجودة" }); return; }

  if (existing.status !== "pending" || (body.data.status !== "paid" && body.data.status !== "cancelled")) {
    res.status(409).json({ error: "يمكن تسوية الفواتير المعلقة فقط", code: "INVOICE_CHANGED" }); return;
  }
  if (body.data.amount !== undefined && body.data.amount !== existing.amount) {
    res.status(409).json({ error: "لا يمكن تعديل المبلغ الأصلي للفاتورة / The original invoice subtotal cannot be changed." }); return;
  }

  if (body.data.notes !== undefined && body.data.notes.length > 500) {
    res.status(400).json({ error: "الملاحظات لا تتجاوز 500 حرف" }); return;
  }
  const updates: Record<string, unknown> = { status: body.data.status };
  if (body.data.notes !== undefined) updates.notes = body.data.notes;
  if (body.data.status === "paid") updates.paidAt = new Date();

  const [settled] = await db.update(subscriptionInvoicesTable).set(updates)
    .where(pendingInvoiceUpdate(subscriptionInvoicesTable, params.data.invoiceId, body.data.status, body.data.expectedAmount))
    .returning({ id: subscriptionInvoicesTable.id });
  if (!settled) {
    res.status(409).json({ error: "تغيّرت حالة الفاتورة أو مبلغها؛ راجع الفاتورة وحاول مجدداً", code: "INVOICE_CHANGED" }); return;
  }

  const [row] = await db
    .select({
      id: subscriptionInvoicesTable.id,
      restaurantId: subscriptionInvoicesTable.restaurantId,
      amount: effectiveInvoiceAmount(subscriptionInvoicesTable),
      discount: subscriptionInvoicesTable.discount,
      status: subscriptionInvoicesTable.status,
      dueDate: subscriptionInvoicesTable.dueDate,
      paidAt: subscriptionInvoicesTable.paidAt,
      notes: subscriptionInvoicesTable.notes,
      createdAt: subscriptionInvoicesTable.createdAt,
      restaurantName: restaurantsTable.name,
      ownerName: ownerAccountsTable.name,
      ownerEmail: ownerAccountsTable.email,
    })
    .from(subscriptionInvoicesTable)
    .innerJoin(restaurantsTable, eq(restaurantsTable.id, subscriptionInvoicesTable.restaurantId))
    .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
    .where(eq(subscriptionInvoicesTable.id, params.data.invoiceId));

  const statusLabelSubInv = body.data.status === "paid" ? "سداد فاتورة اشتراك" : "إلغاء فاتورة اشتراك";
  await logAudit(req, `subscription_invoice_${body.data.status}`, {
    targetType: "invoice",
    targetId: params.data.invoiceId,
    targetName: row?.restaurantName ?? `#${params.data.invoiceId}`,
    details: `${statusLabelSubInv} — ${row?.amount.toFixed(2) ?? "?"} USD`,
  });

  res.json(UpdateSubscriptionInvoiceResponse.parse({
    ...row,
    discount: row?.discount ?? undefined,
    ownerName: row?.ownerName ?? null,
    ownerEmail: row?.ownerEmail ?? null,
    createdAt: row?.createdAt instanceof Date ? row.createdAt.toISOString() : row?.createdAt,
    paidAt: row?.paidAt instanceof Date ? row.paidAt.toISOString() : row?.paidAt,
  }));
});

router.delete("/admin/ad-invoices/:invoiceId", requireAdmin(["super_admin", "ads_specialist"]), async (req, res): Promise<void> => {
  const delAdInvRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_ad_invoices_delete", delAdInvRlIp), 15, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const params = UpdateAdInvoiceParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }

  const [existing] = await db.select({ id: adInvoicesTable.id, status: adInvoicesTable.status })
    .from(adInvoicesTable).where(eq(adInvoicesTable.id, params.data.invoiceId)).limit(1);
  if (!existing || existing.status === "deleted") { res.status(404).json({ error: "الفاتورة غير موجودة" }); return; }

  await db.update(adInvoicesTable).set({ status: "deleted" }).where(eq(adInvoicesTable.id, params.data.invoiceId));
  await logAudit(req, "archive_ad_invoice", {
    targetType: "invoice",
    targetId: params.data.invoiceId,
    targetName: `فاتورة إعلان #${params.data.invoiceId}`,
    details: "نقل فاتورة إعلان إلى الأرشيف",
  });
  res.json({ ok: true });
});

router.get("/admin/ad-invoices/archived", requireAdmin(["super_admin", "ads_specialist"]), async (req, res): Promise<void> => {
  const rlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_ad_invoices_archived", rlIp), 60, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }

  const rows = await db
    .select({
      id: adInvoicesTable.id,
      adId: adInvoicesTable.adId,
      restaurantId: adInvoicesTable.restaurantId,
      amount: effectiveInvoiceAmount(adInvoicesTable),
      currency: adInvoicesTable.currency,
      dueDate: adInvoicesTable.dueDate,
      paidAt: adInvoicesTable.paidAt,
      notes: adInvoicesTable.notes,
      createdAt: adInvoicesTable.createdAt,
      restaurantName: restaurantsTable.name,
      adTitle: adsTable.title,
      placement: adInvoicesTable.placement,
    })
    .from(adInvoicesTable)
    .innerJoin(restaurantsTable, eq(restaurantsTable.id, adInvoicesTable.restaurantId))
    .innerJoin(adsTable, eq(adsTable.id, adInvoicesTable.adId))
    .where(eq(adInvoicesTable.status, "deleted"))
    .orderBy(desc(adInvoicesTable.id))
    .limit(200);

  res.json(rows.map((r) => ({
    ...r,
    amount: Number(r.amount),
    paidAt: r.paidAt ? r.paidAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
  })));
});

router.post("/admin/ad-invoices/:invoiceId/restore", requireAdmin(["super_admin", "ads_specialist"]), async (req, res): Promise<void> => {
  const rlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_ad_invoices_restore", rlIp), 20, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const params = UpdateAdInvoiceParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }

  const [existing] = await db
    .select({ id: adInvoicesTable.id, status: adInvoicesTable.status, paidAt: adInvoicesTable.paidAt })
    .from(adInvoicesTable)
    .where(eq(adInvoicesTable.id, params.data.invoiceId))
    .limit(1);
  if (!existing) { res.status(404).json({ error: "الفاتورة غير موجودة" }); return; }
  if (existing.status !== "deleted") { res.status(409).json({ error: "الفاتورة غير مؤرشفة" }); return; }

  const nextStatus = existing.paidAt ? "paid" : "pending";
  await db.update(adInvoicesTable).set({ status: nextStatus }).where(eq(adInvoicesTable.id, existing.id));
  await logAudit(req, "restore_ad_invoice", {
    targetType: "invoice",
    targetId: existing.id,
    targetName: `فاتورة إعلان #${existing.id}`,
    details: `استعادة فاتورة إعلان من الأرشيف (${nextStatus})`,
  });
  res.json({ ok: true, status: nextStatus });
});

router.delete("/admin/ad-invoices/:invoiceId/permanent", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const rlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_ad_invoices_perm_delete", rlIp), 10, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const params = UpdateAdInvoiceParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }

  const [existing] = await db
    .select({ id: adInvoicesTable.id, status: adInvoicesTable.status })
    .from(adInvoicesTable)
    .where(eq(adInvoicesTable.id, params.data.invoiceId))
    .limit(1);
  if (!existing) { res.status(404).json({ error: "الفاتورة غير موجودة" }); return; }
  if (existing.status !== "deleted") { res.status(409).json({ error: "يجب أرشفة الفاتورة أولاً قبل الحذف النهائي." }); return; }

  await db.delete(adInvoicesTable).where(eq(adInvoicesTable.id, existing.id));
  await logAudit(req, "permanent_delete_ad_invoice", {
    targetType: "invoice",
    targetId: existing.id,
    targetName: `فاتورة إعلان #${existing.id}`,
    details: "حذف نهائي لفاتورة إعلان مؤرشفة",
  });
  res.json({ ok: true });
});

/* ── Owner: delete own ad (only if pending or paused — not yet active/ended) ── */
router.delete("/owner/ads/:adId", async (req, res): Promise<void> => {
  const ownerId = req.session?.ownerAccountId;
  if (!ownerId) { res.status(401).json({ error: "غير مصرح" }); return; }
  const adsOwnerDelRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("ads_owner_delete", adsOwnerDelRlIp), 10, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }

  const adId = parseInt(String(req.params.adId), 10);
  if (!Number.isInteger(adId) || adId <= 0) { res.status(400).json({ error: "معرّف الإعلان غير صالح" }); return; }

  // Verify owner account is active
  const [ownerAccDel] = await db.select({ id: ownerAccountsTable.id, isActive: ownerAccountsTable.isActive })
    .from(ownerAccountsTable).where(eq(ownerAccountsTable.id, ownerId)).limit(1);
  if (!ownerAccDel || !ownerAccDel.isActive) { res.status(403).json({ error: "الحساب غير نشط" }); return; }

  // Verify ad belongs to a restaurant owned by this owner
  const [existing] = await db
    .select({ id: adsTable.id, title: adsTable.title, status: adsTable.status, startDate: adsTable.startDate, restaurantId: adsTable.restaurantId, ownerAccountId: restaurantsTable.ownerAccountId })
    .from(adsTable)
    .innerJoin(restaurantsTable, eq(restaurantsTable.id, adsTable.restaurantId))
    .where(and(eq(adsTable.id, adId), eq(restaurantsTable.ownerAccountId, ownerId), isNull(restaurantsTable.deletedAt)))
    .limit(1);
  if (!existing) { res.status(404).json({ error: "الإعلان غير موجود أو لا ينتمي إلى حسابك" }); return; }

  // Only allow deletion of paused or future-dated active ads — not ended or currently running ads
  const todayStr = new Date().toISOString().slice(0, 10);
  const startDateStr = (existing.startDate as unknown) instanceof Date
    ? (existing.startDate as unknown as Date).toISOString().slice(0, 10)
    : String(existing.startDate ?? "").slice(0, 10);
  const isRunning = existing.status === "active" && startDateStr <= todayStr;
  if (existing.status === "ended" || isRunning) {
    res.status(409).json({ error: "لا يمكن حذف إعلان جارٍ أو منتهٍ. تواصل مع الدعم لإيقافه." });
    return;
  }

  if (existing.status === "deleted") { res.status(404).json({ error: "الإعلان غير موجود أو لا ينتمي إلى حسابك" }); return; }
  // Archive rather than erase, so the slot is released and the deletion stays documented.
  await db.transaction(async (tx) => {
    await cancelAdBookingsAndRebalance(tx, { adId, actorId: `owner:${ownerId}`, reason: "حذف الإعلان من المالك" });
    await tx.update(adInvoicesTable).set({ status: "cancelled" })
      .where(and(eq(adInvoicesTable.adId, adId), eq(adInvoicesTable.status, "pending")));
    await tx.update(adsTable).set({ status: "deleted", isActive: false, updatedAt: new Date() })
      .where(eq(adsTable.id, adId));
  });
  await logAudit(req, "owner_delete_ad", {
    targetType: "ad", targetId: adId, targetName: existing.title ?? `#${adId}`,
    details: `حذف مالك المنشأة إعلاناً (المنشأة #${existing.restaurantId}) — حُررت خانته وأُلغيت فواتيره المعلقة`,
  }).catch((err) => req.log.warn({ err }, "Ad archived; audit failed"));
  res.json({ ok: true });
});

export default router;
