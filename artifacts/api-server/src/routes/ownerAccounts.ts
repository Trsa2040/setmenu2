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
        createdAt: ownerAccountsTable.createdAt,
        restaurantCount: count(restaurantsTable.id),
      })
      .from(ownerAccountsTable)
      .leftJoin(
        restaurantsTable,
        eq(restaurantsTable.ownerAccountId, ownerAccountsTable.id),
      )
      .groupBy(ownerAccountsTable.id)
      .orderBy(asc(ownerAccountsTable.id));

    res.json(
      rows.map((r) => ({
        id: r.id,
        name: r.name,
        email: r.email,
        phone: r.phone ?? null,
        commercialRegNumber: r.commercialRegNumber ?? null,
        vatNumber: r.vatNumber ?? null,
        commercialRegFileUrl: r.commercialRegFileUrl ?? null,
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

    if (!newPassword || newPassword.length < 8) {
      res
        .status(400)
        .json({ error: "كلمة المرور يجب أن تكون 8 أحرف على الأقل" });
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
