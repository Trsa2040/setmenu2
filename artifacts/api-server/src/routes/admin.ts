import { Router, type IRouter } from "express";
import { and, asc, count, desc, eq, isNull, isNotNull, sql } from "drizzle-orm";
import {
  adInvoicesTable,
  adsTable,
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
  subscriptionInvoicesTable,
} from "@workspace/db";
import { firstOfNextMonth } from "../lib/billingCron";
import { isLocked, recordFailure } from "../lib/loginRateLimiter";
import {
  DeleteRestaurantParams,
  GetAdminOverviewResponse,
  GetAdminRestaurantFullResponse,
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
import { requireAdmin } from "../middlewares/requireAdmin";
import { logAudit } from "../lib/adminAuditLog";

function lastOfCurrentMonth(): string {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString().slice(0, 10);
}

const router: IRouter = Router();

// Protect all admin routes — must be logged in as admin
router.use(requireAdmin());

router.get("/admin/overview", async (req, res): Promise<void> => {
  await ensureSetMenuSeeded();
  const filterApproval = typeof req.query.approvalStatus === "string" && req.query.approvalStatus.trim()
    ? req.query.approvalStatus.trim()
    : null;
  const filterName = typeof req.query.name === "string" && req.query.name.trim() ? req.query.name.trim() : null;
  const escapedName = filterName ? filterName.replace(/[%_\\]/g, "\\$&") : null;
  const validApprovalStatuses = ["draft", "pending", "approved", "rejected"];
  if (filterApproval && !validApprovalStatuses.includes(filterApproval)) {
    res.status(400).json({ error: "approvalStatus غير صالح" }); return;
  }
  const overviewConditions = [isNull(restaurantsTable.deletedAt)];
  if (filterApproval) overviewConditions.push(eq(restaurantsTable.approvalStatus, filterApproval as "draft" | "pending" | "approved" | "rejected"));
  if (escapedName) overviewConditions.push(sql`${restaurantsTable.name} ilike ${"%" + escapedName + "%"} ESCAPE '\\'`);
  // Exclude branches of deactivated owners (owner isActive filter applied on leftJoin result)
  overviewConditions.push(sql`(${ownerAccountsTable.id} IS NULL OR ${ownerAccountsTable.isActive} = true)`);
  const [rows, [{ dbTotal }]] = await Promise.all([
    db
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
        visitClicks: restaurantAnalyticsTable.visitClicks,
        callClicks: restaurantAnalyticsTable.callClicks,
        locationClicks: restaurantAnalyticsTable.locationClicks,
        shareClicks: restaurantAnalyticsTable.shareClicks,
        ownerName: ownerAccountsTable.name,
        ownerEmail: ownerAccountsTable.email,
        requiresReApproval: restaurantsTable.requiresReApproval,
      })
      .from(restaurantsTable)
      .innerJoin(citiesTable, eq(citiesTable.id, restaurantsTable.cityId))
      .leftJoin(restaurantAnalyticsTable, eq(restaurantAnalyticsTable.restaurantId, restaurantsTable.id))
      .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
      .where(and(...overviewConditions))
      .orderBy(desc(restaurantsTable.updatedAt), asc(restaurantsTable.id))
      .limit(2000),
    db
      .select({ dbTotal: count() })
      .from(restaurantsTable)
      .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
      .where(and(...overviewConditions)),
  ]);

  const today = new Date().toISOString().split("T")[0];
  const [activeAdsRow] = await db
    .select({ cnt: count() })
    .from(adsTable)
    .where(sql`${adsTable.status} = 'active' AND ${adsTable.startDate} <= ${today} AND ${adsTable.endDate} >= ${today}`);

  const [pendingSubRow] = await db
    .select({ cnt: count() })
    .from(subscriptionInvoicesTable)
    .innerJoin(restaurantsTable, eq(restaurantsTable.id, subscriptionInvoicesTable.restaurantId))
    .where(and(eq(subscriptionInvoicesTable.status, "pending"), isNull(restaurantsTable.deletedAt)));

  const [pendingAdInvRow] = await db
    .select({ cnt: count() })
    .from(adInvoicesTable)
    .innerJoin(restaurantsTable, eq(restaurantsTable.id, adInvoicesTable.restaurantId))
    .where(and(eq(adInvoicesTable.status, "pending"), isNull(restaurantsTable.deletedAt)));

  const [unreadMsgRow] = await db
    .select({ cnt: count() })
    .from(ownerToAdminMessagesTable)
    .innerJoin(restaurantsTable, eq(restaurantsTable.id, ownerToAdminMessagesTable.restaurantId))
    .where(and(eq(ownerToAdminMessagesTable.isRead, false), isNull(restaurantsTable.deletedAt)));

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
      visitClicks: row.visitClicks ?? 0,
      callClicks: row.callClicks ?? 0,
      locationClicks: row.locationClicks ?? 0,
      shareClicks: row.shareClicks ?? 0,
    },
    ownerName: row.ownerName ?? null,
    ownerEmail: row.ownerEmail ?? null,
    requiresReApproval: row.requiresReApproval ?? false,
  }));

  // Daily sign-up trend: last 30 days
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 29);
  const thirtyDaysAgoStr = thirtyDaysAgo.toISOString().split("T")[0];
  const signupTrendRows = await db
    .select({
      day: sql<string>`TO_CHAR(DATE(${restaurantsTable.createdAt}), 'YYYY-MM-DD')`,
      count: count(),
    })
    .from(restaurantsTable)
    .where(and(isNull(restaurantsTable.deletedAt), sql`DATE(${restaurantsTable.createdAt}) >= ${thirtyDaysAgoStr}::date`))
    .groupBy(sql`DATE(${restaurantsTable.createdAt})`)
    .orderBy(sql`DATE(${restaurantsTable.createdAt})`);

  // Total subscription revenue: sum of all paid subscription invoices
  const [revenueRow] = await db
    .select({ total: sql<string>`COALESCE(SUM(amount), 0)` })
    .from(subscriptionInvoicesTable)
    .where(eq(subscriptionInvoicesTable.status, "paid"));

  const [[deletedRow], [ownerAccountsCountRow]] = await Promise.all([
    db.select({ cnt: count() }).from(restaurantsTable).where(isNotNull(restaurantsTable.deletedAt)),
    db.select({ cnt: count() }).from(ownerAccountsTable),
  ]);

  const overview = {
    totalRestaurants: Number(dbTotal ?? restaurants.length),
    totalOwnerAccounts: Number(ownerAccountsCountRow?.cnt ?? 0),
    deletedRestaurants: Number(deletedRow?.cnt ?? 0),
    activeSubscriptions: restaurants.filter((item) => item.subscriptionStatus === "active" && (!item.subscriptionEndsAt || item.subscriptionEndsAt >= new Date().toISOString().slice(0, 10))).length,
    expiredOrInactiveSubscriptions: restaurants.filter((item) => item.subscriptionStatus !== "active" || (item.subscriptionEndsAt ? item.subscriptionEndsAt < new Date().toISOString().slice(0, 10) : false)).length,
    pendingApprovals: restaurants.filter((item) => item.approvalStatus === "pending").length,
    pendingSubscriptionRequests: Number(pendingSubRow?.cnt ?? 0),
    pendingAdInvoices: Number(pendingAdInvRow?.cnt ?? 0),
    unreadMessages: Number(unreadMsgRow?.cnt ?? 0),
    totalVisitClicks: restaurants.reduce((total, item) => total + item.analytics.visitClicks, 0),
    totalCallClicks: restaurants.reduce((total, item) => total + item.analytics.callClicks, 0),
    totalLocationClicks: restaurants.reduce((total, item) => total + item.analytics.locationClicks, 0),
    totalActiveAds: activeAdsRow?.cnt ?? 0,
    totalSubscriptionRevenue: Number(revenueRow?.total ?? 0),
    signupTrend: signupTrendRows.map((r) => ({ day: r.day, count: Number(r.count) })),
    restaurants,
  };

  // Expose true DB total so clients can detect when the 2000-row hard cap is hit
  res.setHeader("X-Total-Count", String(Number(dbTotal ?? restaurants.length)));
  res.json(GetAdminOverviewResponse.parse(overview));
});

