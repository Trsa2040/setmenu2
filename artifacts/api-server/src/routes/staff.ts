import { Router } from "express";
import { asc, desc, eq } from "drizzle-orm";
import bcrypt from "bcrypt";
import { db, adminAccountsTable, adminAuditLogTable } from "@workspace/db";
import { requireAdmin } from "../middlewares/requireAdmin";
import { logAudit } from "../lib/adminAuditLog";

const ROLE_LABELS: Record<string, string> = {
  super_admin: "مدير عام",
  verifier: "مدقق فروع وسجلات",
  finance_manager: "مدير اشتراكات ومالية",
  ads_specialist: "مدير إعلانات",
  support_agent: "دعم فني",
};

const router = Router();

const superAdminOnly = requireAdmin(["super_admin"]);

function formatAccount(a: typeof adminAccountsTable.$inferSelect) {
  return {
    id: a.id,
    name: a.name,
    email: a.email,
    phone: a.phone ?? null,
    role: a.role,
    isActive: a.isActive,
    createdAt: a.createdAt.toISOString(),
  };
}

/* ── List staff ── */
router.get("/admin/staff", requireAdmin(), async (_req, res): Promise<void> => {
  const accounts = await db
    .select()
    .from(adminAccountsTable)
    .orderBy(asc(adminAccountsTable.id))
    .limit(200);
  res.json(accounts.map(formatAccount));
});

