import { Router, type IRouter } from "express";
import { and, desc, eq, inArray } from "drizzle-orm";
import bcrypt from "bcrypt";
import { adsTable, adInvoicesTable, branchMessagesTable, db, pool, mealPackagesTable, ownerAccountsTable, ownerToAdminMessagesTable, restaurantAnalyticsTable, restaurantsTable, subscriptionInvoicesTable } from "@workspace/db";
import {
  ChangeOwnerPasswordBody,
  CreateOwnerAdBody,
  CreateOwnerBranchBody,
  ListOwnerBranchesResponse,
  RegisterOwnerAccountBody,
  UpdateAdResponse,
  UpdateOwnBranchSubscriptionBody,
  UpdateOwnerProfileBody,
} from "@workspace/api-zod";
import { firstOfNextMonth } from "../lib/billingCron";

const router: IRouter = Router();

const MEAL_LABELS: Record<string, string> = {
  breakfast: "الفطور",
  lunch: "الغداء",
  dinner: "العشاء",
  evening: "قهوة المساء",
};

const MEAL_TYPES_BY_KIND: Record<string, string[]> = {
  restaurant: ["breakfast", "lunch", "dinner"],
  cafe: ["breakfast", "evening"],
};

router.post("/owner/register", async (req, res): Promise<void> => {
  const body = RegisterOwnerAccountBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  // Check email uniqueness
  const [existing] = await db
    .select({ id: ownerAccountsTable.id })
    .from(ownerAccountsTable)
    .where(eq(ownerAccountsTable.email, body.data.email))
    .limit(1);

  if (existing) {
    res.status(409).json({ error: "البريد الإلكتروني مسجّل مسبقاً" });
    return;
  }

  const hashedPassword = await bcrypt.hash(body.data.password, 12);

  const [owner] = await db
    .insert(ownerAccountsTable)
    .values({
      name: body.data.companyName,
      email: body.data.email,
      passwordHash: hashedPassword,
      phone: body.data.phone,
      commercialRegNumber: body.data.commercialRegNumber,
      vatNumber: body.data.vatNumber ?? null,
      commercialRegFileUrl: body.data.commercialRegFileUrl,
    })
    .returning();

  req.session.ownerAccountId = owner.id;

  res.status(201).json({ id: owner.id, name: owner.name, branches: [] });
});

/* ─────────────────────────────────────────────
   PATCH /owner/auth/password  — change own password
───────────────────────────────────────────── */
router.patch("/owner/auth/password", async (req, res): Promise<void> => {
  if (!req.session.ownerAccountId) {
    res.status(401).json({ error: "غير مسجل الدخول" });
    return;
  }

  const body = ChangeOwnerPasswordBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: "البيانات المدخلة غير صحيحة" });
    return;
  }

  const { currentPassword, newPassword, confirmPassword } = body.data;

  if (newPassword !== confirmPassword) {
    res.status(400).json({ error: "كلمة المرور الجديدة وتأكيدها غير متطابقتين" });
    return;
  }

  if (newPassword.length < 8) {
    res.status(400).json({ error: "كلمة المرور الجديدة يجب أن تكون 8 أحرف على الأقل" });
    return;
  }

  if (!/[0-9!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(newPassword)) {
    res.status(400).json({ error: "كلمة المرور يجب أن تحتوي على رقم أو رمز خاص واحد على الأقل" });
    return;
  }

  const [owner] = await db
    .select()
    .from(ownerAccountsTable)
    .where(eq(ownerAccountsTable.id, req.session.ownerAccountId))
    .limit(1);

  if (!owner) {
    res.status(401).json({ error: "غير مسجل الدخول" });
    return;
  }

  const currentPasswordMatch = await bcrypt.compare(currentPassword, owner.passwordHash);
  if (!currentPasswordMatch) {
    res.status(401).json({ error: "كلمة المرور الحالية غير صحيحة" });
    return;
  }

  const newPasswordHash = await bcrypt.hash(newPassword, 12);
  const currentSessionId = req.sessionID;

  await db
    .update(ownerAccountsTable)
    .set({ passwordHash: newPasswordHash })
    .where(eq(ownerAccountsTable.id, owner.id));

  // Invalidate all OTHER active sessions for this owner account
  await pool.query(
    `DELETE FROM session WHERE sess->>'ownerAccountId' = $1 AND sid != $2`,
    [String(owner.id), currentSessionId],
  ).catch(() => { /* best-effort — current session is unaffected */ });

  res.json({ ok: true });
});

