import { Router, type IRouter } from "express";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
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
import { requireOwner } from "../middlewares/requireOwner";

const router: IRouter = Router();

/** Session-only auth guard — does NOT check branch ownership (used on non-branch routes). */
const ownerSessionOnly = requireOwner({ checkOwnership: false });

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

  // Password strength: min 8, must contain at least one digit or special char
  if (body.data.password.length < 8) {
    res.status(400).json({ error: "كلمة المرور يجب أن تكون 8 أحرف على الأقل" }); return;
  }
  if (body.data.password.length > 128) {
    res.status(400).json({ error: "كلمة المرور طويلة جداً" }); return;
  }
  if (!/[0-9!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(body.data.password)) {
    res.status(400).json({ error: "كلمة المرور يجب أن تحتوي على رقم أو رمز خاص واحد على الأقل" }); return;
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
router.patch("/owner/auth/password", ownerSessionOnly, async (req, res): Promise<void> => {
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

  if (newPassword === currentPassword) {
    res.status(400).json({ error: "كلمة المرور الجديدة يجب أن تختلف عن الحالية" });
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
    .where(eq(ownerAccountsTable.id, req.session.ownerAccountId!))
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

router.get("/owner/profile", ownerSessionOnly, async (req, res): Promise<void> => {
  const [owner] = await db
    .select()
    .from(ownerAccountsTable)
    .where(eq(ownerAccountsTable.id, req.session.ownerAccountId!))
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

router.patch("/owner/profile", ownerSessionOnly, async (req, res): Promise<void> => {
  const body = UpdateOwnerProfileBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const updates: Record<string, unknown> = {};
  if (body.data.name !== undefined) {
    const trimmedName = body.data.name.trim();
    if (!trimmedName) { res.status(400).json({ error: "اسم الشركة مطلوب" }); return; }
    updates.name = trimmedName;
  }
  if (body.data.phone !== undefined) {
    const trimmedPhone = body.data.phone.trim().replace(/\s/g, "");
    if (trimmedPhone && !/^(\+?966|05)\d{8}$/.test(trimmedPhone)) {
      res.status(400).json({ error: "رقم الجوال غير صالح. أدخل رقماً سعودياً (05xxxxxxxx أو +966xxxxxxxxx)" }); return;
    }
    updates.phone = trimmedPhone || null;
  }
  if (body.data.vatNumber !== undefined) {
    const trimmedVat = body.data.vatNumber.trim();
    if (trimmedVat && trimmedVat.length > 15) {
      res.status(400).json({ error: "رقم ضريبة القيمة المضافة لا يتجاوز 15 حرفاً" }); return;
    }
    updates.vatNumber = trimmedVat || null;
  }
  if (Object.keys(updates).length === 0) {
    res.status(400).json({ error: "لا توجد بيانات للتحديث" });
    return;
  }
  const [updated] = await db
    .update(ownerAccountsTable)
    .set(updates)
    .where(eq(ownerAccountsTable.id, req.session.ownerAccountId!))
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

router.get("/owner/branches", ownerSessionOnly, async (req, res): Promise<void> => {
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
    .where(and(eq(restaurantsTable.ownerAccountId, req.session.ownerAccountId!), isNull(restaurantsTable.deletedAt)))
    .limit(100);

  res.json(ListOwnerBranchesResponse.parse(branches));
});

router.post("/owner/branches", ownerSessionOnly, async (req, res): Promise<void> => {
  const body = CreateOwnerBranchBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  // Enforce non-empty required fields with trim
  const branchName = body.data.name.trim();
  if (!branchName) { res.status(400).json({ error: "اسم الفرع مطلوب" }); return; }
  if (branchName.length > 100) { res.status(400).json({ error: "اسم الفرع لا يتجاوز 100 حرف" }); return; }
  if (!body.data.commercialRegImageUrl?.trim()) {
    res.status(400).json({ error: "صورة السجل التجاري مطلوبة" }); return;
  }
  const branchPhone = body.data.phone?.trim().replace(/\s/g, "") ?? "";
  if (branchPhone && !/^(\+?966|05)\d{8}$/.test(branchPhone)) {
    res.status(400).json({ error: "رقم الجوال غير صالح. أدخل رقماً سعودياً (05xxxxxxxx أو +966xxxxxxxxx)" }); return;
  }
  const branchCR = (body.data.commercialRegNumber ?? "").trim();
  if (branchCR && !/^\d{10}$/.test(branchCR)) {
    res.status(400).json({ error: "رقم السجل التجاري يجب أن يكون 10 أرقام" }); return;
  }

  const kind = body.data.kind ?? "restaurant";
  const endsAt = (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString().slice(0, 10); })();

  // Wrap all inserts in a transaction to prevent partial branch creation
  const created = await db.transaction(async (tx) => {
    const [restaurant] = await tx
      .insert(restaurantsTable)
      .values({
        ownerAccountId: req.session.ownerAccountId!,
        cityId: body.data.cityId,
        kind,
        name: branchName,
        logoUrl: "",
        summary: "",
        phone: branchPhone,
        googleMapsUrl: body.data.googleMapsUrl ?? "",
        venueType: body.data.venueType ?? "standalone",
        commercialRegName: body.data.commercialRegName?.trim() ?? null,
        commercialRegNumber: branchCR || null,
        commercialRegImageUrl: body.data.commercialRegImageUrl ?? null,
        shopLicenseImageUrl: body.data.shopLicenseImageUrl ?? null,
        email: null,
        passwordHash: null,
        approvalStatus: "draft",
        subscriptionStatus: "expired",
        subscriptionEndsAt: endsAt,
      })
      .returning();

    await tx.insert(restaurantAnalyticsTable).values({ restaurantId: restaurant.id });

    const slots = MEAL_TYPES_BY_KIND[kind] ?? MEAL_TYPES_BY_KIND.restaurant;
    await tx.insert(mealPackagesTable).values(
      slots.map((mealType) => ({
        restaurantId: restaurant.id,
        mealType,
        title: MEAL_LABELS[mealType] ?? mealType,
        imageUrl: "",
        price: 0,
        shortDescription: "",
        isActive: false,
      }))
    );

    return restaurant;
  });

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

router.post("/owner/branches/:branchId/request-approval", ownerSessionOnly, async (req, res): Promise<void> => {
  const branchId = parseInt(String(req.params.branchId), 10);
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
  if (branch.approvalStatus !== "draft" && branch.approvalStatus !== "rejected") {
    res.status(400).json({ error: "لا يمكن إرسال طلب الاعتماد في الحالة الحالية" });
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

router.patch("/owner/branches/:branchId/subscription", ownerSessionOnly, async (req, res): Promise<void> => {
  const branchId = parseInt(String(req.params.branchId), 10);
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
    // Guard against duplicate pending subscription requests
    const [existingPending] = await db
      .select({ id: subscriptionInvoicesTable.id })
      .from(subscriptionInvoicesTable)
      .where(and(eq(subscriptionInvoicesTable.restaurantId, branchId), eq(subscriptionInvoicesTable.status, "pending")))
      .limit(1);
    if (existingPending) {
      res.status(409).json({ error: "يوجد طلب تجديد اشتراك قيد المراجعة. يرجى انتظار معالجة الطلب الحالي." });
      return;
    }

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

router.post("/owner/branches/:branchId/ads", ownerSessionOnly, async (req, res): Promise<void> => {
  const branchId = parseInt(String(req.params.branchId), 10);
  if (isNaN(branchId)) {
    res.status(400).json({ error: "معرّف الفرع غير صالح" });
    return;
  }
  const body = CreateOwnerAdBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  // Business-rule validation
  const trimTitle = body.data.title.trim();
  const trimDesc  = (body.data.description ?? "").trim();
  if (!trimTitle) {
    res.status(400).json({ error: "عنوان الإعلان مطلوب" }); return;
  }
  if (trimTitle.length > 100) {
    res.status(400).json({ error: "عنوان الإعلان لا يتجاوز 100 حرف" }); return;
  }
  if (trimDesc.length > 300) {
    res.status(400).json({ error: "وصف الإعلان لا يتجاوز 300 حرف" }); return;
  }
  const startMs = body.data.startDate.getTime();
  const endMs   = body.data.endDate.getTime();
  if (isNaN(startMs) || isNaN(endMs)) {
    res.status(400).json({ error: "تواريخ الإعلان غير صالحة" }); return;
  }
  if (endMs < startMs) {
    res.status(400).json({ error: "تاريخ انتهاء الإعلان يجب أن يكون بعد تاريخ البداية" }); return;
  }
  // Start date must not be before today
  const todayMs = new Date().setHours(0, 0, 0, 0);
  if (startMs < todayMs) {
    res.status(400).json({ error: "تاريخ بداية الإعلان لا يمكن أن يكون في الماضي" }); return;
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
      title: trimTitle,
      description: trimDesc,
      startDate: body.data.startDate.toISOString(),
      endDate: body.data.endDate.toISOString(),
      price: 0,
      status: "paused",
    })
    .returning();

  res.status(201).json(UpdateAdResponse.parse(ad));
});

/* ── Messages ── */

router.get("/owner/messages", ownerSessionOnly, async (req, res): Promise<void> => {
  const branches = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.ownerAccountId, req.session.ownerAccountId!), isNull(restaurantsTable.deletedAt)));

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
    .orderBy(desc(branchMessagesTable.createdAt))
    .limit(200);

  res.json(messages);
});

router.patch("/owner/messages/:messageId/read", ownerSessionOnly, async (req, res): Promise<void> => {
  const messageId = parseInt(String(req.params.messageId), 10);
  if (isNaN(messageId)) { res.status(400).json({ error: "معرّف غير صالح" }); return; }

  const branches = await db
    .select({ id: restaurantsTable.id })
    .from(restaurantsTable)
    .where(eq(restaurantsTable.ownerAccountId, req.session.ownerAccountId!));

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

router.get("/owner/invoices", ownerSessionOnly, async (req, res): Promise<void> => {
  const branches = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.ownerAccountId, req.session.ownerAccountId!), isNull(restaurantsTable.deletedAt)));

  if (branches.length === 0) { res.json([]); return; }
  const branchIds = branches.map((b) => b.id);
  const nameMap: Record<number, string> = Object.fromEntries(branches.map((b) => [b.id, b.name]));

  const [subInvoices, adInvs] = await Promise.all([
    db
      .select()
      .from(subscriptionInvoicesTable)
      .where(inArray(subscriptionInvoicesTable.restaurantId, branchIds))
      .orderBy(desc(subscriptionInvoicesTable.createdAt))
      .limit(200),
    db
      .select()
      .from(adInvoicesTable)
      .where(inArray(adInvoicesTable.restaurantId, branchIds))
      .orderBy(desc(adInvoicesTable.createdAt))
      .limit(200),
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

router.post("/owner/messages", ownerSessionOnly, async (req, res): Promise<void> => {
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
  const trimSubject = subject.trim();
  const trimBody    = msgBody.trim();

  const [branch] = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name, ownerId: restaurantsTable.ownerAccountId })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, restaurantId), eq(restaurantsTable.ownerAccountId, req.session.ownerAccountId!)))
    .limit(1);

  if (!branch) { res.status(403).json({ error: "المنشأة غير موجودة أو غير مصرح" }); return; }

  const [msg] = await db
    .insert(ownerToAdminMessagesTable)
    .values({ restaurantId, subject: trimSubject, body: trimBody })
    .returning();

  res.status(201).json({ ...msg, restaurantName: branch.name });
});

export default router;
