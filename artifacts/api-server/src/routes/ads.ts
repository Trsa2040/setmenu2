import { Router, type IRouter } from "express";
import { and, asc, count, desc, eq, gte, isNull, lte, sql } from "drizzle-orm";
import { adInvoicesTable, adsTable, branchMessagesTable, citiesTable, db, ownerAccountsTable, restaurantsTable, subscriptionInvoicesTable } from "@workspace/db";
import { firstOfNextMonth } from "../lib/billingCron";
import { requireAdmin } from "../middlewares/requireAdmin";
import { logAudit } from "../lib/adminAuditLog";
import {
  CreateAdBody,
  CreateAdInvoiceBody,
  CreateSubscriptionInvoiceBody,
  DeleteAdParams,
  DeleteAdResponse,
  ListAdInvoicesResponse,
  ListAdminAdsResponse,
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
  const rawRestaurantId = req.query.restaurantId ? parseInt(String(req.query.restaurantId), 10) : null;
  if (rawRestaurantId !== null && (!Number.isInteger(rawRestaurantId) || isNaN(rawRestaurantId) || rawRestaurantId <= 0)) {
    res.status(400).json({ error: "restaurantId غير صالح" }); return;
  }
  const filterRestaurantId = rawRestaurantId;
  const filterStatus = typeof req.query.status === "string" && req.query.status.trim() ? req.query.status.trim() : null;
  const rawSearch = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const escapedSearch = rawSearch ? rawSearch.replace(/[%_\\]/g, "\\$&") : "";
  const rawLimit  = Number(req.query.limit  ?? 100);
  const rawOffset = Number(req.query.offset ?? 0);
  const adLimit  = Number.isFinite(rawLimit)  && rawLimit  > 0 ? Math.min(rawLimit,  500) : 100;
  const adOffset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;

  const adConditions = [];
  if (filterRestaurantId !== null) adConditions.push(eq(adsTable.restaurantId, filterRestaurantId));
  if (filterStatus) adConditions.push(eq(adsTable.status, filterStatus as "active" | "paused" | "ended"));
  if (escapedSearch) adConditions.push(sql`(${adsTable.title} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${restaurantsTable.name} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\')`);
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
        description: adsTable.description,
        startDate: adsTable.startDate,
        endDate: adsTable.endDate,
        price: adsTable.price,
        status: adsTable.status,
        isActive: adsTable.isActive,
        restaurantName: restaurantsTable.name,
        cityNameAr: citiesTable.nameAr,
      })
      .from(adsTable)
      .innerJoin(restaurantsTable, eq(restaurantsTable.id, adsTable.restaurantId))
      .innerJoin(citiesTable, eq(citiesTable.id, adsTable.cityId))
      .where(whereClause)
      .orderBy(desc(adsTable.createdAt))
      .limit(adLimit)
      .offset(adOffset),
    db
      .select({ total: count() })
      .from(adsTable)
      .innerJoin(restaurantsTable, eq(restaurantsTable.id, adsTable.restaurantId))
      .where(whereClause),
  ]);

  res.setHeader("X-Total-Count", String(total));
  res.json(ListAdminAdsResponse.parse(rows));
});