router.get("/owner/profile", async (req, res): Promise<void> => {
  if (!req.session.ownerAccountId) {
    res.status(401).json({ error: "غير مسجل الدخول" });
    return;
  }
  const [owner] = await db
    .select()
    .from(ownerAccountsTable)
    .where(eq(ownerAccountsTable.id, req.session.ownerAccountId))
    .limit(1);
  if (!owner) {
    res.status(401).json({ error: "حساب غير موجود" });
    return;
  }
  res.json({
    id: owner.id,
    name: owner.name,
    email: owner.email,
    phone: owner.phone ?? null,
    commercialRegNumber: owner.commercialRegNumber ?? null,
    vatNumber: owner.vatNumber ?? null,
    commercialRegFileUrl: owner.commercialRegFileUrl ?? null,
    createdAt: owner.createdAt,
  });
});

router.patch("/owner/profile", async (req, res): Promise<void> => {
  if (!req.session.ownerAccountId) {
    res.status(401).json({ error: "غير مسجل الدخول" });
    return;
  }
  const body = UpdateOwnerProfileBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const updates: Record<string, unknown> = {};
  if (body.data.name !== undefined) updates.name = body.data.name;
  if (body.data.phone !== undefined) updates.phone = body.data.phone;
  if (body.data.vatNumber !== undefined) updates.vatNumber = body.data.vatNumber;
  if (Object.keys(updates).length === 0) {
    res.status(400).json({ error: "لا توجد بيانات للتحديث" });
    return;
  }
  const [updated] = await db
    .update(ownerAccountsTable)
    .set(updates)
    .where(eq(ownerAccountsTable.id, req.session.ownerAccountId))
    .returning();
  res.json({
    id: updated.id,
    name: updated.name,
    email: updated.email,
    phone: updated.phone ?? null,
    commercialRegNumber: updated.commercialRegNumber ?? null,
    vatNumber: updated.vatNumber ?? null,
    commercialRegFileUrl: updated.commercialRegFileUrl ?? null,
    createdAt: updated.createdAt,
  });
});

router.get("/owner/branches", async (req, res): Promise<void> => {
  if (!req.session.ownerAccountId) {
    res.status(401).json({ error: "غير مسجل الدخول" });
    return;
  }

  const branches = await db
    .select({
      id: restaurantsTable.id,
      name: restaurantsTable.name,
      kind: restaurantsTable.kind,
      cityId: restaurantsTable.cityId,
      approvalStatus: restaurantsTable.approvalStatus,
      subscriptionStatus: restaurantsTable.subscriptionStatus,
      subscriptionEndsAt: restaurantsTable.subscriptionEndsAt,
    })
    .from(restaurantsTable)
    .where(eq(restaurantsTable.ownerAccountId, req.session.ownerAccountId));

  res.json(ListOwnerBranchesResponse.parse(branches));
});