router.delete("/admin/restaurants/:restaurantId/permanent", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const params = DeleteRestaurantParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }

  const id = params.data.restaurantId;

  const [row] = await db.select({ id: restaurantsTable.id, name: restaurantsTable.name, ownerAccountId: restaurantsTable.ownerAccountId }).from(restaurantsTable)
    .where(eq(restaurantsTable.id, id));

  if (!row) { res.status(404).json({ error: "not found" }); return; }

  // Delete all child rows first (respecting FK order) before removing the restaurant
  await db.delete(adInvoicesTable).where(eq(adInvoicesTable.restaurantId, id));
  await db.delete(adsTable).where(eq(adsTable.restaurantId, id));
  await db.delete(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.restaurantId, id));
  await db.delete(branchMessagesTable).where(eq(branchMessagesTable.restaurantId, id));
  await db.delete(ownerToAdminMessagesTable).where(eq(ownerToAdminMessagesTable.restaurantId, id));
  await db.delete(restaurantAnalyticsTable).where(eq(restaurantAnalyticsTable.restaurantId, id));
  await db.delete(restaurantAnalyticsDailyTable).where(eq(restaurantAnalyticsDailyTable.restaurantId, id));
  await db.delete(menuItemsTable).where(eq(menuItemsTable.restaurantId, id));
  await db.delete(mealPackagesTable).where(eq(mealPackagesTable.restaurantId, id));
  await db.delete(restaurantImagesTable).where(eq(restaurantImagesTable.restaurantId, id));
  await db.delete(restaurantsTable).where(eq(restaurantsTable.id, id));

  await logAudit(req, "permanent_delete_restaurant", {
    targetType: "restaurant",
    targetId: id,
    targetName: row.name,
    details: `حذف نهائي للمنشأة وجميع بياناتها — معرّف المالك: ${row.ownerAccountId ?? "غير معروف"}`,
  });

  res.json({ ok: true });
});

