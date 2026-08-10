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
  ownerToAdminMessagesTable,
  restaurantAnalyticsTable,
  restaurantImagesTable,
  restaurantsTable,
  subscriptionInvoicesTable,
} from "@workspace/db";
import { firstOfNextMonth } from "../lib/billingCron";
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
    .leftJoin(restaurantAnalyticsTable, eq(restaurantAnalyticsTable.restaurantId, restaurantsTable.id))
    .where(isNull(restaurantsTable.deletedAt))
    .orderBy(asc(restaurantsTable.id))
    .limit(2000);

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
      callClicks: row.callClicks ?? 0,
      locationClicks: row.locationClicks ?? 0,
      shareClicks: row.shareClicks ?? 0,
    },
  }));

  const overview = {
    totalRestaurants: restaurants.length,
    activeSubscriptions: restaurants.filter((item) => item.subscriptionStatus === "active").length,
    pendingApprovals: restaurants.filter((item) => item.approvalStatus === "pending").length,
    pendingSubscriptionRequests: Number(pendingSubRow?.cnt ?? 0),
    totalCallClicks: restaurants.reduce((total, item) => total + item.analytics.callClicks, 0),
    totalLocationClicks: restaurants.reduce((total, item) => total + item.analytics.locationClicks, 0),
    totalActiveAds: activeAdsRow?.cnt ?? 0,
    restaurants,
  };

  res.json(GetAdminOverviewResponse.parse(overview));
});