router.post("/admin/ads", requireAdmin(["super_admin", "ads_specialist"]), async (req, res): Promise<void> => {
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
  if (body.data.imageUrl && !body.data.imageUrl.startsWith("https://")) { res.status(400).json({ error: "رابط صورة الإعلان يجب أن يبدأ بـ https://" }); return; }

  // Validate that the target restaurant exists and is not deleted
  if (body.data.restaurantId) {
    const [targetRestaurant] = await db
      .select({ id: restaurantsTable.id })
      .from(restaurantsTable)
      .where(and(eq(restaurantsTable.id, body.data.restaurantId), isNull(restaurantsTable.deletedAt)))
      .limit(1);
    if (!targetRestaurant) { res.status(404).json({ error: "المنشأة المختارة غير موجودة أو محذوفة" }); return; }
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
      description: trimDesc,
      startDate: body.data.startDate.toISOString(),
      endDate: body.data.endDate.toISOString(),
      price: body.data.price,
      status: "active",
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
  const params = UpdateAdParams.safeParse(req.params);
  const body = UpdateAdBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message : params.error.message });
    return;
  }

  // Verify ad exists
  const [existing] = await db.select({ id: adsTable.id }).from(adsTable).where(eq(adsTable.id, params.data.adId)).limit(1);
  if (!existing) { res.status(404).json({ error: "الإعلان غير موجود" }); return; }

  const updates: Record<string, unknown> = {};
  if (body.data.imageUrl !== undefined) {
    if (body.data.imageUrl && body.data.imageUrl.length > 1000) { res.status(400).json({ error: "رابط صورة الإعلان طويل جداً" }); return; }
    if (body.data.imageUrl && !body.data.imageUrl.startsWith("https://")) { res.status(400).json({ error: "رابط صورة الإعلان يجب أن يبدأ بـ https://" }); return; }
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
  if (body.data.status   !== undefined) updates.status   = body.data.status;
  if (body.data.isActive !== undefined) updates.isActive = body.data.isActive;

  // Date ordering check — compare against persisted dates when only one side is provided
  const effectiveStart = body.data.startDate ?? (currentAd?.startDate ? new Date(currentAd.startDate as string) : undefined);
  const effectiveEnd   = body.data.endDate   ?? (currentAd?.endDate   ? new Date(currentAd.endDate   as string) : undefined);
  if (effectiveStart && effectiveEnd && effectiveEnd < effectiveStart) {
    res.status(400).json({ error: "تاريخ انتهاء الإعلان يجب أن يكون بعد تاريخ البداية" }); return;
  }

  const [ad] = await db.update(adsTable).set(updates).where(eq(adsTable.id, params.data.adId)).returning();

  // Log status changes (activate / pause) and notify owner when ad becomes active
  if (body.data.status !== undefined) {
    const statusLabel = body.data.status === "active" ? "تفعيل إعلان" : body.data.status === "paused" ? "إيقاف إعلان مؤقت" : "تحديث حالة إعلان";
    const postTasks: Promise<unknown>[] = [
      logAudit(req, "update_ad_status", {
        targetType: "ad",
        targetId: ad.id,
        targetName: ad.title,
        details: `${statusLabel} — الحالة الجديدة: ${body.data.status}`,
      }),
    ];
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
    await Promise.all(postTasks);
  }

  res.json(UpdateAdResponse.parse(ad));
});

router.delete("/admin/ads/:adId", requireAdmin(["super_admin", "ads_specialist"]), async (req, res): Promise<void> => {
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
  const filterRestaurantId = req.query.restaurantId ? parseInt(String(req.query.restaurantId), 10) : null;
  const filterStatus = typeof req.query.status === "string" && req.query.status.trim() ? req.query.status.trim() : null;
  const rawSearch = typeof req.query.search === "string" ? req.query.search.trim() : "";
  if (filterRestaurantId !== null && isNaN(filterRestaurantId)) {
    res.status(400).json({ error: "restaurantId غير صالح" }); return;
  }
  const escapedSearch = rawSearch ? rawSearch.replace(/[%_\\]/g, "\\$&") : "";
  const rawInvLimit  = parseInt(String(req.query.limit  ?? "200"), 10);
  const rawInvOffset = parseInt(String(req.query.offset ?? "0"),   10);
  const invLimit  = Number.isFinite(rawInvLimit)  && rawInvLimit  > 0 ? Math.min(rawInvLimit, 500) : 200;
  const invOffset = Number.isFinite(rawInvOffset) && rawInvOffset >= 0 ? rawInvOffset : 0;

  const rawFromDate = typeof req.query.fromDate === "string" ? req.query.fromDate.trim() : null;
  const rawToDate   = typeof req.query.toDate   === "string" ? req.query.toDate.trim()   : null;
  const fromDateValid = rawFromDate && /^\d{4}-\d{2}-\d{2}$/.test(rawFromDate) ? rawFromDate : null;
  const toDateValid   = rawToDate   && /^\d{4}-\d{2}-\d{2}$/.test(rawToDate)   ? rawToDate   : null;

  const conditions = [];
  if (filterRestaurantId !== null) conditions.push(eq(adInvoicesTable.restaurantId, filterRestaurantId));
  if (filterStatus) conditions.push(eq(adInvoicesTable.status, filterStatus as "pending" | "paid" | "cancelled"));
  if (escapedSearch) conditions.push(sql`(${restaurantsTable.name} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${adInvoicesTable.notes} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\')`);
  if (fromDateValid) conditions.push(sql`${adInvoicesTable.dueDate} >= ${fromDateValid}`);
  if (toDateValid)   conditions.push(sql`${adInvoicesTable.dueDate} <= ${toDateValid}`);
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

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
        adTitle: adsTable.title,
        ownerName: ownerAccountsTable.name,
        ownerEmail: ownerAccountsTable.email,
      })
      .from(adInvoicesTable)
      .innerJoin(restaurantsTable, eq(restaurantsTable.id, adInvoicesTable.restaurantId))
      .innerJoin(adsTable, eq(adsTable.id, adInvoicesTable.adId))
      .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
      .where(whereClause)
      .orderBy(desc(adInvoicesTable.createdAt))
      .limit(invLimit)
      .offset(invOffset),
    db
      .select({ total: count() })
      .from(adInvoicesTable)
      .innerJoin(restaurantsTable, eq(restaurantsTable.id, adInvoicesTable.restaurantId))
      .innerJoin(adsTable, eq(adsTable.id, adInvoicesTable.adId))
      .where(whereClause),
  ]);

  res.setHeader("X-Total-Count", String(invTotal));
  res.json(ListAdInvoicesResponse.parse(rows.map((r) => ({
    ...r,
    ownerName: r.ownerName ?? null,
    ownerEmail: r.ownerEmail ?? null,
    createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt,
    paidAt: r.paidAt instanceof Date ? r.paidAt.toISOString() : r.paidAt,
  }))));
});

