import { Router, type IRouter } from "express";
import { and, asc, desc, eq, gte, lte } from "drizzle-orm";
import { adInvoicesTable, adsTable, citiesTable, db, restaurantsTable, subscriptionInvoicesTable } from "@workspace/db";
import { firstOfNextMonth } from "../lib/billingCron";
import { requireAdmin } from "../middlewares/requireAdmin";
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

  const conditions = [eq(adsTable.status, "active"), lte(adsTable.startDate, today()), gte(adsTable.endDate, today())];
  if (query.data.cityId) conditions.push(eq(adsTable.cityId, query.data.cityId));
  if (query.data.kind) conditions.push(eq(adsTable.kind, query.data.kind));

  const ads = await db
    .select()
    .from(adsTable)
    .where(and(...conditions))
    .orderBy(desc(adsTable.createdAt))
    .limit(50);

  res.json(ListAdsResponse.parse(ads));
});

router.get("/admin/ads", requireAdmin(), async (_req, res): Promise<void> => {
  const rows = await db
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
      restaurantName: restaurantsTable.name,
      cityNameAr: citiesTable.nameAr,
    })
    .from(adsTable)
    .innerJoin(restaurantsTable, eq(restaurantsTable.id, adsTable.restaurantId))
    .innerJoin(citiesTable, eq(citiesTable.id, adsTable.cityId))
    .orderBy(desc(adsTable.createdAt))
    .limit(1000);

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
  if (body.data.imageUrl    !== undefined) updates.imageUrl    = body.data.imageUrl;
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
  if (body.data.startDate   !== undefined) updates.startDate   = body.data.startDate.toISOString();
  if (body.data.endDate     !== undefined) updates.endDate     = body.data.endDate.toISOString();
  if (body.data.price       !== undefined) {
    if (!Number.isFinite(body.data.price) || body.data.price < 0) { res.status(400).json({ error: "السعر يجب أن يكون رقماً موجباً أو صفراً" }); return; }
    updates.price = body.data.price;
  }
  if (body.data.status !== undefined) updates.status = body.data.status;

  // Date ordering check when both dates are supplied
  const startMs = body.data.startDate?.getTime();
  const endMs   = body.data.endDate?.getTime();
  if (startMs !== undefined && endMs !== undefined && !isNaN(startMs) && !isNaN(endMs) && endMs < startMs) {
    res.status(400).json({ error: "تاريخ انتهاء الإعلان يجب أن يكون بعد تاريخ البداية" }); return;
  }

  const [ad] = await db.update(adsTable).set(updates).where(eq(adsTable.id, params.data.adId)).returning();
  res.json(UpdateAdResponse.parse(ad));
});

router.delete("/admin/ads/:adId", requireAdmin(["super_admin", "ads_specialist"]), async (req, res): Promise<void> => {
  const params = DeleteAdParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  await db.delete(adsTable).where(eq(adsTable.id, params.data.adId));
  res.json(DeleteAdResponse.parse({ success: true }));
});

router.get("/admin/ad-invoices", requireAdmin(["super_admin", "ads_specialist"]), async (_req, res): Promise<void> => {
  const rows = await db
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
    .orderBy(desc(adInvoicesTable.createdAt))
    .limit(500);

  res.json(ListAdInvoicesResponse.parse(rows.map((r) => ({
    ...r,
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

  res.status(201).json(UpdateAdInvoiceResponse.parse({ ...row, createdAt: row?.createdAt instanceof Date ? row.createdAt.toISOString() : row?.createdAt }));
});

router.patch("/admin/ad-invoices/:invoiceId", requireAdmin(["super_admin", "ads_specialist"]), async (req, res): Promise<void> => {
  const params = UpdateAdInvoiceParams.safeParse(req.params);
  const body = UpdateAdInvoiceBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message : params.error.message });
    return;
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
    })
    .from(adInvoicesTable)
    .innerJoin(restaurantsTable, eq(restaurantsTable.id, adInvoicesTable.restaurantId))
    .innerJoin(adsTable, eq(adsTable.id, adInvoicesTable.adId))
    .where(eq(adInvoicesTable.id, params.data.invoiceId));

  res.json(UpdateAdInvoiceResponse.parse({
    ...row,
    restaurantName: joined?.restaurantName ?? "",
    adTitle: joined?.adTitle ?? "",
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
    paidAt: row.paidAt instanceof Date ? row.paidAt.toISOString() : row.paidAt,
  }));
});

router.get("/admin/subscription-invoices", requireAdmin(["super_admin", "finance_manager"]), async (_req, res): Promise<void> => {
  const rows = await db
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
    })
    .from(subscriptionInvoicesTable)
    .innerJoin(restaurantsTable, eq(restaurantsTable.id, subscriptionInvoicesTable.restaurantId))
    .orderBy(desc(subscriptionInvoicesTable.createdAt))
    .limit(500);

  res.json(ListSubscriptionInvoicesResponse.parse(rows.map((r) => ({
    ...r,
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
    })
    .from(subscriptionInvoicesTable)
    .innerJoin(restaurantsTable, eq(restaurantsTable.id, subscriptionInvoicesTable.restaurantId))
    .where(eq(subscriptionInvoicesTable.id, invoice.id));

  res.status(201).json(UpdateSubscriptionInvoiceResponse.parse({
    ...row,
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

  const updates: Record<string, unknown> = { status: body.data.status };
  if (body.data.notes !== undefined) updates.notes = body.data.notes;
  if (body.data.amount !== undefined) updates.amount = body.data.amount;
  if (body.data.status === "paid") updates.paidAt = new Date();

  await db.update(subscriptionInvoicesTable).set(updates).where(eq(subscriptionInvoicesTable.id, params.data.invoiceId));

  // When marked as paid: activate the restaurant subscription
  if (body.data.status === "paid") {
    // Extract the number of days from notes (e.g. "تفعيل ذاتي — 9 يوم")
    // Always calculate end date from TODAY (the approval date), not the original request date.
    const notesStr = (body.data.notes ?? existing.notes) ?? "";
    const daysMatch = notesStr.match(/(\d+)\s*يوم/);
    const days = daysMatch ? Number(daysMatch[1]) : 30;
    const endsAt = new Date();
    endsAt.setDate(endsAt.getDate() + days);
    await db.update(restaurantsTable)
      .set({ subscriptionStatus: "active", subscriptionEndsAt: endsAt.toISOString().slice(0, 10) })
      .where(eq(restaurantsTable.id, existing.restaurantId));
  }

  // When cancelled: expire the subscription
  if (body.data.status === "cancelled") {
    await db.update(restaurantsTable)
      .set({ subscriptionStatus: "expired" })
      .where(eq(restaurantsTable.id, existing.restaurantId));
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
    })
    .from(subscriptionInvoicesTable)
    .innerJoin(restaurantsTable, eq(restaurantsTable.id, subscriptionInvoicesTable.restaurantId))
    .where(eq(subscriptionInvoicesTable.id, params.data.invoiceId));

  res.json(UpdateSubscriptionInvoiceResponse.parse({
    ...row,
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
  res.json({ ok: true });
});

router.delete("/admin/subscription-invoices/:invoiceId", requireAdmin(["super_admin", "finance_manager"]), async (req, res): Promise<void> => {
  const params = UpdateSubscriptionInvoiceParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }

  const [existing] = await db.select({ id: subscriptionInvoicesTable.id })
    .from(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.id, params.data.invoiceId)).limit(1);
  if (!existing) { res.status(404).json({ error: "الفاتورة غير موجودة" }); return; }

  await db.delete(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.id, params.data.invoiceId));
  res.json({ ok: true });
});

export default router;
