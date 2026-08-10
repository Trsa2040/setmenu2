import { Router } from "express";
import { asc, count, eq } from "drizzle-orm";
import bcrypt from "bcrypt";
import { db, ownerAccountsTable, restaurantsTable } from "@workspace/db";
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
  async (_req, res): Promise<void> => {
    const rows = await db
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
      })
      .from(ownerAccountsTable)
      .leftJoin(
        restaurantsTable,
        eq(restaurantsTable.ownerAccountId, ownerAccountsTable.id),
      )
      .groupBy(ownerAccountsTable.id)
      .orderBy(asc(ownerAccountsTable.id))
      .limit(1000);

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
        approvalStatus: restaurantsTable.approvalStatus,
        subscriptionStatus: restaurantsTable.subscriptionStatus,
      })
      .from(restaurantsTable)
      .where(eq(restaurantsTable.ownerAccountId, ownerId))
      .orderBy(asc(restaurantsTable.id));

    res.json({ ...formatOwner(owner, restaurants.length), restaurants });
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
      if (trimmedPhone && !/^(\+?966|05)\d{8}$/.test(trimmedPhone)) {
        res.status(400).json({ error: "رقم الجوال غير صالح" }); return;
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

    await logAudit(req, newStatus ? "activate_owner_account" : "suspend_owner_account", {
      targetType: "owner_account",
      targetId: ownerId,
      targetName: existing.name,
      details: newStatus ? "تم تفعيل حساب المالك" : "تم تعليق حساب المالك",
    });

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