router.post("/owner/branches", async (req, res): Promise<void> => {
  if (!req.session.ownerAccountId) {
    res.status(401).json({ error: "غير مسجل الدخول" });
    return;
  }

  const body = CreateOwnerBranchBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const [owner] = await db
    .select()
    .from(ownerAccountsTable)
    .where(eq(ownerAccountsTable.id, req.session.ownerAccountId))
    .limit(1);

  if (!owner) {
    res.status(401).json({ error: "حساب المالك غير موجود" });
    return;
  }

  const kind = body.data.kind ?? "restaurant";

  const [created] = await db
    .insert(restaurantsTable)
    .values({
      ownerAccountId: req.session.ownerAccountId,
      cityId: body.data.cityId,
      kind,
      name: body.data.name,
      logoUrl: "",
      summary: "",
      phone: body.data.phone ?? "",
      googleMapsUrl: body.data.googleMapsUrl ?? "",
      venueType: body.data.venueType ?? "standalone",
      commercialRegName: body.data.commercialRegName ?? null,
      commercialRegNumber: body.data.commercialRegNumber ?? null,
      commercialRegImageUrl: body.data.commercialRegImageUrl ?? null,
      shopLicenseImageUrl: body.data.shopLicenseImageUrl ?? null,
      email: null,
      passwordHash: null,
      approvalStatus: "draft",
      subscriptionStatus: "expired",
      subscriptionEndsAt: (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString().slice(0, 10); })(),
    })
    .returning();

  await db.insert(restaurantAnalyticsTable).values({ restaurantId: created.id });

  const slots = MEAL_TYPES_BY_KIND[kind] ?? MEAL_TYPES_BY_KIND.restaurant;
  await db.insert(mealPackagesTable).values(
    slots.map((mealType) => ({
      restaurantId: created.id,
      mealType,
      title: MEAL_LABELS[mealType] ?? mealType,
      imageUrl: "",
      price: 0,
      shortDescription: "",
      isActive: false,
    }))
  );

  res.status(201).json({
    id: created.id,
    name: created.name,
    kind: created.kind,
    cityId: created.cityId,
    approvalStatus: created.approvalStatus,
    subscriptionStatus: created.subscriptionStatus,
    subscriptionEndsAt: created.subscriptionEndsAt,
  });
});

router.post("/owner/branches/:branchId/request-approval", async (req, res): Promise<void> => {
  if (!req.session.ownerAccountId) {
    res.status(401).json({ error: "غير مسجل الدخول" });
    return;
  }
  const branchId = parseInt(req.params.branchId, 10);
  if (isNaN(branchId)) {
    res.status(400).json({ error: "معرّف الفرع غير صالح" });
    return;
  }
  const [branch] = await db
    .select()
    .from(restaurantsTable)
    .where(eq(restaurantsTable.id, branchId))
    .limit(1);
  if (!branch || branch.ownerAccountId !== req.session.ownerAccountId) {
    res.status(403).json({ error: "لا تملك صلاحية إدارة هذا الفرع" });
    return;
  }
  if (branch.approvalStatus !== "draft") {
    res.status(400).json({ error: "الفرع ليس في حالة مسودة" });
    return;
  }
  const [updated] = await db
    .update(restaurantsTable)
    .set({ approvalStatus: "pending" })
    .where(eq(restaurantsTable.id, branchId))
    .returning();
  res.json({
    id: updated.id,
    name: updated.name,
    kind: updated.kind,
    cityId: updated.cityId,
    approvalStatus: updated.approvalStatus,
    subscriptionStatus: updated.subscriptionStatus,
    subscriptionEndsAt: updated.subscriptionEndsAt,
  });
});