router.delete("/admin/restaurants/:restaurantId/permanent", async (req, res): Promise<void> => {
  const params = DeleteRestaurantParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }

  const id = params.data.restaurantId;

  const [row] = await db.select({ id: restaurantsTable.id }).from(restaurantsTable)
    .where(eq(restaurantsTable.id, id));

  if (!row) { res.status(404).json({ error: "not found" }); return; }

  // Delete all child rows first (respecting FK order) before removing the restaurant
  await db.delete(adInvoicesTable).where(eq(adInvoicesTable.restaurantId, id));
  await db.delete(adsTable).where(eq(adsTable.restaurantId, id));
  await db.delete(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.restaurantId, id));
  await db.delete(branchMessagesTable).where(eq(branchMessagesTable.restaurantId, id));
  await db.delete(ownerToAdminMessagesTable).where(eq(ownerToAdminMessagesTable.restaurantId, id));
  await db.delete(restaurantAnalyticsTable).where(eq(restaurantAnalyticsTable.restaurantId, id));
  await db.delete(menuItemsTable).where(eq(menuItemsTable.restaurantId, id));
  await db.delete(mealPackagesTable).where(eq(mealPackagesTable.restaurantId, id));
  await db.delete(restaurantImagesTable).where(eq(restaurantImagesTable.restaurantId, id));
  await db.delete(restaurantsTable).where(eq(restaurantsTable.id, id));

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
      subscriptionStatus: restaurantsTable.subscriptionStatus,
      subscriptionEndsAt: restaurantsTable.subscriptionEndsAt,
      commercialRegImageUrl: restaurantsTable.commercialRegImageUrl,
      commercialRegNumber: restaurantsTable.commercialRegNumber,
      commercialRegName: restaurantsTable.commercialRegName,
      shopLicenseImageUrl: restaurantsTable.shopLicenseImageUrl,
      createdAt: restaurantsTable.createdAt,
    })
    .from(restaurantsTable)
    .innerJoin(citiesTable, eq(citiesTable.id, restaurantsTable.cityId))
    .where(and(eq(restaurantsTable.id, params.data.restaurantId), isNull(restaurantsTable.deletedAt)));

  if (!row) { res.status(404).json({ error: "not found" }); return; }

  const [packages, images, analyticsRows, menuItemsRows] = await Promise.all([
    db.select().from(mealPackagesTable).where(eq(mealPackagesTable.restaurantId, row.id)).orderBy(asc(mealPackagesTable.id)),
    db.select().from(restaurantImagesTable).where(eq(restaurantImagesTable.restaurantId, row.id)).orderBy(asc(restaurantImagesTable.sortOrder)),
    db.select().from(restaurantAnalyticsTable).where(eq(restaurantAnalyticsTable.restaurantId, row.id)),
    db.select().from(menuItemsTable).where(eq(menuItemsTable.restaurantId, row.id)).orderBy(asc(menuItemsTable.sortOrder)),
  ]);

  res.json(GetAdminRestaurantFullResponse.parse({
    ...row,
    packages,
    venueGallery: images.filter(i => i.imageType === "venue").map(({ imageType, restaurantId, ...img }) => img),
    menuGallery: images.filter(i => i.imageType === "menu").map(({ imageType, restaurantId, ...img }) => img),
    menuItems: menuItemsRows,
    analytics: analyticsRows[0] ?? { callClicks: 0, locationClicks: 0, shareClicks: 0 },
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

  await db.update(restaurantsTable)
    .set({ deletedAt: new Date() })
    .where(eq(restaurantsTable.id, params.data.restaurantId));

  await logAudit(req, "delete_restaurant", {
    targetType: "restaurant",
    targetId: existing.id,
    targetName: existing.name,
    details: "تم حذف المطعم (حذف ناعم)",
  });

  res.status(204).end();
});

router.patch("/admin/restaurants/:restaurantId/restore", async (req, res): Promise<void> => {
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
    .orderBy(asc(restaurantsTable.deletedAt))
    .limit(500);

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

  const [beforeUpdate] = await db.select({ name: restaurantsTable.name }).from(restaurantsTable).where(eq(restaurantsTable.id, restaurantId)).limit(1);

  await db.update(restaurantsTable).set({
    approvalStatus: body.data.approvalStatus,
    rejectionReason: body.data.approvalStatus === "rejected" ? (body.data.rejectionReason ?? null) : null,
    ...(isApproving
      ? { subscriptionStatus: "active" as const, subscriptionEndsAt: lastOfCurrentMonth() }
      : { subscriptionStatus: "expired" as const }),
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
  await logAudit(req, `approval_${body.data.approvalStatus}`, {
    targetType: "restaurant",
    targetId: restaurantId,
    targetName: beforeUpdate?.name,
    details: [statusLabels[body.data.approvalStatus], details].filter(Boolean).join(" — "),
  });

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
          eq(subscriptionInvoicesTable.status, "pending"),
          eq(subscriptionInvoicesTable.dueDate, dueDate),
        )
      )
      .limit(1);

    if (existing.length === 0) {
      const todayStr = new Date().toISOString().slice(0, 10);
      await db.insert(subscriptionInvoicesTable).values({
        restaurantId,
        amount: 0,
        dueDate,
        status: "pending",
        notes: `فاتورة تلقائية عند الاعتماد | تاريخ الاعتماد: ${todayStr}`,
      });
    }
  }

  const detail = await getRestaurantForAdmin(restaurantId);
  res.json(UpdateRestaurantApprovalResponse.parse(detail));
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

  // When activating, the end date must not be in the past
  if (body.data.subscriptionStatus === "active" && endsAtStr < todayStr) {
    res.status(400).json({ error: "تاريخ انتهاء الاشتراك يجب أن يكون اليوم أو في المستقبل عند التفعيل" });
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
  await logAudit(req, body.data.subscriptionStatus === "active" ? "subscription_activate" : "subscription_deactivate", {
    targetType: "restaurant",
    targetId: params.data.restaurantId,
    targetName: subRestaurant?.name,
    details: `${actionLabel} — ينتهي: ${endsAtStr}`,
  });

  // Record every admin subscription change in the invoice audit trail
  await db.insert(subscriptionInvoicesTable).values({
    restaurantId: params.data.restaurantId,
    amount: 0,
    dueDate: firstOfNextMonth(),
    notes: `${actionLabel} | تاريخ التعديل: ${todayStr} | ينتهي: ${endsAtStr}`,
    status: body.data.subscriptionStatus === "active" ? "paid" : "cancelled",
  });

  const detail = await getRestaurantForAdmin(params.data.restaurantId);
  res.json(UpdateRestaurantSubscriptionResponse.parse(detail));
});

/* ── Messages (owner → admin inbox) ── */

router.get("/admin/messages/inbox", async (_req, res): Promise<void> => {
  const messages = await db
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
    .orderBy(desc(ownerToAdminMessagesTable.createdAt))
    .limit(500);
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

router.get("/admin/messages", async (_req, res): Promise<void> => {
  const messages = await db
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
    .innerJoin(restaurantsTable, eq(restaurantsTable.id, branchMessagesTable.restaurantId))
    .orderBy(desc(branchMessagesTable.createdAt))
    .limit(500);

  res.json(messages);
});

router.post("/admin/messages", async (req, res): Promise<void> => {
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
    .where(eq(restaurantsTable.id, restaurantId))
    .limit(1);

  if (!restaurant) { res.status(404).json({ error: "المنشأة غير موجودة" }); return; }

  const [msg] = await db
    .insert(branchMessagesTable)
    .values({ restaurantId, subject: subject.trim(), body: msgBody.trim() })
    .returning();

  res.status(201).json({ ...msg, restaurantName: restaurant.name });
});

export default router;