/* ── Create staff (super_admin only) ── */
router.post("/admin/staff", superAdminOnly, async (req, res): Promise<void> => {
  const { name, email, phone, password, role } = req.body as {
    name?: string; email?: string; phone?: string; password?: string; role?: string;
  };

  const trimmedName  = name?.trim()  ?? "";
  const trimmedEmail = email?.trim().toLowerCase() ?? "";
  if (!trimmedName || !trimmedEmail || !password || !role) {
    res.status(400).json({ error: "الاسم والبريد والكلمة والدور مطلوبة" });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    res.status(400).json({ error: "البريد الإلكتروني غير صالح" }); return;
  }

  if (password.length < 8) {
    res.status(400).json({ error: "كلمة المرور يجب أن تكون 8 أحرف على الأقل" });
    return;
  }
  if (password.length > 128) {
    res.status(400).json({ error: "كلمة المرور طويلة جداً" });
    return;
  }
  if (!/[0-9!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
    res.status(400).json({ error: "كلمة المرور يجب أن تحتوي على رقم أو رمز خاص واحد على الأقل" });
    return;
  }

  const validRoles = ["super_admin", "verifier", "finance_manager", "ads_specialist", "support_agent"];
  if (!validRoles.includes(role)) {
    res.status(400).json({ error: "دور غير صالح" });
    return;
  }

  const existing = await db.select({ id: adminAccountsTable.id }).from(adminAccountsTable)
    .where(eq(adminAccountsTable.email, trimmedEmail)).limit(1);
  if (existing.length > 0) {
    res.status(409).json({ error: "البريد الإلكتروني مستخدم مسبقاً" });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const [created] = await db
    .insert(adminAccountsTable)
    .values({ name: trimmedName, email: trimmedEmail, phone: phone?.trim() ?? null, passwordHash, role })
    .returning();

  await logAudit(req, "create_staff", {
    targetType: "staff",
    targetId: created.id,
    targetName: created.name,
    details: `تم إنشاء حساب موظف جديد — ${ROLE_LABELS[role] ?? role}`,
  });

  res.status(201).json(formatAccount(created));
});

/* ── Update staff (super_admin only) ── */
router.patch("/admin/staff/:staffId", superAdminOnly, async (req, res): Promise<void> => {
  const staffId = Number(req.params.staffId);
  if (isNaN(staffId)) { res.status(400).json({ error: "معرّف غير صالح" }); return; }

  const { name, phone, role, isActive, password } = req.body as {
    name?: string; phone?: string | null; role?: string; isActive?: boolean; password?: string;
  };

  const [existing] = await db.select().from(adminAccountsTable)
    .where(eq(adminAccountsTable.id, staffId)).limit(1);
  if (!existing) { res.status(404).json({ error: "الموظف غير موجود" }); return; }

  // Prevent deactivating self
  if (isActive === false && staffId === req.session.adminAccountId) {
    res.status(400).json({ error: "لا يمكنك تعطيل حسابك بنفسك" });
    return;
  }

  const updates: Partial<typeof adminAccountsTable.$inferInsert> = {};
  if (name !== undefined) {
    const trimmedName = name.trim();
    if (!trimmedName) { res.status(400).json({ error: "الاسم مطلوب" }); return; }
    updates.name = trimmedName;
  }
  if (phone !== undefined) updates.phone = phone?.trim() || null;
  if (role !== undefined) {
    const validRoles = ["super_admin", "verifier", "support_agent", "ads_specialist", "finance_manager"];
    if (!validRoles.includes(role)) { res.status(400).json({ error: "الدور المحدد غير صالح" }); return; }
    updates.role = role;
  }
  if (isActive !== undefined) updates.isActive = isActive;
  if (password !== undefined && password.trim() !== "") {
    if (password.length < 8) {
      res.status(400).json({ error: "كلمة المرور يجب أن تكون 8 أحرف على الأقل" });
      return;
    }
    if (password.length > 128) {
      res.status(400).json({ error: "كلمة المرور طويلة جداً" });
      return;
    }
    if (!/[0-9!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      res.status(400).json({ error: "كلمة المرور يجب أن تحتوي على رقم أو رمز خاص واحد على الأقل" });
      return;
    }
    updates.passwordHash = await bcrypt.hash(password, 12);
  }

  const [updated] = await db
    .update(adminAccountsTable)
    .set(updates)
    .where(eq(adminAccountsTable.id, staffId))
    .returning();

  const changeParts: string[] = [];
  if (name) changeParts.push(`الاسم: ${name}`);
  if (role) changeParts.push(`الدور: ${ROLE_LABELS[role] ?? role}`);
  if (isActive !== undefined) changeParts.push(isActive ? "تم التفعيل" : "تم التعطيل");
  if (password) changeParts.push("تم تغيير كلمة المرور");

  await logAudit(req, "update_staff", {
    targetType: "staff",
    targetId: staffId,
    targetName: existing.name,
    details: changeParts.join(" | "),
  });

  res.json(formatAccount(updated));
});

/* ── Delete/deactivate staff (super_admin only) ── */
router.delete("/admin/staff/:staffId", superAdminOnly, async (req, res): Promise<void> => {
  const staffId = Number(req.params.staffId);
  if (isNaN(staffId)) { res.status(400).json({ error: "معرّف غير صالح" }); return; }

  if (staffId === req.session.adminAccountId) {
    res.status(400).json({ error: "لا يمكنك تعطيل حسابك بنفسك" });
    return;
  }

  const [updated] = await db
    .update(adminAccountsTable)
    .set({ isActive: false })
    .where(eq(adminAccountsTable.id, staffId))
    .returning();

  if (!updated) { res.status(404).json({ error: "الموظف غير موجود" }); return; }

  await logAudit(req, "deactivate_staff", {
    targetType: "staff",
    targetId: staffId,
    targetName: updated.name,
    details: "تم تعطيل الحساب",
  });

  res.json(formatAccount(updated));
});

/* ── Audit log ── */
router.get("/admin/audit-log", requireAdmin(), async (req, res): Promise<void> => {
  const rawLimit  = Number(req.query.limit ?? 50);
  const rawOffset = Number(req.query.offset ?? 0);
  const limit  = Number.isFinite(rawLimit)  && rawLimit  > 0 ? Math.min(rawLimit, 200)  : 50;
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;

  const entries = await db
    .select()
    .from(adminAuditLogTable)
    .orderBy(desc(adminAuditLogTable.createdAt))
    .limit(limit)
    .offset(offset);

  res.json(entries.map((e) => ({
    id: e.id,
    adminId: e.adminId ?? null,
    adminName: e.adminName,
    adminRole: e.adminRole,
    actionType: e.actionType,
    targetType: e.targetType ?? null,
    targetId: e.targetId ?? null,
    targetName: e.targetName ?? null,
    details: e.details ?? null,
    createdAt: e.createdAt.toISOString(),
  })));
});

export default router;