router.patch("/owner/branches/:branchId/subscription", async (req, res): Promise<void> => {
  if (!req.session.ownerAccountId) {
    res.status(401).json({ error: "غير مسجل الدخول" });
    return;
  }
  const branchId = parseInt(req.params.branchId, 10);
  if (isNaN(branchId)) {
    res.status(400).json({ error: "معرّف الفرع غير صالح" });
    return;
  }
  const body = UpdateOwnBranchSubscriptionBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const [branch] = await db
    .select()
    .from(restaurantsTable)
    .where(eq(restaurantsTable.id, branchId))
    .limit(1);
  if (!branch || branch.ownerAccountId !== req.session.ownerAccountId) {
    res.status(403).json({ error: "لا تملك صلاحية إدارة هذا الفرع" });
    return;
  }

  const todayStr = new Date().toISOString().slice(0, 10);

  if (body.data.action === "extend") {
    // Do NOT activate the subscription here — wait for admin approval.
    // Just create a pending invoice so the admin sees the request.
    const days = body.data.days && body.data.days > 0 ? Math.min(body.data.days, 31) : 30;
    const endsPreview = new Date();
    endsPreview.setDate(endsPreview.getDate() + days);
    const endsPreviewStr = endsPreview.toISOString().slice(0, 10);
    await db.insert(subscriptionInvoicesTable).values({
      restaurantId: branchId,
      amount: 0,
      dueDate: firstOfNextMonth(),
      notes: `تفعيل ذاتي — ${days} يوم | يبدأ: ${todayStr} | ينتهي: ${endsPreviewStr}`,
      status: "pending",
    });
  } else if (body.data.action === "stop") {
    // Owner explicitly stops — expire immediately and record it
    await db.update(restaurantsTable)
      .set({ subscriptionStatus: "expired" })
      .where(eq(restaurantsTable.id, branchId));
    await db.insert(subscriptionInvoicesTable).values({
      restaurantId: branchId,
      amount: 0,
      dueDate: firstOfNextMonth(),
      notes: `إيقاف اشتراك بطلب المالك | تاريخ الإيقاف: ${todayStr}`,
      status: "cancelled",
    });
  }

  const [updated] = await db
    .select()
    .from(restaurantsTable)
    .where(eq(restaurantsTable.id, branchId))
    .limit(1);

  res.json({
    id: updated.id,
    name: updated.name,
    kind: updated.kind,
    cityId: updated.cityId,
    approvalStatus: updated.approvalStatus,
    subscriptionStatus: updated.subscriptionStatus,
    subscriptionEndsAt: updated.subscriptionEndsAt,
  });
});

router.post("/owner/branches/:branchId/ads", async (req, res): Promise<void> => {
  if (!req.session.ownerAccountId) {
    res.status(401).json({ error: "غير مسجل الدخول" });
    return;
  }
  const branchId = parseInt(req.params.branchId, 10);
  if (isNaN(branchId)) {
    res.status(400).json({ error: "معرّف الفرع غير صالح" });
    return;
  }
  const body = CreateOwnerAdBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const [branch] = await db
    .select()
    .from(restaurantsTable)
    .where(eq(restaurantsTable.id, branchId))
    .limit(1);
  if (!branch || branch.ownerAccountId !== req.session.ownerAccountId) {
    res.status(403).json({ error: "لا تملك صلاحية إدارة هذا الفرع" });
    return;
  }

  const [ad] = await db
    .insert(adsTable)
    .values({
      restaurantId: branch.id,
      cityId: branch.cityId,
      kind: branch.kind,
      imageUrl: body.data.imageUrl,
      title: body.data.title,
      description: body.data.description ?? "",
      startDate: body.data.startDate.toISOString(),
      endDate: body.data.endDate.toISOString(),
      price: 0,
      status: "paused",
    })
    .returning();

  res.status(201).json(UpdateAdResponse.parse(ad));
});

/* ── Messages ── */

router.get("/owner/messages", async (req, res): Promise<void> => {
  if (!req.session.ownerAccountId) { res.status(401).json({ error: "غير مسجل الدخول" }); return; }

  const branches = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name })
    .from(restaurantsTable)
    .where(eq(restaurantsTable.ownerAccountId, req.session.ownerAccountId));

  if (branches.length === 0) { res.json([]); return; }
  const branchIds = branches.map((b) => b.id);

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
    .where(inArray(branchMessagesTable.restaurantId, branchIds))
    .orderBy(desc(branchMessagesTable.createdAt));

  res.json(messages);
});