router.get("/admin/restaurants/:restaurantId/full", async (req, res): Promise<void> => {
  const params = DeleteRestaurantParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }

  const [row] = await db
    .select({
      id: restaurantsTable.id,
      name: restaurantsTable.name,
      email: restaurantsTable.email,
      phone: restaurantsTable.phone,
      cityId: restaurantsTable.cityId,
      cityNameAr: citiesTable.nameAr,
      kind: restaurantsTable.kind,
      venueType: restaurantsTable.venueType,
      cuisineType: restaurantsTable.cuisineType,
      summary: restaurantsTable.summary,
      googleMapsUrl: restaurantsTable.googleMapsUrl,
      logoUrl: restaurantsTable.logoUrl,
      rating: restaurantsTable.rating,
      ratingCount: restaurantsTable.ratingCount,
      approvalStatus: restaurantsTable.approvalStatus,
      rejectionReason: restaurantsTable.rejectionReason,
      adminNotes: restaurantsTable.adminNotes,
      subscriptionStatus: restaurantsTable.subscriptionStatus,
      subscriptionEndsAt: restaurantsTable.subscriptionEndsAt,
      commercialRegImageUrl: restaurantsTable.commercialRegImageUrl,
      commercialRegNumber: restaurantsTable.commercialRegNumber,
      commercialRegName: restaurantsTable.commercialRegName,
      shopLicenseImageUrl: restaurantsTable.shopLicenseImageUrl,
      requiresReApproval: restaurantsTable.requiresReApproval,
      createdAt: restaurantsTable.createdAt,
      ownerAccountId: restaurantsTable.ownerAccountId,
      ownerName: ownerAccountsTable.name,
      ownerEmail: ownerAccountsTable.email,
      ownerPhone: ownerAccountsTable.phone,
      ownerIsActive: ownerAccountsTable.isActive,
    })
    .from(restaurantsTable)
    .innerJoin(citiesTable, eq(citiesTable.id, restaurantsTable.cityId))
    .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
    .where(and(eq(restaurantsTable.id, params.data.restaurantId), isNull(restaurantsTable.deletedAt)));

  if (!row) { res.status(404).json({ error: "not found" }); return; }

  const [packages, images, analyticsRows, menuItemsRows] = await Promise.all([
    db.select().from(mealPackagesTable).where(eq(mealPackagesTable.restaurantId, row.id)).orderBy(asc(mealPackagesTable.id)),
    db.select().from(restaurantImagesTable).where(eq(restaurantImagesTable.restaurantId, row.id)).orderBy(asc(restaurantImagesTable.sortOrder)),
    db.select().from(restaurantAnalyticsTable).where(eq(restaurantAnalyticsTable.restaurantId, row.id)),
    db.select().from(menuItemsTable).where(eq(menuItemsTable.restaurantId, row.id)).orderBy(asc(menuItemsTable.sortOrder)),
  ]);

  const owner = row.ownerAccountId && row.ownerName
    ? { id: row.ownerAccountId, name: row.ownerName, email: row.ownerEmail!, phone: row.ownerPhone ?? null, isActive: row.ownerIsActive! }
    : null;

  await logAudit(req, "view_restaurant_detail", {
    targetType: "restaurant",
    targetId: row.id,
    targetName: row.name,
    details: "admin viewed full restaurant detail",
  });

  res.json(GetAdminRestaurantFullResponse.parse({
    ...row,
    owner,
    packages,
    venueGallery: images.filter(i => i.imageType === "venue").map(({ imageType, restaurantId, ...img }) => img),
    menuGallery: images.filter(i => i.imageType === "menu").map(({ imageType, restaurantId, ...img }) => img),
    menuItems: menuItemsRows,
    analytics: analyticsRows[0] ?? { visitClicks: 0, callClicks: 0, locationClicks: 0, shareClicks: 0 },
  }));
});

router.delete("/admin/restaurants/:restaurantId", async (req, res): Promise<void> => {
  const params = DeleteRestaurantParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [existing] = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, params.data.restaurantId), isNull(restaurantsTable.deletedAt)))
    .limit(1);

  if (!existing) {
    res.status(404).json({ error: "المطعم غير موجود أو تم حذفه مسبقاً" });
    return;
  }

  await Promise.all([
    db.update(restaurantsTable)
      .set({ deletedAt: new Date(), subscriptionStatus: "inactive" })
      .where(eq(restaurantsTable.id, params.data.restaurantId)),
    db.update(subscriptionInvoicesTable)
      .set({ status: "cancelled" })
      .where(and(eq(subscriptionInvoicesTable.restaurantId, params.data.restaurantId), eq(subscriptionInvoicesTable.status, "pending"))),
    db.update(adInvoicesTable)
      .set({ status: "cancelled" })
      .where(and(eq(adInvoicesTable.restaurantId, params.data.restaurantId), eq(adInvoicesTable.status, "pending"))),
  ]);

  await Promise.all([
    logAudit(req, "delete_restaurant", {
      targetType: "restaurant",
      targetId: existing.id,
      targetName: existing.name,
      details: "تم حذف المطعم (حذف ناعم)",
    }),
    db.insert(branchMessagesTable).values({
      restaurantId: existing.id,
      subject: "تحديث بشأن حساب منشأتك",
      body: `مرحباً،\n\nنودّ إعلامك بأن منشأتك «${existing.name}» قد تمت إزالتها من منصة سيت منيو.\n\nإذا كنت تعتقد أن هذا حدث بشكل خاطئ، يرجى التواصل مع فريق الدعم.`,
      isRead: false,
    }),
  ]);

  res.status(204).end();
});

