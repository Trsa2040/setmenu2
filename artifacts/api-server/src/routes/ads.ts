import { subscriptionRequirementsError } from "../lib/subscriptionRequirements";
import { Router, type IRouter } from "express";
import { and, asc, count, desc, eq, gte, isNull, lte, sql } from "drizzle-orm";
import { allowRequest, ipKey } from "../lib/ipRateLimiter";
import { adInvoicesTable, adsTable, branchMessagesTable, citiesTable, db, ownerAccountsTable, restaurantsTable, subscriptionInvoicesTable } from "@workspace/db";
import { DAILY_SUBSCRIPTION_PRICE_USD, firstOfNextMonth } from "../lib/billingCron";
import { requireAdmin } from "../middlewares/requireAdmin";
import { logAudit } from "../lib/adminAuditLog";
import { isAllowedImageUrl } from "../lib/uploadValidation";
import {
  CreateAdBody,
  CreateAdInvoiceBody,
  CreateSubscriptionInvoiceBody,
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

const today = () => new Date().toISOString().split("T")[0];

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

  const conditions = [eq(adsTable.status, "active"), eq(adsTable.isActive, true), lte(adsTable.startDate, today()), gte(adsTable.endDate, today())];
  if (query.data.cityId) conditions.push(eq(adsTable.cityId, query.data.cityId));
  if (query.data.kind) conditions.push(eq(adsTable.kind, query.data.kind));
  if (query.data.restaurantId) conditions.push(eq(adsTable.restaurantId, query.data.restaurantId));

  const [ads, [{ total }]] = await Promise.all([
    db.select().from(adsTable).where(and(...conditions)).orderBy(desc(adsTable.createdAt)).limit(limit).offset(offset),
    db.select({ total: count() }).from(adsTable).where(and(...conditions)),
  ]);

  res.setHeader("X-Total-Count", String(total));
  res.json(ListAdsResponse.parse(ads));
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

  const adConditions = [sql`${adsTable.status} <> 'deleted'`];
  if (filterRestaurantId !== null) adConditions.push(eq(adsTable.restaurantId, filterRestaurantId));
  if (filterCityId !== null) adConditions.push(eq(adsTable.cityId, filterCityId));
  if (filterStatus) adConditions.push(eq(adsTable.status, filterStatus));
  if (filterIsActive === true)  adConditions.push(sql`${adsTable.startDate}::date <= CURRENT_DATE AND ${adsTable.endDate}::date >= CURRENT_DATE`);
  if (filterIsActive === false) adConditions.push(sql`NOT (${adsTable.startDate}::date <= CURRENT_DATE AND ${adsTable.endDate}::date >= CURRENT_DATE)`);
  if (escapedSearch) adConditions.push(sql`(${adsTable.title} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${restaurantsTable.name} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\')`);
  if (rawAdDateFrom) adConditions.push(sql`${adsTable.startDate}::date >= ${rawAdDateFrom}::date`);
  if (rawAdDateTo)   adConditions.push(sql`${adsTable.startDate}::date <= ${rawAdDateTo}::date`);
  const whereClause = adConditions.length > 0 ? and(...adConditions) : undefined;

  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: adsTable.id,
        restaurantId: adsTable.restaurantId,
        cityId: adsTable.cityId,
        kind: adsTable.kind,
        imageUrl: adsTable.imageUrl,
        title: adsTable.title,
        titleEn: adsTable.titleEn,
        description: adsTable.description,
        descriptionEn: adsTable.descriptionEn,
        startDate: adsTable.startDate,
        endDate: adsTable.endDate,
        price: adsTable.price,
        status: adsTable.status,
        isActive: adsTable.isActive,
        restaurantName: restaurantsTable.name,
        logoUrl: restaurantsTable.logoUrl,
        ownerName: ownerAccountsTable.name,
        ownerEmail: ownerAccountsTable.email,
        cityNameAr: citiesTable.nameAr,
        invoiceStatus: adInvoicesTable.status,
        invoiceId: adInvoicesTable.id,
        createdAt: adsTable.createdAt,
        coverImageUrl: sql<string | null>`(SELECT url FROM set_menu_restaurant_images WHERE restaurant_id = ${restaurantsTable.id} AND image_type = 'venue' ORDER BY sort_order ASC LIMIT 1)`,
      })
      .from(adsTable)
      .innerJoin(restaurantsTable, eq(restaurantsTable.id, adsTable.restaurantId))
      .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
      .innerJoin(citiesTable, eq(citiesTable.id, adsTable.cityId))
      .leftJoin(adInvoicesTable, eq(adInvoicesTable.adId, adsTable.id))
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

  res.setHeader("X-Total-Count", String(total));
  res.json(rows.map((r) => ({
    ...r,
    invoiceStatus: r.invoiceStatus ?? null,
    invoiceId: r.invoiceId ?? null,
    startDate:  (r.startDate  as unknown) instanceof Date ? (r.startDate  as unknown as Date).toISOString() : r.startDate,
    endDate:    (r.endDate    as unknown) instanceof Date ? (r.endDate    as unknown as Date).toISOString() : r.endDate,
    createdAt:  r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt,
  })));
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
  const trimTitle = body.data.title.trim();
  const trimDesc  = (body.data.description ?? "").trim();
  if (!trimTitle) { res.status(400).json({ error: "عنوان الإعلان مطلوب" }); return; }
  if (!Number.isFinite(body.data.price) || body.data.price < 0) { res.status(400).json({ error: "السعر يجب أن يكون رقماً موجباً أو صفراً" }); return; }
  const startMs = body.data.startDate.getTime();
  const endMs   = body.data.endDate.getTime();
  if (isNaN(startMs) || isNaN(endMs)) { res.status(400).json({ error: "تواريخ الإعلان غير صالحة" }); return; }
  if (endMs < startMs) { res.status(400).json({ error: "تاريخ انتهاء الإعلان يجب أن يكون بعد تاريخ البداية" }); return; }
  const todayAdMs = new Date().setHours(0, 0, 0, 0);
  if (startMs < todayAdMs) { res.status(400).json({ error: "تاريخ بداية الإعلان لا يمكن أن يكون في الماضي" }); return; }
  if (trimTitle.length > 100) { res.status(400).json({ error: "عنوان الإعلان لا يتجاوز 100 حرف" }); return; }
  if (trimDesc.length > 300) { res.status(400).json({ error: "وصف الإعلان لا يتجاوز 300 حرف" }); return; }
  if (body.data.imageUrl && body.data.imageUrl.length > 1000) { res.status(400).json({ error: "رابط صورة الإعلان طويل جداً" }); return; }
  if (body.data.imageUrl && !isAllowedImageUrl(body.data.imageUrl)) { res.status(400).json({ error: "رابط صورة الإعلان غير صالح" }); return; }

  // Enforce per-restaurant active ad cap (max 10 active ads per restaurant)
  if (body.data.restaurantId) {
    const [{ adCount }] = await db
      .select({ adCount: sql<number>`count(*)` })
      .from(adsTable)
      .where(and(eq(adsTable.restaurantId, body.data.restaurantId), eq(adsTable.status, "active")));
    if (Number(adCount) >= 10) {
      res.status(409).json({ error: "لا يمكن إنشاء أكثر من 10 إعلانات نشطة لنفس المنشأة" });
      return;
    }
  }

  // Validate that the target restaurant exists, is not deleted, and is approved
  if (body.data.restaurantId) {
    const [targetRestaurant] = await db
      .select({ id: restaurantsTable.id, approvalStatus: restaurantsTable.approvalStatus })
      .from(restaurantsTable)
      .where(and(eq(restaurantsTable.id, body.data.restaurantId), isNull(restaurantsTable.deletedAt)))
      .limit(1);
    if (!targetRestaurant) { res.status(404).json({ error: "المنشأة المختارة غير موجودة أو محذوفة" }); return; }
    if (targetRestaurant.approvalStatus !== "approved") { res.status(409).json({ error: "لا يمكن إنشاء إعلان لمنشأة غير معتمدة" }); return; }
  }
  // Validate cityId if provided
  if (body.data.cityId) {
    const [city] = await db.select({ id: citiesTable.id }).from(citiesTable).where(eq(citiesTable.id, body.data.cityId)).limit(1);
    if (!city) { res.status(400).json({ error: "المدينة المختارة غير موجودة" }); return; }
  }

  const [ad] = await db
    .insert(adsTable)
    .values({
      restaurantId: body.data.restaurantId,
      cityId: body.data.cityId,
      kind: body.data.kind,
      imageUrl: body.data.imageUrl,
      title: trimTitle,
      titleEn: body.data.titleEn?.trim() || null,
      description: trimDesc,
      descriptionEn: body.data.descriptionEn?.trim() || null,
      startDate: body.data.startDate.toISOString(),
      endDate: body.data.endDate.toISOString(),
      price: body.data.price,
      status: "active",
      // Compute isActive from dates: only active today (not future-dated)
      isActive: body.data.startDate.toISOString().slice(0, 10) <= new Date().toISOString().slice(0, 10) && body.data.endDate.toISOString().slice(0, 10) >= new Date().toISOString().slice(0, 10),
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

  // Verify ad exists (also fetch status/isActive to guard against editing ended ads and auto-recompute isActive)
  const [existing] = await db.select({ id: adsTable.id, status: adsTable.status, isActive: adsTable.isActive }).from(adsTable).where(eq(adsTable.id, params.data.adId)).limit(1);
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
  // For date ordering, we need to compare against the persisted dates if only one is supplied
  const [currentAd] = body.data.startDate !== undefined || body.data.endDate !== undefined
    ? await db.select({ startDate: adsTable.startDate, endDate: adsTable.endDate }).from(adsTable).where(eq(adsTable.id, params.data.adId)).limit(1)
    : [null];

  if (body.data.startDate   !== undefined) updates.startDate   = body.data.startDate.toISOString();
  if (body.data.endDate     !== undefined) updates.endDate     = body.data.endDate.toISOString();
  if (body.data.price       !== undefined) {
    if (!Number.isFinite(body.data.price) || body.data.price < 0) { res.status(400).json({ error: "السعر يجب أن يكون رقماً موجباً أو صفراً" }); return; }
    updates.price = body.data.price;
  }
  if (body.data.status !== undefined) {
    // Prevent reactivating an ended ad
    if (existing && body.data.status !== "ended") {
      const [currentStatus] = await db.select({ status: adsTable.status }).from(adsTable).where(eq(adsTable.id, params.data.adId)).limit(1);
      if (currentStatus?.status === "ended") {
        res.status(409).json({ error: "لا يمكن إعادة تفعيل إعلان انتهى. أنشئ إعلاناً جديداً." });
        return;
      }
    }
    // When activating an ad, ensure its dates are still valid (startDate <= today <= endDate)
    if (body.data.status === "active") {
      const [adDates] = await db.select({ startDate: adsTable.startDate, endDate: adsTable.endDate }).from(adsTable).where(eq(adsTable.id, params.data.adId)).limit(1);
      const effectiveStartForActive = body.data.startDate ? body.data.startDate.toISOString().slice(0, 10) : (adDates?.startDate ? String(adDates.startDate).slice(0, 10) : null);
      const effectiveEndForActive   = body.data.endDate   ? body.data.endDate.toISOString().slice(0, 10)   : (adDates?.endDate   ? String(adDates.endDate).slice(0, 10)   : null);
      const todayForActive = new Date().toISOString().slice(0, 10);
      if (effectiveEndForActive && effectiveEndForActive < todayForActive) {
        res.status(409).json({ error: "لا يمكن تفعيل إعلان انتهت صلاحيته. عدّل تاريخ الانتهاء أولاً." }); return;
      }
      if (effectiveStartForActive && effectiveStartForActive > todayForActive) {
        res.status(409).json({ error: "لا يمكن تفعيل إعلان قبل تاريخ بدايته." }); return;
      }
    }
    updates.status = body.data.status;
  }
  if (body.data.isActive !== undefined) updates.isActive = body.data.isActive;

  // Auto-recompute isActive when startDate/endDate change (unless status is explicitly set or ad is paused)
  const existingStatus = existing?.status;
  if ((body.data.startDate !== undefined || body.data.endDate !== undefined) && body.data.isActive === undefined && existingStatus !== "paused" && existingStatus !== "ended") {
    const todayCompute = new Date().toISOString().slice(0, 10);
    const effStart = body.data.startDate ? body.data.startDate.toISOString().slice(0, 10) : (currentAd?.startDate ? String(currentAd.startDate).slice(0, 10) : null);
    const effEnd   = body.data.endDate   ? body.data.endDate.toISOString().slice(0, 10)   : (currentAd?.endDate   ? String(currentAd.endDate).slice(0, 10)   : null);
    if (effStart && effEnd) {
      updates.isActive = effStart <= todayCompute && effEnd >= todayCompute;
    }
  }

  // Date ordering check — compare against persisted dates when only one side is provided
  const effectiveStart = body.data.startDate ?? (currentAd?.startDate ? new Date(currentAd.startDate as string) : undefined);
  const effectiveEnd   = body.data.endDate   ?? (currentAd?.endDate   ? new Date(currentAd.endDate   as string) : undefined);
  if (effectiveStart && effectiveEnd && effectiveEnd <= effectiveStart) {
    res.status(400).json({ error: "تاريخ انتهاء الإعلان يجب أن يكون بعد تاريخ البداية" }); return;
  }

  const [ad] = await db.update(adsTable).set(updates).where(eq(adsTable.id, params.data.adId)).returning();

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
          subject: `✅ تم تفعيل إعلانك — ${ad.title}`,
          body: `يسعدنا إبلاغك بأن إعلانك «${ad.title}» قد تم مراجعته وتفعيله على المنصة. يمكنك الآن رؤية إعلانك نشطاً في صفحة إعلاناتك.\n\nشكراً لثقتك بمنصة سيت منيو.`,
          isRead: false,
        }),
      );
    } else if (body.data.status === "paused") {
      postTasks.push(
        db.insert(branchMessagesTable).values({
          restaurantId: ad.restaurantId,
          subject: `⏸ تم إيقاف إعلانك مؤقتاً — ${ad.title}`,
          body: `تم إيقاف إعلانك «${ad.title}» مؤقتاً من قِبل فريق سيت منيو. للاستفسار يرجى التواصل مع فريق الدعم.`,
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

  const [deletedAd] = await db.select({ id: adsTable.id, title: adsTable.title, restaurantId: adsTable.restaurantId }).from(adsTable).where(eq(adsTable.id, params.data.adId)).limit(1);
  if (!deletedAd) { res.status(404).json({ error: "الإعلان غير موجود" }); return; }

  await db.delete(adsTable).where(eq(adsTable.id, params.data.adId));

  await logAudit(req, "delete_ad", {
    targetType: "ad",
    targetId: params.data.adId,
    targetName: deletedAd?.title ?? `#${params.data.adId}`,
    details: `حذف إعلان — المنشأة #${deletedAd?.restaurantId ?? "?"}`,
  });

  res.json(DeleteAdResponse.parse({ success: true }));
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
    amount: desc(adInvoicesTable.amount),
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

  const conditions = [];
  if (filterRestaurantId !== null) conditions.push(eq(adInvoicesTable.restaurantId, filterRestaurantId));
  if (filterStatus === "overdue") {
    const overdueToday = new Date().toISOString().slice(0, 10);
    conditions.push(and(
      eq(adInvoicesTable.status, "pending"),
      sql`${adInvoicesTable.dueDate} < ${overdueToday}::date`,
    ));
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
        adId: adInvoicesTable.adId,
        restaurantId: adInvoicesTable.restaurantId,
        amount: adInvoicesTable.amount,
        status: adInvoicesTable.status,
        dueDate: adInvoicesTable.dueDate,
        paidAt: adInvoicesTable.paidAt,
        notes: adInvoicesTable.notes,
        createdAt: adInvoicesTable.createdAt,
        restaurantName: restaurantsTable.name,
        restaurantPhone: restaurantsTable.phone,
        adTitle: adsTable.title,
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
    restaurantPhone: r.restaurantPhone ?? null,
    ownerName: r.ownerName ?? null,
    ownerEmail: r.ownerEmail ?? null,
    ownerPhone: r.ownerPhone ?? null,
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
  if (!Number.isFinite(body.data.amount) || body.data.amount <= 0 || body.data.amount > 1000000) {
    res.status(400).json({ error: "المبلغ يجب أن يكون أكبر من صفر ولا يتجاوز مليون ريال" }); return;
  }
  if (body.data.notes && body.data.notes.length > 500) {
    res.status(400).json({ error: "الملاحظات لا تتجاوز 500 حرف" }); return;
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

  // Prevent duplicate pending ad invoices: same ad OR same restaurant+dueDate (upcoming billing period)
  // firstOfNextMonth() returns a string like "YYYY-MM-DD"
  const nextDueDateStr: string = firstOfNextMonth();
  const [existingAdPending] = await db
    .select({ id: adInvoicesTable.id })
    .from(adInvoicesTable)
    .where(and(
      eq(adInvoicesTable.restaurantId, body.data.restaurantId),
      eq(adInvoicesTable.status, "pending"),
      sql`DATE(${adInvoicesTable.dueDate}) = ${nextDueDateStr}`,
    ))
    .limit(1);
  if (existingAdPending) {
    res.status(409).json({ error: "يوجد فاتورة إعلان معلقة بالفعل لهذا المطعم في نفس فترة الفوترة" }); return;
  }

  // Allow admin to create an already-paid ad invoice (e.g. retroactive billing)
  const rawAdInvStatus = typeof (req.body as Record<string, unknown>).status === "string" ? (req.body as Record<string, unknown>).status as string : null;
  const adInvStatus = rawAdInvStatus === "paid" ? "paid" : rawAdInvStatus === "cancelled" ? "cancelled" : "pending";
  const adInvPaidAt = adInvStatus === "paid" ? new Date() : null;

  const [invoice] = await db
    .insert(adInvoicesTable)
    .values({
      adId: body.data.adId,
      restaurantId: body.data.restaurantId,
      amount: body.data.amount,
      dueDate: firstOfNextMonth(),
      notes: body.data.notes ?? "",
      status: adInvStatus,
      ...(adInvPaidAt ? { paidAt: adInvPaidAt } : {}),
    })
    .returning();

  // Notify owner of new pending ad invoice
  if (adInvStatus === "pending") {
    const [adRestaurant] = await db.select({ name: restaurantsTable.name }).from(restaurantsTable).where(eq(restaurantsTable.id, body.data.restaurantId)).limit(1);
    await db.insert(branchMessagesTable).values({
      restaurantId: body.data.restaurantId,
      subject: "فاتورة إعلان جديدة 📄",
      body: `مرحباً،\n\nتم إصدار فاتورة إعلان جديدة لمنشأتك «${adRestaurant?.name ?? ""}».\n\nالمبلغ: ${body.data.amount} ر.س\nتاريخ الاستحقاق: ${firstOfNextMonth()}\n\nيرجى سداد المبلغ في الموعد المحدد. شكراً لثقتك بنا.`,
      isRead: false,
    });
  }

  const [row] = await db
    .select({
      id: adInvoicesTable.id,
      adId: adInvoicesTable.adId,
      restaurantId: adInvoicesTable.restaurantId,
      amount: adInvoicesTable.amount,
      status: adInvoicesTable.status,
      dueDate: adInvoicesTable.dueDate,
      paidAt: adInvoicesTable.paidAt,
      notes: adInvoicesTable.notes,
      createdAt: adInvoicesTable.createdAt,
      restaurantName: restaurantsTable.name,
      adTitle: adsTable.title,
    })
    .from(adInvoicesTable)
    .innerJoin(restaurantsTable, eq(restaurantsTable.id, adInvoicesTable.restaurantId))
    .innerJoin(adsTable, eq(adsTable.id, adInvoicesTable.adId))
    .where(eq(adInvoicesTable.id, invoice.id));

  await logAudit(req, "create_ad_invoice", {
    targetType: "invoice",
    targetId: invoice.id,
    targetName: row?.adTitle ?? `إعلان #${body.data.adId}`,
    details: `إصدار فاتورة إعلان — ${row?.restaurantName ?? ""} — ${invoice.amount} ريال`,
  });

  res.status(201).json(UpdateAdInvoiceResponse.parse({ ...row, createdAt: row?.createdAt instanceof Date ? row.createdAt.toISOString() : row?.createdAt }));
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

  const updates: Record<string, unknown> = { status: body.data.status };
  if (body.data.notes !== undefined) updates.notes = body.data.notes;
  if (body.data.status === "paid") updates.paidAt = new Date();

  const [row] = await db
    .update(adInvoicesTable)
    .set(updates)
    .where(eq(adInvoicesTable.id, params.data.invoiceId))
    .returning();

  if (!row) {
    res.status(404).json({ error: "الفاتورة غير موجودة" }); return;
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
    await db.insert(branchMessagesTable).values({
      restaurantId: row.restaurantId,
      subject: body.data.status === "paid" ? "✅ تم سداد فاتورة إعلانك" : "⚠️ تم إلغاء فاتورة إعلانك",
      body: body.data.status === "paid"
        ? `تم تأكيد سداد فاتورة الإعلان «${joined?.adTitle ?? ""}» الخاصة بمنشأتك بمبلغ ${row.amount} ريال.`
        : `تم إلغاء فاتورة الإعلان «${joined?.adTitle ?? ""}» الخاصة بمنشأتك من قِبل الإدارة.`,
      isRead: false,
    });
  }

  const statusLabelAdInv = body.data.status === "paid" ? "سداد فاتورة إعلان" : "إلغاء فاتورة إعلان";
  await logAudit(req, `ad_invoice_${body.data.status}`, {
    targetType: "invoice",
    targetId: row.id,
    targetName: joined?.adTitle ?? `#${params.data.invoiceId}`,
    details: `${statusLabelAdInv} — ${joined?.restaurantName ?? ""} — ${row.amount} ريال`,
  });

  res.json(UpdateAdInvoiceResponse.parse({
    ...row,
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

  const subConditions = [];
  if (filterRestaurantId !== null) subConditions.push(eq(subscriptionInvoicesTable.restaurantId, filterRestaurantId));
  if (filterStatus) subConditions.push(eq(subscriptionInvoicesTable.status, filterStatus as "pending" | "paid" | "cancelled"));
  if (escapedSearch) subConditions.push(sql`(${restaurantsTable.name} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${subscriptionInvoicesTable.notes} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\')`);
  if (subFromDateValid) subConditions.push(sql`${subscriptionInvoicesTable.dueDate} >= ${subFromDateValid}`);
  if (subToDateValid)   subConditions.push(sql`${subscriptionInvoicesTable.dueDate} <= ${subToDateValid}`);
  const subWhere = subConditions.length > 0 ? and(...subConditions) : undefined;

  const [rows, [{ total: subTotal }]] = await Promise.all([
    db
      .select({
        id: subscriptionInvoicesTable.id,
        restaurantId: subscriptionInvoicesTable.restaurantId,
        amount: subscriptionInvoicesTable.amount,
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
    ownerName: r.ownerName ?? null,
    ownerEmail: r.ownerEmail ?? null,
    createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt,
    paidAt: r.paidAt instanceof Date ? r.paidAt.toISOString() : r.paidAt,
  }))));
});

router.post("/admin/subscription-invoices", requireAdmin(["super_admin", "finance_manager"]), async (req, res): Promise<void> => {
  if (DAILY_SUBSCRIPTION_PRICE_USD === 0) {
    res.status(409).json({ error: "الاشتراكات مجانية؛ لا يمكن إصدار فاتورة اشتراك جديدة." }); return;
  }
  const adsSubInvPostRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("ads_sub_inv_post", adsSubInvPostRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const body = CreateSubscriptionInvoiceBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  if (!Number.isFinite(body.data.amount) || body.data.amount <= 0 || body.data.amount > 1000000) {
    res.status(400).json({ error: "المبلغ يجب أن يكون أكبر من صفر ولا يتجاوز مليون ريال" }); return;
  }
  if (body.data.notes && body.data.notes.length > 500) {
    res.status(400).json({ error: "الملاحظات لا تتجاوز 500 حرف" }); return;
  }
  // dueDate must not be in the past
  const todayStr = new Date().toISOString().slice(0, 10);
  const dueDateStr = body.data.dueDate instanceof Date
    ? body.data.dueDate.toISOString().slice(0, 10)
    : String(body.data.dueDate);
  if (dueDateStr < todayStr) {
    res.status(400).json({ error: "تاريخ الاستحقاق يجب أن يكون اليوم أو في المستقبل" }); return;
  }

  // Verify restaurant exists, is approved, and not deleted
  const [restaurant] = await db
    .select({ id: restaurantsTable.id, approvalStatus: restaurantsTable.approvalStatus, subscriptionStatus: restaurantsTable.subscriptionStatus })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, body.data.restaurantId), isNull(restaurantsTable.deletedAt)))
    .limit(1);
  if (!restaurant) {
    res.status(404).json({ error: "المطعم غير موجود" }); return;
  }
  if (restaurant.approvalStatus !== "approved") {
    res.status(400).json({ error: "لا يمكن إنشاء فاتورة لمطعم لم يُعتمد بعد" }); return;
  }
  if (restaurant.subscriptionStatus === "inactive") {
    res.status(400).json({ error: "لا يمكن إنشاء فاتورة لمنشأة غير نشطة" }); return;
  }

  // Prevent duplicate pending invoices for the same restaurant
  const [existingPending] = await db
    .select({ id: subscriptionInvoicesTable.id })
    .from(subscriptionInvoicesTable)
    .where(and(
      eq(subscriptionInvoicesTable.restaurantId, body.data.restaurantId),
      eq(subscriptionInvoicesTable.status, "pending"),
    ))
    .limit(1);
  if (existingPending) {
    res.status(409).json({ error: "يوجد فاتورة اشتراك معلقة بالفعل لهذا المطعم" }); return;
  }

  const [invoice] = await db
    .insert(subscriptionInvoicesTable)
    .values({
      restaurantId: body.data.restaurantId,
      amount: body.data.amount,
      dueDate: body.data.dueDate.toISOString(),
      notes: body.data.notes ?? "",
      status: "pending",
    })
    .returning();

  const [row] = await db
    .select({
      id: subscriptionInvoicesTable.id,
      restaurantId: subscriptionInvoicesTable.restaurantId,
      amount: subscriptionInvoicesTable.amount,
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
    .where(eq(subscriptionInvoicesTable.id, invoice.id));

  await logAudit(req, "create_subscription_invoice", {
    targetType: "invoice",
    targetId: invoice.id,
    targetName: row?.restaurantName ?? `منشأة #${body.data.restaurantId}`,
    details: `إصدار فاتورة اشتراك — ${invoice.amount} ريال`,
  });

  res.status(201).json(UpdateSubscriptionInvoiceResponse.parse({
    ...row,
    ownerName: row?.ownerName ?? null,
    ownerEmail: row?.ownerEmail ?? null,
    createdAt: row?.createdAt instanceof Date ? row.createdAt.toISOString() : row?.createdAt,
    paidAt: row?.paidAt instanceof Date ? row.paidAt.toISOString() : row?.paidAt,
  }));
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
    .select({ restaurantId: subscriptionInvoicesTable.restaurantId, notes: subscriptionInvoicesTable.notes, amount: subscriptionInvoicesTable.amount })
    .from(subscriptionInvoicesTable)
    .where(eq(subscriptionInvoicesTable.id, params.data.invoiceId))
    .limit(1);

  if (!existing) { res.status(404).json({ error: "الفاتورة غير موجودة" }); return; }

  if (DAILY_SUBSCRIPTION_PRICE_USD === 0 && body.data.amount !== undefined && body.data.amount !== existing.amount) {
    res.status(409).json({ error: "الاشتراكات مجانية؛ تُحفظ مبالغ الفواتير السابقة دون تعديل." }); return;
  }

  if (body.data.notes !== undefined && body.data.notes.length > 500) {
    res.status(400).json({ error: "الملاحظات لا تتجاوز 500 حرف" }); return;
  }
  if (body.data.amount !== undefined && (body.data.amount <= 0 || !Number.isFinite(body.data.amount))) {
    res.status(400).json({ error: "مبلغ الفاتورة يجب أن يكون رقماً موجباً" }); return;
  }

  const updates: Record<string, unknown> = { status: body.data.status };
  if (body.data.notes !== undefined) updates.notes = body.data.notes;
  if (body.data.amount !== undefined) updates.amount = body.data.amount;
  if (body.data.status === "paid") updates.paidAt = new Date();

  if (body.data.status === "paid") {
    const [branch] = await db.select().from(restaurantsTable).where(eq(restaurantsTable.id, existing.restaurantId)).limit(1);
    if (!branch) { res.status(404).json({ error: "الفرع غير موجود" }); return; }
    const attachmentsError = await subscriptionRequirementsError(branch);
    if (attachmentsError) { res.status(400).json({ error: attachmentsError }); return; }
  }
  await db.update(subscriptionInvoicesTable).set(updates).where(eq(subscriptionInvoicesTable.id, params.data.invoiceId));

  // When marked as paid: activate the restaurant subscription (only for approved restaurants)
  if (body.data.status === "paid") {
    // Extract the number of days from notes (e.g. "تفعيل ذاتي — 9 يوم")
    const notesStr = (body.data.notes ?? existing.notes) ?? "";
    const daysMatch = notesStr.match(/(\d+)\s*يوم/);
    const days = daysMatch ? Number(daysMatch[1]) : 30;
    // Extend from the current end date if it's still in the future; otherwise extend from today
    const [currentSub] = await db
      .select({ subscriptionEndsAt: restaurantsTable.subscriptionEndsAt, approvalStatus: restaurantsTable.approvalStatus })
      .from(restaurantsTable)
      .where(eq(restaurantsTable.id, existing.restaurantId))
      .limit(1);
    const today = new Date();
    const todayStr = today.toISOString().slice(0, 10);
    const currentEndsAt = currentSub?.subscriptionEndsAt;
    const baseDate = currentEndsAt && String(currentEndsAt).slice(0, 10) > todayStr
      ? new Date(String(currentEndsAt).slice(0, 10))
      : today;
    const endsAt = new Date(baseDate);
    endsAt.setDate(endsAt.getDate() + days);
    const endsAtStr = endsAt.toISOString().slice(0, 10);
    // Only activate subscription for approved restaurants
    if (currentSub?.approvalStatus === "approved") {
      await db.update(restaurantsTable)
        .set({ subscriptionStatus: "active", subscriptionEndsAt: endsAtStr })
        .where(eq(restaurantsTable.id, existing.restaurantId));
    }
    // Notify the owner
    await db.insert(branchMessagesTable).values({
      restaurantId: existing.restaurantId,
      subject: "✅ تم تفعيل اشتراكك",
      body: `تهانينا! تم تفعيل اشتراك منشأتك بعد سداد الفاتورة، وهو ساري حتى تاريخ ${endsAtStr}.`,
      isRead: false,
    });
  }

  // When cancelled: expire the subscription
  if (body.data.status === "cancelled") {
    await db.update(restaurantsTable)
      .set({ subscriptionStatus: "expired" })
      .where(eq(restaurantsTable.id, existing.restaurantId));
    await db.insert(branchMessagesTable).values({
      restaurantId: existing.restaurantId,
      subject: "⚠️ تم إلغاء فاتورة اشتراكك",
      body: `تم إلغاء فاتورة الاشتراك الخاصة بمنشأتك من قِبل الإدارة. يرجى التواصل معنا لمزيد من التفاصيل.`,
      isRead: false,
    });
  }

  const [row] = await db
    .select({
      id: subscriptionInvoicesTable.id,
      restaurantId: subscriptionInvoicesTable.restaurantId,
      amount: subscriptionInvoicesTable.amount,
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
    details: `${statusLabelSubInv} — ${row?.amount ?? "?"} ريال`,
  });

  res.json(UpdateSubscriptionInvoiceResponse.parse({
    ...row,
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

  const [existing] = await db.select({ id: adInvoicesTable.id })
    .from(adInvoicesTable).where(eq(adInvoicesTable.id, params.data.invoiceId)).limit(1);
  if (!existing) { res.status(404).json({ error: "الفاتورة غير موجودة" }); return; }

  await db.delete(adInvoicesTable).where(eq(adInvoicesTable.id, params.data.invoiceId));
  await logAudit(req, "delete_ad_invoice", {
    targetType: "invoice",
    targetId: params.data.invoiceId,
    targetName: `فاتورة إعلان #${params.data.invoiceId}`,
    details: "حذف فاتورة إعلان",
  });
  res.json({ ok: true });
});

router.delete("/admin/subscription-invoices/:invoiceId", requireAdmin(["super_admin", "finance_manager"]), async (req, res): Promise<void> => {
  const adsSubInvDelRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("ads_sub_inv_delete", adsSubInvDelRlIp), 15, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const params = UpdateSubscriptionInvoiceParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }

  const [existing] = await db.select({ id: subscriptionInvoicesTable.id })
    .from(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.id, params.data.invoiceId)).limit(1);
  if (!existing) { res.status(404).json({ error: "الفاتورة غير موجودة" }); return; }

  await db.delete(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.id, params.data.invoiceId));
  await logAudit(req, "delete_subscription_invoice", {
    targetType: "invoice",
    targetId: params.data.invoiceId,
    targetName: `فاتورة اشتراك #${params.data.invoiceId}`,
    details: "حذف فاتورة اشتراك",
  });
  res.json({ ok: true });
});

/* ── Owner: update own ad (title, imageUrl, description only — no date/price changes) ── */
router.patch("/owner/ads/:adId", async (req, res): Promise<void> => {
  const ownerId = req.session?.ownerAccountId;
  if (!ownerId) { res.status(401).json({ error: "غير مصرح" }); return; }
  const adsOwnerPatchRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("ads_owner_patch", adsOwnerPatchRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const adId = parseInt(String(req.params.adId), 10);
  if (!Number.isInteger(adId) || adId <= 0) { res.status(400).json({ error: "معرّف الإعلان غير صالح" }); return; }

  // Verify owner account is active
  const [ownerAccount] = await db.select({ id: ownerAccountsTable.id, isActive: ownerAccountsTable.isActive })
    .from(ownerAccountsTable).where(eq(ownerAccountsTable.id, ownerId)).limit(1);
  if (!ownerAccount || !ownerAccount.isActive) { res.status(403).json({ error: "الحساب غير نشط" }); return; }

  // Verify ad belongs to a restaurant owned by this owner
  const [existing] = await db
    .select({ id: adsTable.id, title: adsTable.title, status: adsTable.status, restaurantId: adsTable.restaurantId, ownerAccountId: restaurantsTable.ownerAccountId })
    .from(adsTable)
    .innerJoin(restaurantsTable, eq(restaurantsTable.id, adsTable.restaurantId))
    .where(and(eq(adsTable.id, adId), eq(restaurantsTable.ownerAccountId, ownerId), isNull(restaurantsTable.deletedAt)))
    .limit(1);
  if (!existing) { res.status(404).json({ error: "الإعلان غير موجود أو لا ينتمي إلى حسابك" }); return; }
  if (existing.status === "ended") { res.status(409).json({ error: "لا يمكن تعديل إعلان انتهى" }); return; }

  const b = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
  const updates: Record<string, unknown> = {};

  if (typeof b.title === "string") {
    const trimmedTitle = b.title.trim();
    if (!trimmedTitle || trimmedTitle.length > 100) { res.status(400).json({ error: "عنوان الإعلان مطلوب ولا يتجاوز 100 حرف" }); return; }
    updates.title = trimmedTitle;
  }
  if (typeof b.description === "string") {
    const trimmedDesc = b.description.trim();
    if (trimmedDesc.length > 300) { res.status(400).json({ error: "وصف الإعلان لا يتجاوز 300 حرف" }); return; }
    updates.description = trimmedDesc;
  }
  if (typeof b.imageUrl === "string") {
    const trimmedUrl = b.imageUrl.trim();
    if (trimmedUrl && (!isAllowedImageUrl(trimmedUrl) || trimmedUrl.length > 1000)) {
      res.status(400).json({ error: "رابط الصورة غير صالح أو يتجاوز 1000 حرف" }); return;
    }
    updates.imageUrl = trimmedUrl || null;
  }

  if (Object.keys(updates).length === 0) { res.status(400).json({ error: "لم يتم توفير أي حقول للتحديث" }); return; }

  const [updated] = await db.update(adsTable).set(updates).where(eq(adsTable.id, adId)).returning();
  res.json({
    ...updated,
    startDate: (updated.startDate as unknown) instanceof Date ? (updated.startDate as unknown as Date).toISOString() : updated.startDate,
    endDate:   (updated.endDate   as unknown) instanceof Date ? (updated.endDate   as unknown as Date).toISOString() : updated.endDate,
    createdAt: updated.createdAt instanceof Date ? updated.createdAt.toISOString() : updated.createdAt,
  });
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

  await db.delete(adsTable).where(eq(adsTable.id, adId));
  res.json({ ok: true });
});

export default router;