router.patch("/owner/messages/:messageId/read", async (req, res): Promise<void> => {
  if (!req.session.ownerAccountId) { res.status(401).json({ error: "غير مسجل الدخول" }); return; }

  const messageId = parseInt(req.params.messageId, 10);
  if (isNaN(messageId)) { res.status(400).json({ error: "معرّف غير صالح" }); return; }

  const branches = await db
    .select({ id: restaurantsTable.id })
    .from(restaurantsTable)
    .where(eq(restaurantsTable.ownerAccountId, req.session.ownerAccountId));

  if (branches.length === 0) { res.status(404).json({ error: "لا يوجد" }); return; }
  const branchIds = branches.map((b) => b.id);

  const [updated] = await db
    .update(branchMessagesTable)
    .set({ isRead: true })
    .where(and(eq(branchMessagesTable.id, messageId), inArray(branchMessagesTable.restaurantId, branchIds)))
    .returning();

  if (!updated) { res.status(404).json({ error: "الرسالة غير موجودة" }); return; }

  const [r] = await db
    .select({ name: restaurantsTable.name })
    .from(restaurantsTable)
    .where(eq(restaurantsTable.id, updated.restaurantId))
    .limit(1);

  res.json({ ...updated, restaurantName: r?.name ?? "" });
});

/* ── Invoices (subscription + ad combined) ── */

router.get("/owner/invoices", async (req, res): Promise<void> => {
  if (!req.session.ownerAccountId) { res.status(401).json({ error: "غير مسجل الدخول" }); return; }

  const branches = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name })
    .from(restaurantsTable)
    .where(eq(restaurantsTable.ownerAccountId, req.session.ownerAccountId));

  if (branches.length === 0) { res.json([]); return; }
  const branchIds = branches.map((b) => b.id);
  const nameMap: Record<number, string> = Object.fromEntries(branches.map((b) => [b.id, b.name]));

  const [subInvoices, adInvs] = await Promise.all([
    db
      .select()
      .from(subscriptionInvoicesTable)
      .where(inArray(subscriptionInvoicesTable.restaurantId, branchIds))
      .orderBy(desc(subscriptionInvoicesTable.createdAt)),
    db
      .select()
      .from(adInvoicesTable)
      .where(inArray(adInvoicesTable.restaurantId, branchIds))
      .orderBy(desc(adInvoicesTable.createdAt)),
  ]);

  const result = [
    ...subInvoices.map((i) => ({
      id: i.id,
      type: "subscription" as const,
      restaurantId: i.restaurantId,
      restaurantName: nameMap[i.restaurantId] ?? "",
      amount: i.amount,
      status: i.status,
      dueDate: i.dueDate,
      paidAt: i.paidAt ?? null,
      notes: i.notes,
      createdAt: i.createdAt,
    })),
    ...adInvs.map((i) => ({
      id: i.id,
      type: "ad" as const,
      restaurantId: i.restaurantId,
      restaurantName: nameMap[i.restaurantId] ?? "",
      amount: i.amount,
      status: i.status,
      dueDate: i.dueDate,
      paidAt: i.paidAt ?? null,
      notes: i.notes,
      createdAt: i.createdAt,
    })),
  ].sort((a, b) => Number(b.createdAt) - Number(a.createdAt));

  res.json(result);
});

/* ── Messages (owner → admin) ── */

router.post("/owner/messages", async (req, res): Promise<void> => {
  const session = req.session as { ownerAccountId?: number };
  if (!session.ownerAccountId) { res.status(401).json({ error: "غير مصرح" }); return; }

  const { restaurantId, subject, body: msgBody } = req.body as { restaurantId?: unknown; subject?: unknown; body?: unknown };
  if (!restaurantId || typeof restaurantId !== "number" || !subject || typeof subject !== "string" || !msgBody || typeof msgBody !== "string") {
    res.status(400).json({ error: "البيانات ناقصة أو غير صالحة" }); return;
  }

  const [branch] = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name, ownerId: restaurantsTable.ownerAccountId })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, restaurantId), eq(restaurantsTable.ownerAccountId, session.ownerAccountId)))
    .limit(1);

  if (!branch) { res.status(403).json({ error: "المنشأة غير موجودة أو غير مصرح" }); return; }

  const [msg] = await db
    .insert(ownerToAdminMessagesTable)
    .values({ restaurantId, subject: subject.trim(), body: msgBody.trim() })
    .returning();

  res.status(201).json({ ...msg, restaurantName: branch.name });
});

export default router;