router.patch("/admin/restaurants/:restaurantId/restore", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const restaurantId = Number(req.params.restaurantId);
  if (isNaN(restaurantId)) { res.status(400).json({ error: "معرّف غير صالح" }); return; }

  const [existing] = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name, deletedAt: restaurantsTable.deletedAt })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, restaurantId), isNotNull(restaurantsTable.deletedAt)))
    .limit(1);

  if (!existing) { res.status(404).json({ error: "المنشأة غير موجودة في الأرشيف" }); return; }

  await db.update(restaurantsTable).set({ deletedAt: null }).where(eq(restaurantsTable.id, restaurantId));
  await logAudit(req, "restore_restaurant", { targetType: "restaurant", targetId: restaurantId, targetName: existing.name });

  res.json({ id: restaurantId, name: existing.name });
});

router.get("/admin/restaurants/archived", async (req, res): Promise<void> => {
  const rawLimit = parseInt(String(req.query.limit ?? "100"), 10);
  const rawOffset = parseInt(String(req.query.offset ?? "0"), 10);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 500) : 100;
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;

  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: restaurantsTable.id,
        name: restaurantsTable.name,
        kind: restaurantsTable.kind,
        email: restaurantsTable.email,
        cityNameAr: citiesTable.nameAr,
        deletedAt: restaurantsTable.deletedAt,
        ownerName: ownerAccountsTable.name,
        ownerEmail: ownerAccountsTable.email,
      })
      .from(restaurantsTable)
      .innerJoin(citiesTable, eq(citiesTable.id, restaurantsTable.cityId))
      .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
      .where(isNotNull(restaurantsTable.deletedAt))
      .orderBy(asc(restaurantsTable.deletedAt))
      .limit(limit)
      .offset(offset),
    db.select({ total: count() }).from(restaurantsTable).where(isNotNull(restaurantsTable.deletedAt)),
  ]);

  res.setHeader("X-Total-Count", total);
  res.setHeader("X-Limit", limit);
  res.setHeader("X-Offset", offset);
  res.json(GetArchivedRestaurantsResponse.parse(rows));
});

router.patch("/admin/restaurants/:restaurantId/approval", async (req, res): Promise<void> => {
  const params = UpdateRestaurantApprovalParams.safeParse(req.params);
  const body = UpdateRestaurantApprovalBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message ?? "Invalid body" : params.error.message });
    return;
  }

  const restaurantId = params.data.restaurantId;
  const isApproving = body.data.approvalStatus === "approved";

  // Require a rejection reason when rejecting
  if (body.data.approvalStatus === "rejected" && !body.data.rejectionReason?.trim()) {
    res.status(400).json({ error: "يجب تحديد سبب الرفض عند رفض المنشأة" }); return;
  }
  if (body.data.rejectionReason && body.data.rejectionReason.length > 500) {
    res.status(400).json({ error: "سبب الرفض لا يتجاوز 500 حرف" }); return;
  }

  const [beforeUpdate] = await db.select({ name: restaurantsTable.name, deletedAt: restaurantsTable.deletedAt, subscriptionStatus: restaurantsTable.subscriptionStatus, subscriptionEndsAt: restaurantsTable.subscriptionEndsAt }).from(restaurantsTable).where(eq(restaurantsTable.id, restaurantId)).limit(1);
  if (!beforeUpdate || beforeUpdate.deletedAt) {
    res.status(404).json({ error: "المنشأة غير موجودة" }); return;
  }

  // Only activate/reset subscription when approving an inactive/expired restaurant
  const alreadyActive = beforeUpdate.subscriptionStatus === "active";
  await db.update(restaurantsTable).set({
    approvalStatus: body.data.approvalStatus,
    rejectionReason: body.data.approvalStatus === "rejected" ? (body.data.rejectionReason ?? null) : null,
    requiresReApproval: false, // always clear the flag when admin takes any approval action
    ...(isApproving && !alreadyActive
      ? { subscriptionStatus: "active" as const, subscriptionEndsAt: lastOfCurrentMonth() }
      : !isApproving
        ? { subscriptionStatus: "expired" as const }
        : {}),
  }).where(eq(restaurantsTable.id, restaurantId));

  const statusLabels: Record<string, string> = {
    approved: "قبول واعتماد",
    rejected: "رفض",
    pending: "تعليق",
    hidden: "إخفاء",
    draft: "مسودة",
  };
  const details = body.data.approvalStatus === "rejected" && body.data.rejectionReason
    ? `السبب: ${body.data.rejectionReason}`
    : undefined;
  // Notify the restaurant owner via an in-app branch message
  // For re-approval of already-active branches, fetch current subscription dates
  const effectiveStartsAt = new Date().toISOString().slice(0, 10);
  const effectiveEndsAt = alreadyActive
    ? (beforeUpdate as { subscriptionEndsAt?: string | Date }).subscriptionEndsAt
      ? String((beforeUpdate as { subscriptionEndsAt?: string | Date }).subscriptionEndsAt).slice(0, 10)
      : lastOfCurrentMonth()
    : lastOfCurrentMonth();
  const notifyBody = isApproving
    ? alreadyActive
      ? `مرحباً،\n\nتم تحديث بيانات منشأتك «${beforeUpdate.name}» والموافقة عليها مجدداً في منصة سيت منيو.\n\nاشتراكك ساري حتى: ${effectiveEndsAt}\n\nشكراً لثقتك بنا.`
      : `مرحباً،\n\nيسعدنا إخبارك بأن منشأتك «${beforeUpdate.name}» قد تمت الموافقة عليها واعتمادها في منصة سيت منيو.\n\nتاريخ بداية الاشتراك: ${effectiveStartsAt}\nتاريخ انتهاء الاشتراك: ${effectiveEndsAt}\n\nيمكنك الآن الاستفادة من جميع خدمات المنصة.\n\nشكراً لثقتك بنا.`
    : `مرحباً،\n\nنأسف لإخبارك بأن منشأتك «${beforeUpdate.name}» لم تستوفِ متطلبات الاعتماد حالياً.${body.data.rejectionReason ? `\n\nسبب الرفض: ${body.data.rejectionReason}` : ""}\n\nيرجى التواصل معنا لمزيد من التفاصيل.`;
  const notifySubject = isApproving ? "تمت الموافقة على منشأتك ✅" : "تحديث حالة منشأتك ❌";
  await Promise.all([
    logAudit(req, `approval_${body.data.approvalStatus}`, {
      targetType: "restaurant",
      targetId: restaurantId,
      targetName: beforeUpdate?.name,
      details: [statusLabels[body.data.approvalStatus], details].filter(Boolean).join(" — "),
    }),
    db.insert(branchMessagesTable).values({
      restaurantId,
      subject: notifySubject,
      body: notifyBody,
      isRead: false,
    }),
  ]);

  // Cancel any pending invoices (subscription + ad) when rejecting/hiding/suspending
  // Also expire the subscription status so the branch is no longer shown as active
  if (!isApproving) {
    await Promise.all([
      db.update(subscriptionInvoicesTable)
        .set({ status: "cancelled" })
        .where(and(
          eq(subscriptionInvoicesTable.restaurantId, restaurantId),
          eq(subscriptionInvoicesTable.status, "pending"),
        )),
      db.update(adInvoicesTable)
        .set({ status: "cancelled" })
        .where(and(
          eq(adInvoicesTable.restaurantId, restaurantId),
          eq(adInvoicesTable.status, "pending"),
        )),
      db.update(restaurantsTable)
        .set({ subscriptionStatus: "inactive" })
        .where(and(
          eq(restaurantsTable.id, restaurantId),
          eq(restaurantsTable.subscriptionStatus, "active"),
        )),
    ]);
  }

  // Auto-create a pending subscription invoice when approving,
  // unless one already exists as pending for the current billing period.
  if (isApproving) {
    const dueDate = firstOfNextMonth();
    const existing = await db
      .select({ id: subscriptionInvoicesTable.id })
      .from(subscriptionInvoicesTable)
      .where(
        and(
          eq(subscriptionInvoicesTable.restaurantId, restaurantId),
          eq(subscriptionInvoicesTable.dueDate, dueDate),
        )
      )
      .limit(1);

    if (existing.length === 0) {
      const todayStr = new Date().toISOString().slice(0, 10);
      const monthlyRateSAR = parseFloat(process.env.SUBSCRIPTION_MONTHLY_RATE_SAR ?? "0");
      const invoiceAmount = Number.isFinite(monthlyRateSAR) && monthlyRateSAR > 0 ? monthlyRateSAR : 0;
      await db.insert(subscriptionInvoicesTable).values({
        restaurantId,
        amount: invoiceAmount,
        dueDate,
        status: "pending",
        notes: `فاتورة تلقائية عند الاعتماد | تاريخ الاعتماد: ${todayStr}`,
      });
    }
  }

  const detail = await getRestaurantForAdmin(restaurantId);
  res.json(UpdateRestaurantApprovalResponse.parse(detail));
});

