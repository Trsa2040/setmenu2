import { Router } from "express";
import { and, asc, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import bcrypt from "bcrypt";
import { branchMessagesTable, db, ownerAccountsTable, restaurantsTable, subscriptionInvoicesTable } from "@workspace/db";
import { requireAdmin } from "../middlewares/requireAdmin";
import { logAudit } from "../lib/adminAuditLog";

const router = Router();
const superAdminOnly = requireAdmin(["super_admin"]);

// Safe fields — never expose passwordHash
function formatOwner(
  o: typeof ownerAccountsTable.$inferSelect,
  restaurantCount = 0,
) {
  return {
    id: o.id,
    name: o.name,
    email: o.email,
    phone: o.phone ?? null,
    commercialRegNumber: o.commercialRegNumber ?? null,
    vatNumber: o.vatNumber ?? null,
    commercialRegFileUrl: o.commercialRegFileUrl ?? null,
    isActive: o.isActive,
    createdAt: o.createdAt.toISOString(),
    restaurantCount,
  };
}

/* ── List all owner accounts ── */
router.get(
  "/admin/owner-accounts",
  requireAdmin(),
  async (req, res): Promise<void> => {
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const escapedSearch = search ? search.replace(/[%_\\]/g, "\\$&") : "";
    const searchCondition = escapedSearch
      ? sql`(${ownerAccountsTable.name} ilike ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${ownerAccountsTable.email} ilike ${"%" + escapedSearch + "%"} ESCAPE '\\')`
      : undefined;
    const rawLimit  = parseInt(String(req.query.limit  ?? "200"), 10);
    const rawOffset = parseInt(String(req.query.offset ?? "0"),   10);
    const limit  = Number.isFinite(rawLimit)  && rawLimit  > 0 ? Math.min(rawLimit, 1000) : 200;
    const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;

    const [rows, [{ total }]] = await Promise.all([
      db
        .select({
          id: ownerAccountsTable.id,
          name: ownerAccountsTable.name,
          email: ownerAccountsTable.email,
          phone: ownerAccountsTable.phone,
          commercialRegNumber: ownerAccountsTable.commercialRegNumber,
          vatNumber: ownerAccountsTable.vatNumber,
          commercialRegFileUrl: ownerAccountsTable.commercialRegFileUrl,
          isActive: ownerAccountsTable.isActive,
          createdAt: ownerAccountsTable.createdAt,
          restaurantCount: count(restaurantsTable.id),
          activeSubscriptionCount: sql<number>`count(case when ${restaurantsTable.subscriptionStatus} = 'active' and ${restaurantsTable.subscriptionEndsAt}::date >= current_date then 1 end)`,
        })
        .from(ownerAccountsTable)
        .leftJoin(
          restaurantsTable,
          and(eq(restaurantsTable.ownerAccountId, ownerAccountsTable.id), isNull(restaurantsTable.deletedAt)),
        )
        .where(searchCondition)
        .groupBy(ownerAccountsTable.id)
        .orderBy(asc(ownerAccountsTable.id))
        .limit(limit)
        .offset(offset),
      db
        .select({ total: count() })
        .from(ownerAccountsTable)
        .where(searchCondition),
    ]);

    res.setHeader("X-Total-Count", String(total));

    res.json(
      rows.map((r) => ({
        id: r.id,
        name: r.name,
        email: r.email,
        phone: r.phone ?? null,
        commercialRegNumber: r.commercialRegNumber ?? null,
        vatNumber: r.vatNumber ?? null,
        commercialRegFileUrl: r.commercialRegFileUrl ?? null,
        isActive: r.isActive,
        createdAt: r.createdAt.toISOString(),
        restaurantCount: Number(r.restaurantCount),
        activeSubscriptionCount: Number(r.activeSubscriptionCount ?? 0),
      })),
    );
  },
);

/* ── Get one owner + their restaurants ── */
router.get(
  "/admin/owner-accounts/:ownerId",
  requireAdmin(),
  async (req, res): Promise<void> => {
    const ownerId = Number(req.params.ownerId);
    if (isNaN(ownerId)) {
      res.status(400).json({ error: "معرّف غير صالح" });
      return;
    }

    const [owner] = await db
      .select()
      .from(ownerAccountsTable)
      .where(eq(ownerAccountsTable.id, ownerId))
      .limit(1);

    if (!owner) {
      res.status(404).json({ error: "الحساب غير موجود" });
      return;
    }

    const restaurants = await db
      .select({
        id: restaurantsTable.id,
        name: restaurantsTable.name,
        kind: restaurantsTable.kind,
        logoUrl: restaurantsTable.logoUrl,
        approvalStatus: restaurantsTable.approvalStatus,
        subscriptionStatus: restaurantsTable.subscriptionStatus,
        subscriptionEndsAt: restaurantsTable.subscriptionEndsAt,
        rejectionReason: restaurantsTable.rejectionReason,
      })
      .from(restaurantsTable)
      .where(eq(restaurantsTable.ownerAccountId, ownerId))
      .orderBy(asc(restaurantsTable.id));

    const restaurantIds = restaurants.map((r) => r.id);
    const invoices = restaurantIds.length > 0
      ? await db
          .select({
            id: subscriptionInvoicesTable.id,
            restaurantId: subscriptionInvoicesTable.restaurantId,
            amount: subscriptionInvoicesTable.amount,
            status: subscriptionInvoicesTable.status,
            dueDate: subscriptionInvoicesTable.dueDate,
            paidAt: subscriptionInvoicesTable.paidAt,
            createdAt: subscriptionInvoicesTable.createdAt,
          })
          .from(subscriptionInvoicesTable)
          .where(inArray(subscriptionInvoicesTable.restaurantId, restaurantIds))
          .orderBy(desc(subscriptionInvoicesTable.createdAt))
          .limit(100)
      : [];

    res.json({
      ...formatOwner(owner, restaurants.length),
      restaurants,
      invoices: invoices.map((inv) => ({
        ...inv,
        dueDate: (inv.dueDate as unknown) instanceof Date ? (inv.dueDate as unknown as Date).toISOString() : inv.dueDate,
        paidAt: inv.paidAt && (inv.paidAt as unknown) instanceof Date ? (inv.paidAt as unknown as Date).toISOString() : inv.paidAt,
        createdAt: (inv.createdAt as unknown) instanceof Date ? (inv.createdAt as unknown as Date).toISOString() : inv.createdAt,
      })),
    });
  },
);

/* ── Edit owner account details (super_admin only) ── */
router.patch(
  "/admin/owner-accounts/:ownerId",
  superAdminOnly,
  async (req, res): Promise<void> => {
    const ownerId = Number(req.params.ownerId);
    if (isNaN(ownerId)) {
      res.status(400).json({ error: "معرّف غير صالح" });
      return;
    }

    const { name, email, phone, commercialRegNumber, vatNumber } = req.body as {
      name?: string;
      email?: string;
      phone?: string | null;
      commercialRegNumber?: string | null;
      vatNumber?: string | null;
    };

    const [existing] = await db
      .select()
      .from(ownerAccountsTable)
      .where(eq(ownerAccountsTable.id, ownerId))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: "الحساب غير موجود" });
      return;
    }

    const updates: Partial<typeof ownerAccountsTable.$inferInsert> = {};

    if (name !== undefined) {
      const trimmedName = name.trim();
      if (!trimmedName) { res.status(400).json({ error: "الاسم مطلوب" }); return; }
      if (trimmedName.length > 100) { res.status(400).json({ error: "الاسم لا يتجاوز 100 حرف" }); return; }
      updates.name = trimmedName;
    }
    if (email !== undefined) {
      const trimmedEmail = email.trim().toLowerCase();
      if (!trimmedEmail) { res.status(400).json({ error: "البريد الإلكتروني مطلوب" }); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        res.status(400).json({ error: "البريد الإلكتروني غير صالح" }); return;
      }
      if (trimmedEmail.length > 254) {
        res.status(400).json({ error: "البريد الإلكتروني طويل جداً" }); return;
      }
      // Check email uniqueness if changing
      if (trimmedEmail !== existing.email) {
        const [conflict] = await db
          .select({ id: ownerAccountsTable.id })
          .from(ownerAccountsTable)
          .where(eq(ownerAccountsTable.email, trimmedEmail))
          .limit(1);
        if (conflict) {
          res.status(409).json({ error: "البريد الإلكتروني مستخدم من حساب آخر" }); return;
        }
      }
      updates.email = trimmedEmail;
    }
    if (phone !== undefined) {
      const trimmedPhone = phone?.trim().replace(/\s/g, "") ?? "";
      if (trimmedPhone && !/^(05\d{8}|\+9665\d{8})$/.test(trimmedPhone)) {
        res.status(400).json({ error: "رقم الجوال غير صالح. أدخل رقماً سعودياً (05XXXXXXXX أو +9665XXXXXXXX)" }); return;
      }
      updates.phone = trimmedPhone || null;
    }
    if (commercialRegNumber !== undefined) {
      const trimmedCR = commercialRegNumber?.trim() ?? "";
      if (trimmedCR && !/^\d{10}$/.test(trimmedCR)) {
        res.status(400).json({ error: "رقم السجل التجاري يجب أن يكون 10 أرقام" }); return;
      }
      updates.commercialRegNumber = trimmedCR || null;
    }
    if (vatNumber !== undefined) {
      const trimmedVat = vatNumber?.trim() ?? "";
      if (trimmedVat.length > 15) {
        res.status(400).json({ error: "الرقم الضريبي لا يتجاوز 15 حرفاً" }); return;
      }
      updates.vatNumber = trimmedVat || null;
    }

    if (Object.keys(updates).length === 0) {
      res.json(formatOwner(existing));
      return;
    }

    const [updated] = await db
      .update(ownerAccountsTable)
      .set(updates)
      .where(eq(ownerAccountsTable.id, ownerId))
      .returning();

    await logAudit(req, "update_owner_account", {
      targetType: "owner_account",
      targetId: ownerId,
      targetName: existing.name,
      details: `تم تعديل بيانات الحساب: ${Object.keys(updates).join(", ")}`,
    });

    res.json(formatOwner(updated));
  },
);

