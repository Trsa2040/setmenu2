import { Router } from "express";
import { and, asc, count, desc, eq, sql } from "drizzle-orm";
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
router.get("/admin/staff", requireAdmin(), async (req, res): Promise<void> => {
  const rawLimit  = Number(req.query.limit  ?? 100);
  const rawOffset = Number(req.query.offset ?? 0);
  const limit  = Number.isFinite(rawLimit)  && rawLimit  > 0 ? Math.min(rawLimit, 500) : 100;
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const escapedSearch = search ? search.replace(/[%_\\]/g, "\\$&") : "";
  const searchCondition = escapedSearch ? sql`(${adminAccountsTable.name} ilike ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${adminAccountsTable.email} ilike ${"%" + escapedSearch + "%"} ESCAPE '\\')` : undefined;
  const [accounts, [{ total }]] = await Promise.all([
    db.select().from(adminAccountsTable).where(searchCondition).orderBy(asc(adminAccountsTable.id)).limit(limit).offset(offset),
    db.select({ total: count() }).from(adminAccountsTable).where(searchCondition),
  ]);
  res.setHeader("X-Total-Count", String(total));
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
  if (trimmedName.length > 100) {
    res.status(400).json({ error: "الاسم لا يتجاوز 100 حرف" }); return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    res.status(400).json({ error: "البريد الإلكتروني غير صالح" }); return;
  }
  if (trimmedEmail.length > 254) {
    res.status(400).json({ error: "البريد الإلكتروني طويل جداً" }); return;
  }

  if (password.length < 8) {
    res.status(400).json({ error: "كلمة المرور يجب أن تكون 8 أحرف على الأقل" });
    return;
  }
  if (password.length > 128) {
    res.status(400).json({ error: "كلمة المرور طويلة جداً" });
    return;
  }
  if (!/[0-9]/.test(password)) {
    res.status(400).json({ error: "كلمة المرور يجب أن تحتوي على رقم واحد على الأقل" });
    return;
  }
  if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/.test(password)) {
    res.status(400).json({ error: "كلمة المرور يجب أن تحتوي على رمز خاص واحد على الأقل (!@#$%...)" });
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

  // Phone validation (optional field)
  const trimmedPhone = phone?.trim().replace(/\s/g, "") ?? "";
  if (trimmedPhone && !/^(05\d{8}|\+9665\d{8})$/.test(trimmedPhone)) {
    res.status(400).json({ error: "رقم الجوال غير صالح. أدخل رقماً سعودياً (05XXXXXXXX أو +9665XXXXXXXX)" }); return;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const [created] = await db
    .insert(adminAccountsTable)
    .values({ name: trimmedName, email: trimmedEmail, phone: trimmedPhone || null, passwordHash, role })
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
    if (trimmedName.length > 100) { res.status(400).json({ error: "الاسم لا يتجاوز 100 حرف" }); return; }
    updates.name = trimmedName;
  }
  if (phone !== undefined) {
    const trimmedPhone = phone?.trim().replace(/\s/g, "") ?? "";
    if (trimmedPhone && !/^(05\d{8}|\+9665\d{8})$/.test(trimmedPhone)) {
      res.status(400).json({ error: "رقم الجوال غير صالح. أدخل رقماً سعودياً (05XXXXXXXX أو +9665XXXXXXXX)" }); return;
    }
    updates.phone = trimmedPhone || null;
  }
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
    if (!/[0-9]/.test(password)) {
      res.status(400).json({ error: "كلمة المرور يجب أن تحتوي على رقم واحد على الأقل" });
      return;
    }
    if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      res.status(400).json({ error: "كلمة المرور يجب أن تحتوي على رمز خاص واحد على الأقل" });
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

  const filterAction     = typeof req.query.action      === "string" && req.query.action.trim()      ? req.query.action.trim()      : null;
  const filterAdminName  = typeof req.query.adminName   === "string" && req.query.adminName.trim()   ? req.query.adminName.trim()   : null;
  const filterTargetName = typeof req.query.targetName  === "string" && req.query.targetName.trim()  ? req.query.targetName.trim()  : null;
  const isValidDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
  const rawDateFrom = typeof req.query.dateFrom === "string" ? req.query.dateFrom.trim() : "";
  const rawDateTo   = typeof req.query.dateTo   === "string" ? req.query.dateTo.trim()   : "";
  if (rawDateFrom && !isValidDate(rawDateFrom)) { res.status(400).json({ error: "dateFrom يجب أن يكون بصيغة YYYY-MM-DD" }); return; }
  if (rawDateTo   && !isValidDate(rawDateTo))   { res.status(400).json({ error: "dateTo يجب أن يكون بصيغة YYYY-MM-DD" });   return; }
  const filterDateFrom = rawDateFrom || null;
  const filterDateTo   = rawDateTo   || null;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const conditions: any[] = [];
  if (filterAction)     conditions.push(eq(adminAuditLogTable.actionType, filterAction));
  const escapedAdmin  = filterAdminName  ? filterAdminName.replace(/[%_\\]/g, "\\$&")  : null;
  const escapedTarget = filterTargetName ? filterTargetName.replace(/[%_\\]/g, "\\$&") : null;
  if (escapedAdmin)  conditions.push(sql`${adminAuditLogTable.adminName} ILIKE ${"%" + escapedAdmin + "%"} ESCAPE '\\'`);
  if (escapedTarget) conditions.push(sql`${adminAuditLogTable.targetName} ILIKE ${"%" + escapedTarget + "%"} ESCAPE '\\'`);
  if (filterDateFrom)   conditions.push(sql`${adminAuditLogTable.createdAt} >= ${filterDateFrom}::timestamptz`);
  if (filterDateTo)     conditions.push(sql`${adminAuditLogTable.createdAt} < (${filterDateTo}::date + interval '1 day')`);

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [entries, [{ total }]] = await Promise.all([
    db
      .select()
      .from(adminAuditLogTable)
      .where(whereClause)
      .orderBy(desc(adminAuditLogTable.createdAt))
      .limit(limit)
      .offset(offset),
    db
      .select({ total: count() })
      .from(adminAuditLogTable)
      .where(whereClause),
  ]);

  res.setHeader("X-Total-Count", total);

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