/* ── Admin internal notes ── */
router.patch("/admin/restaurants/:restaurantId/notes", requireAdmin(["super_admin", "verifier"]), async (req, res): Promise<void> => {
  const restaurantId = Number(req.params.restaurantId);
  if (!Number.isInteger(restaurantId) || restaurantId <= 0) {
    res.status(400).json({ error: "معرّف المنشأة غير صالح" }); return;
  }
  const { adminNotes } = req.body as { adminNotes?: unknown };
  if (adminNotes !== null && adminNotes !== undefined && typeof adminNotes !== "string") {
    res.status(400).json({ error: "adminNotes يجب أن يكون نصاً أو null" }); return;
  }
  const trimmedNotes = typeof adminNotes === "string" ? adminNotes.trim().slice(0, 5000) : null;

  const [restaurant] = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, restaurantId), isNull(restaurantsTable.deletedAt)))
    .limit(1);
  if (!restaurant) { res.status(404).json({ error: "المنشأة غير موجودة" }); return; }

  await db
    .update(restaurantsTable)
    .set({ adminNotes: trimmedNotes })
    .where(eq(restaurantsTable.id, restaurantId));

  await logAudit(req, "update_admin_notes", {
    targetType: "restaurant",
    targetId: restaurantId,
    targetName: restaurant.name,
    details: trimmedNotes ? "تحديث ملاحظات داخلية" : "حذف الملاحظات الداخلية",
  });

  res.json({ ok: true });
});