/* ── Toggle suspend/activate (super_admin only) ── */
router.patch(
  "/admin/owner-accounts/:ownerId/toggle-status",
  superAdminOnly,
  async (req, res): Promise<void> => {
    const ownerId = Number(req.params.ownerId);
    if (isNaN(ownerId)) {
      res.status(400).json({ error: "معرّف غير صالح" });
      return;
    }

    const [existing] = await db
      .select()
      .from(ownerAccountsTable)
      .where(eq(ownerAccountsTable.id, ownerId))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: "الحساب غير موجود" });
      return;
    }

    const newStatus = !existing.isActive;
    const [updated] = await db
      .update(ownerAccountsTable)
      .set({ isActive: newStatus })
      .where(eq(ownerAccountsTable.id, ownerId))
      .returning();

    // Notify owner's branches when account is reactivated
    const notifyTasks: Promise<unknown>[] = [
      logAudit(req, newStatus ? "activate_owner_account" : "suspend_owner_account", {
        targetType: "owner_account",
        targetId: ownerId,
        targetName: existing.name,
        details: newStatus ? "تم تفعيل حساب المالك" : "تم تعليق حساب المالك",
      }),
    ];
    if (newStatus) {
      // Send a notification to all branches of the reactivated owner
      const branches = await db
        .select({ id: restaurantsTable.id })
        .from(restaurantsTable)
        .where(and(eq(restaurantsTable.ownerAccountId, ownerId), isNull(restaurantsTable.deletedAt)));
      for (const branch of branches) {
        notifyTasks.push(
          db.insert(branchMessagesTable).values({
            restaurantId: branch.id,
            subject: "✅ تم تفعيل حسابك",
            body: "مرحباً،\n\nيسعدنا إبلاغك بأن حسابك في منصة سيت منيو قد تم تفعيله مجدداً. يمكنك تسجيل الدخول والاستفادة من جميع خدمات المنصة.\n\nشكراً لثقتك بنا.",
            isRead: false,
          }),
        );
      }
    }
    await Promise.all(notifyTasks);

    res.json(formatOwner(updated));
  },
);