router.post("/admin/ad-invoices", requireAdmin(["super_admin", "ads_specialist"]), async (req, res): Promise<void> => {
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

  // Prevent duplicate pending ad invoices for the same ad
  const [existingAdPending] = await db
    .select({ id: adInvoicesTable.id })
    .from(adInvoicesTable)
    .where(and(
      eq(adInvoicesTable.adId, body.data.adId),
      eq(adInvoicesTable.status, "pending"),
    ))
    .limit(1);
  if (existingAdPending) {
    res.status(409).json({ error: "يوجد فاتورة إعلان معلقة بالفعل لهذا الإعلان" }); return;
  }

  const [invoice] = await db
    .insert(adInvoicesTable)
    .values({
      adId: body.data.adId,
      restaurantId: body.data.restaurantId,
      amount: body.data.amount,
      dueDate: firstOfNextMonth(),
      notes: body.data.notes ?? "",
      status: "pending",
    })
    .returning();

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

  const rawSubFromDate = typeof req.query.fromDate === "string" ? req.query.fromDate.trim() : null;
  const rawSubToDate   = typeof req.query.toDate   === "string" ? req.query.toDate.trim()   : null;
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

  // Verify restaurant exists, is approved, and not deleted
  const [restaurant] = await db
    .select({ id: restaurantsTable.id, approvalStatus: restaurantsTable.approvalStatus })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, body.data.restaurantId), isNull(restaurantsTable.deletedAt)))
    .limit(1);
  if (!restaurant) {
    res.status(404).json({ error: "المطعم غير موجود" }); return;
  }
  if (restaurant.approvalStatus !== "approved") {
    res.status(400).json({ error: "لا يمكن إنشاء فاتورة لمطعم لم يُعتمد بعد" }); return;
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
  const params = UpdateSubscriptionInvoiceParams.safeParse(req.params);
  const body = UpdateSubscriptionInvoiceBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message : params.error.message });
    return;
  }

  // Fetch invoice first to get restaurantId and notes for subscription activation
  const [existing] = await db
    .select({ restaurantId: subscriptionInvoicesTable.restaurantId, notes: subscriptionInvoicesTable.notes })
    .from(subscriptionInvoicesTable)
    .where(eq(subscriptionInvoicesTable.id, params.data.invoiceId))
    .limit(1);

  if (!existing) { res.status(404).json({ error: "الفاتورة غير موجودة" }); return; }

  if (body.data.notes !== undefined && body.data.notes.length > 500) {
    res.status(400).json({ error: "الملاحظات لا تتجاوز 500 حرف" }); return;
  }

  const updates: Record<string, unknown> = { status: body.data.status };
  if (body.data.notes !== undefined) updates.notes = body.data.notes;
  if (body.data.amount !== undefined) updates.amount = body.data.amount;
  if (body.data.status === "paid") updates.paidAt = new Date();

  await db.update(subscriptionInvoicesTable).set(updates).where(eq(subscriptionInvoicesTable.id, params.data.invoiceId));

  // When marked as paid: activate the restaurant subscription
  if (body.data.status === "paid") {
    // Extract the number of days from notes (e.g. "تفعيل ذاتي — 9 يوم")
    const notesStr = (body.data.notes ?? existing.notes) ?? "";
    const daysMatch = notesStr.match(/(\d+)\s*يوم/);
    const days = daysMatch ? Number(daysMatch[1]) : 30;
    // Extend from the current end date if it's still in the future; otherwise extend from today
    const [currentSub] = await db
      .select({ subscriptionEndsAt: restaurantsTable.subscriptionEndsAt })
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
    await db.update(restaurantsTable)
      .set({ subscriptionStatus: "active", subscriptionEndsAt: endsAtStr })
      .where(eq(restaurantsTable.id, existing.restaurantId));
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

export default router;