router.patch("/admin/restaurants/:restaurantId/subscription", async (req, res): Promise<void> => {
  const params = UpdateRestaurantSubscriptionParams.safeParse(req.params);
  const body = UpdateRestaurantSubscriptionBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message ?? "Invalid body" : params.error.message });
    return;
  }

  const endsAtStr = body.data.subscriptionEndsAt.toISOString().slice(0, 10);
  const todayStr = new Date().toISOString().slice(0, 10);

  // When activating, the end date must be strictly in the future
  if (body.data.subscriptionStatus === "active" && endsAtStr <= todayStr) {
    res.status(400).json({ error: "تاريخ انتهاء الاشتراك يجب أن يكون في المستقبل عند التفعيل" });
    return;
  }

  const [subRestaurant] = await db.select({ name: restaurantsTable.name }).from(restaurantsTable).where(eq(restaurantsTable.id, params.data.restaurantId)).limit(1);
  if (!subRestaurant) {
    res.status(404).json({ error: "المنشأة غير موجودة" });
    return;
  }

  await db
    .update(restaurantsTable)
    .set({ subscriptionStatus: body.data.subscriptionStatus, subscriptionEndsAt: endsAtStr })
    .where(eq(restaurantsTable.id, params.data.restaurantId));

  const actionLabel = body.data.subscriptionStatus === "active" ? "تفعيل إداري" : "إيقاف إداري";
  const notifySubject = body.data.subscriptionStatus === "active"
    ? "✅ تم تفعيل اشتراكك"
    : "⚠️ تم إيقاف اشتراكك";
  const notifyBody = body.data.subscriptionStatus === "active"
    ? `تهانينا! تم تفعيل اشتراك منشأتك "${subRestaurant.name}" حتى تاريخ ${endsAtStr}.`
    : `تم إيقاف اشتراك منشأتك "${subRestaurant.name}" بواسطة الإدارة بتاريخ ${todayStr}.`;

  await Promise.all([
    logAudit(req, body.data.subscriptionStatus === "active" ? "subscription_activate" : "subscription_deactivate", {
      targetType: "restaurant",
      targetId: params.data.restaurantId,
      targetName: subRestaurant?.name,
      details: `${actionLabel} — ينتهي: ${endsAtStr}`,
    }),
    db.insert(branchMessagesTable).values({
      restaurantId: params.data.restaurantId,
      subject: notifySubject,
      body: notifyBody,
      isRead: false,
    }),
  ]);

  // Record every admin subscription change in the invoice audit trail
  const monthlyRateForChange = parseFloat(process.env.SUBSCRIPTION_MONTHLY_RATE_SAR ?? "0");
  const changeInvoiceAmount = Number.isFinite(monthlyRateForChange) && monthlyRateForChange > 0 ? monthlyRateForChange : 0;
  await db.insert(subscriptionInvoicesTable).values({
    restaurantId: params.data.restaurantId,
    amount: changeInvoiceAmount,
    dueDate: firstOfNextMonth(),
    notes: `${actionLabel} | تاريخ التعديل: ${todayStr} | ينتهي: ${endsAtStr}`,
    status: body.data.subscriptionStatus === "active" ? "paid" : "cancelled",
  });

  const detail = await getRestaurantForAdmin(params.data.restaurantId);
  res.json(UpdateRestaurantSubscriptionResponse.parse(detail));
});

/* ── Messages (owner → admin inbox) ── */

router.get("/admin/messages/inbox", async (req, res): Promise<void> => {
  const rawLimit  = parseInt(String(req.query.limit  ?? "200"), 10);
  const rawOffset = parseInt(String(req.query.offset ?? "0"),   10);
  const limit  = Number.isFinite(rawLimit)  && rawLimit  > 0 ? Math.min(rawLimit, 500) : 200;
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
  const rawSearch = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const unreadOnly = req.query.unread === "true";

  const escapedSearch = rawSearch ? rawSearch.replace(/[%_\\]/g, "\\$&") : "";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const conditions: any[] = [isNull(restaurantsTable.deletedAt)];
  if (escapedSearch) {
    conditions.push(sql`(${ownerToAdminMessagesTable.subject} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${ownerToAdminMessagesTable.body} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${restaurantsTable.name} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\')`);
  }
  if (unreadOnly) conditions.push(eq(ownerToAdminMessagesTable.isRead, false));
  const whereClause = and(...conditions);

  const [messages, [{ total }]] = await Promise.all([
    db
      .select({
        id: ownerToAdminMessagesTable.id,
        restaurantId: ownerToAdminMessagesTable.restaurantId,
        restaurantName: restaurantsTable.name,
        subject: ownerToAdminMessagesTable.subject,
        body: ownerToAdminMessagesTable.body,
        isRead: ownerToAdminMessagesTable.isRead,
        createdAt: ownerToAdminMessagesTable.createdAt,
      })
      .from(ownerToAdminMessagesTable)
      .innerJoin(restaurantsTable, eq(restaurantsTable.id, ownerToAdminMessagesTable.restaurantId))
      .where(whereClause)
      .orderBy(desc(ownerToAdminMessagesTable.createdAt))
      .limit(limit)
      .offset(offset),
    db
      .select({ total: count() })
      .from(ownerToAdminMessagesTable)
      .innerJoin(restaurantsTable, eq(restaurantsTable.id, ownerToAdminMessagesTable.restaurantId))
      .where(whereClause),
  ]);

  res.setHeader("X-Total-Count", String(total));
  res.setHeader("X-Limit", limit);
  res.setHeader("X-Offset", offset);
  res.json(messages);
});