/* ── Reset owner password (super_admin only) ── */
router.patch(
  "/admin/owner-accounts/:ownerId/reset-password",
  superAdminOnly,
  async (req, res): Promise<void> => {
    const ownerId = Number(req.params.ownerId);
    if (isNaN(ownerId)) {
      res.status(400).json({ error: "معرّف غير صالح" });
      return;
    }

    const { newPassword } = req.body as { newPassword?: string };

    if (!newPassword || typeof newPassword !== "string" || newPassword.length < 8) {
      res.status(400).json({ error: "كلمة المرور يجب أن تكون 8 أحرف على الأقل" });
      return;
    }
    if (newPassword.length > 128) {
      res.status(400).json({ error: "كلمة المرور طويلة جداً" });
      return;
    }
    if (
      !/[0-9!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(newPassword)
    ) {
      res.status(400).json({
        error: "كلمة المرور يجب أن تحتوي على رقم أو رمز خاص واحد على الأقل",
      });
      return;
    }

    const [existing] = await db
      .select({ id: ownerAccountsTable.id, name: ownerAccountsTable.name })
      .from(ownerAccountsTable)
      .where(eq(ownerAccountsTable.id, ownerId))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: "الحساب غير موجود" });
      return;
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await db
      .update(ownerAccountsTable)
      .set({ passwordHash })
      .where(eq(ownerAccountsTable.id, ownerId));

    await logAudit(req, "reset_owner_password", {
      targetType: "owner_account",
      targetId: ownerId,
      targetName: existing.name,
      details: "تم إعادة تعيين كلمة مرور صاحب الحساب",
    });

    res.json({ ok: true });
  },
);