router.patch("/admin/messages/inbox/:messageId/read", async (req, res): Promise<void> => {
  const id = Number(req.params.messageId);
  if (!id) { res.status(400).json({ error: "معرّف غير صالح" }); return; }
  const [msg] = await db
    .update(ownerToAdminMessagesTable)
    .set({ isRead: true })
    .where(eq(ownerToAdminMessagesTable.id, id))
    .returning();
  if (!msg) { res.status(404).json({ error: "الرسالة غير موجودة" }); return; }
  const [restaurant] = await db.select({ name: restaurantsTable.name }).from(restaurantsTable).where(eq(restaurantsTable.id, msg.restaurantId)).limit(1);
  res.json({ ...msg, restaurantName: restaurant?.name ?? "" });
});

/* ── Messages (admin → branch) ── */

router.get("/admin/messages", async (req, res): Promise<void> => {
  const rawLimit = parseInt(String(req.query.limit ?? "200"), 10);
  const rawOffset = parseInt(String(req.query.offset ?? "0"), 10);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 500) : 200;
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
  const rawSearch = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const unreadOnly = req.query.unread === "true";

  const escapedSearch = rawSearch ? rawSearch.replace(/[%_\\]/g, "\\$&") : "";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const conditions: any[] = [];
  if (escapedSearch) {
    conditions.push(sql`(${branchMessagesTable.subject} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${branchMessagesTable.body} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${restaurantsTable.name} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\')`);
  }
  if (unreadOnly) conditions.push(eq(branchMessagesTable.isRead, false));
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [messages, [{ total }]] = await Promise.all([
    db
      .select({
        id: branchMessagesTable.id,
        restaurantId: branchMessagesTable.restaurantId,
        restaurantName: restaurantsTable.name,
        subject: branchMessagesTable.subject,
        body: branchMessagesTable.body,
        isRead: branchMessagesTable.isRead,
        createdAt: branchMessagesTable.createdAt,
      })
      .from(branchMessagesTable)
      .leftJoin(restaurantsTable, eq(restaurantsTable.id, branchMessagesTable.restaurantId))
      .where(whereClause)
      .orderBy(desc(branchMessagesTable.createdAt))
      .limit(limit)
      .offset(offset),
    db
      .select({ total: count() })
      .from(branchMessagesTable)
      .leftJoin(restaurantsTable, eq(restaurantsTable.id, branchMessagesTable.restaurantId))
      .where(whereClause),
  ]);

  // Return array for backward compatibility; expose pagination metadata via headers
  res.setHeader("X-Total-Count", total);
  res.setHeader("X-Limit", limit);
  res.setHeader("X-Offset", offset);
  res.json(messages);
});

router.post("/admin/messages", async (req, res): Promise<void> => {
  // Rate-limit: max 20 admin messages per admin per 10 min (anti-spam)
  const adminId = req.session.adminAccountId ?? "anon";
  const msgRlKey = `admin_msg:${adminId}`;
  if (isLocked(msgRlKey)) {
    res.status(429).json({ error: "طلبات كثيرة جداً. يرجى المحاولة لاحقاً" }); return;
  }
  const { isLocked: nowLocked } = recordFailure(msgRlKey);
  if (nowLocked) {
    res.status(429).json({ error: "طلبات كثيرة جداً. يرجى المحاولة لاحقاً" }); return;
  }

  const { restaurantId, subject, body: msgBody } = req.body as { restaurantId?: unknown; subject?: unknown; body?: unknown };
  if (!restaurantId || typeof restaurantId !== "number" || !Number.isInteger(restaurantId) || restaurantId <= 0) {
    res.status(400).json({ error: "معرّف المنشأة غير صالح" }); return;
  }
  if (!subject || typeof subject !== "string" || !subject.trim()) {
    res.status(400).json({ error: "الموضوع مطلوب" }); return;
  }
  if (subject.length > 200) {
    res.status(400).json({ error: "الموضوع لا يتجاوز 200 حرف" }); return;
  }
  if (!msgBody || typeof msgBody !== "string" || !msgBody.trim()) {
    res.status(400).json({ error: "نص الرسالة مطلوب" }); return;
  }
  if (msgBody.length > 2000) {
    res.status(400).json({ error: "الرسالة لا تتجاوز 2000 حرف" }); return;
  }

  const [restaurant] = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, restaurantId), isNull(restaurantsTable.deletedAt)))
    .limit(1);

  if (!restaurant) { res.status(404).json({ error: "المنشأة غير موجودة أو محذوفة" }); return; }

  const [msg] = await db
    .insert(branchMessagesTable)
    .values({ restaurantId, subject: subject.trim(), body: msgBody.trim() })
    .returning();

  // Mark all unread owner→admin messages from this restaurant as read when admin replies
  await db
    .update(ownerToAdminMessagesTable)
    .set({ isRead: true })
    .where(and(
      eq(ownerToAdminMessagesTable.restaurantId, restaurantId),
      eq(ownerToAdminMessagesTable.isRead, false),
    ));

  await logAudit(req, "send_message", {
    targetType: "restaurant",
    targetId: restaurantId,
    targetName: restaurant.name,
    details: `رسالة إلى الفرع — الموضوع: ${(subject as string).trim().slice(0, 60)}`,
  });

  res.status(201).json({ ...msg, restaurantName: restaurant.name });
});

/* ── Rating Reset ── */

router.post("/admin/restaurants/:restaurantId/reset-rating", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const restaurantId = Number(req.params.restaurantId);
  if (!Number.isFinite(restaurantId) || restaurantId <= 0) {
    res.status(400).json({ error: "معرّف المنشأة غير صالح" }); return;
  }

  const [restaurant] = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name, rating: restaurantsTable.rating, ratingCount: restaurantsTable.ratingCount })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, restaurantId), isNull(restaurantsTable.deletedAt)))
    .limit(1);

  if (!restaurant) { res.status(404).json({ error: "المنشأة غير موجودة أو محذوفة" }); return; }

  await db
    .update(restaurantsTable)
    .set({ rating: "0", ratingCount: 0 })
    .where(eq(restaurantsTable.id, restaurantId));

  await logAudit(req, "reset_rating", {
    targetType: "restaurant",
    targetId: restaurantId,
    targetName: restaurant.name,
    details: `تم إعادة تعيين التقييم من ${restaurant.rating} (${restaurant.ratingCount} تقييم)`,
  });

  res.json({ success: true });
});

/* ── CSV Export ── */

router.get("/admin/export/restaurants", requireAdmin(["super_admin"]), async (_req, res): Promise<void> => {
  // Hard cap at 10,000 rows to prevent OOM on large datasets
  const rows = await db
    .select({
      id: restaurantsTable.id,
      name: restaurantsTable.name,
      email: restaurantsTable.email,
      kind: restaurantsTable.kind,
      cityId: restaurantsTable.cityId,
      phone: restaurantsTable.phone,
      approvalStatus: restaurantsTable.approvalStatus,
      subscriptionStatus: restaurantsTable.subscriptionStatus,
      subscriptionEndsAt: restaurantsTable.subscriptionEndsAt,
      rating: restaurantsTable.rating,
      ratingCount: restaurantsTable.ratingCount,
      cuisineType: restaurantsTable.cuisineType,
      commercialRegNumber: restaurantsTable.commercialRegNumber,
      rejectionReason: restaurantsTable.rejectionReason,
      createdAt: restaurantsTable.createdAt,
      ownerName: ownerAccountsTable.name,
      ownerEmail: ownerAccountsTable.email,
      ownerPhone: ownerAccountsTable.phone,
    })
    .from(restaurantsTable)
    .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
    .where(isNull(restaurantsTable.deletedAt))
    .orderBy(asc(restaurantsTable.id))
    .limit(10000);

  const headers = ["id", "name", "email", "kind", "cityId", "phone", "approvalStatus", "subscriptionStatus", "subscriptionEndsAt", "rating", "ratingCount", "cuisineType", "commercialRegNumber", "rejectionReason", "createdAt", "ownerName", "ownerEmail", "ownerPhone"];
  const escape = (v: unknown) => {
    const s = v == null ? "" : String(v instanceof Date ? v.toISOString() : v);
    return `"${s.replace(/"/g, '""')}"`;
  };
  const csv = [headers.join(","), ...rows.map((r) => headers.map((h) => escape((r as Record<string, unknown>)[h])).join(","))].join("\n");

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="restaurants-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(csv);
});

router.get("/admin/export/invoices", requireAdmin(["super_admin", "finance_manager"]), async (_req, res): Promise<void> => {
  const [subRows, adRows] = await Promise.all([
    db.select({
      type: sql<string>`'subscription'`,
      id: subscriptionInvoicesTable.id,
      restaurantId: subscriptionInvoicesTable.restaurantId,
      restaurantName: restaurantsTable.name,
      amount: subscriptionInvoicesTable.amount,
      status: subscriptionInvoicesTable.status,
      dueDate: subscriptionInvoicesTable.dueDate,
      paidAt: subscriptionInvoicesTable.paidAt,
      notes: subscriptionInvoicesTable.notes,
      createdAt: subscriptionInvoicesTable.createdAt,
    })
    .from(subscriptionInvoicesTable)
    .leftJoin(restaurantsTable, eq(restaurantsTable.id, subscriptionInvoicesTable.restaurantId))
    .orderBy(desc(subscriptionInvoicesTable.createdAt))
    .limit(5000),
    db.select({
      type: sql<string>`'ad'`,
      id: adInvoicesTable.id,
      restaurantId: adInvoicesTable.restaurantId,
      restaurantName: restaurantsTable.name,
      amount: adInvoicesTable.amount,
      status: adInvoicesTable.status,
      dueDate: adInvoicesTable.dueDate,
      paidAt: adInvoicesTable.paidAt,
      notes: adInvoicesTable.notes,
      createdAt: adInvoicesTable.createdAt,
    })
    .from(adInvoicesTable)
    .leftJoin(restaurantsTable, eq(restaurantsTable.id, adInvoicesTable.restaurantId))
    .orderBy(desc(adInvoicesTable.createdAt))
    .limit(5000),
  ]);

  const rows = [...subRows, ...adRows].sort((a, b) => {
    const aT = a.createdAt instanceof Date ? a.createdAt.getTime() : 0;
    const bT = b.createdAt instanceof Date ? b.createdAt.getTime() : 0;
    return bT - aT;
  });

  const headers = ["type", "id", "restaurantId", "restaurantName", "amount", "status", "dueDate", "paidAt", "notes", "createdAt"];
  const escape = (v: unknown) => {
    const s = v == null ? "" : String(v instanceof Date ? v.toISOString() : v);
    return `"${s.replace(/"/g, '""')}"`;
  };
  const csv = [headers.join(","), ...rows.map((r) => headers.map((h) => escape((r as Record<string, unknown>)[h])).join(","))].join("\n");

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="invoices-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(csv);
});

export default router;