/* ── Delete owner account (super_admin only) ── */
router.delete(
  "/admin/owner-accounts/:ownerId",
  superAdminOnly,
  async (req, res): Promise<void> => {
    const ownerId = Number(req.params.ownerId);
    if (isNaN(ownerId)) {
      res.status(400).json({ error: "معرّف غير صالح" });
      return;
    }

    const [existing] = await db
      .select({ id: ownerAccountsTable.id, name: ownerAccountsTable.name })
      .from(ownerAccountsTable)
      .where(eq(ownerAccountsTable.id, ownerId))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: "الحساب غير موجود" });
      return;
    }

    // Block deletion if the owner still has restaurants linked
    const [linked] = await db
      .select({ c: count(restaurantsTable.id) })
      .from(restaurantsTable)
      .where(eq(restaurantsTable.ownerAccountId, ownerId));

    if (Number(linked?.c ?? 0) > 0) {
      res.status(409).json({
        error:
          "لا يمكن حذف الحساب لأنه مرتبط بمنشآت. احذف المنشآت أولاً من صفحة الأرشيف.",
      });
      return;
    }

    await db
      .delete(ownerAccountsTable)
      .where(eq(ownerAccountsTable.id, ownerId));

    await logAudit(req, "delete_owner_account", {
      targetType: "owner_account",
      targetId: ownerId,
      targetName: existing.name,
      details: "تم حذف حساب صاحب المنشأة نهائياً",
    });

    res.json({ ok: true });
  },
);

export default router;
