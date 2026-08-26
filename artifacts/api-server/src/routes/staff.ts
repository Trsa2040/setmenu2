import { Router } from "express";
import { and, asc, count, desc, eq, sql } from "drizzle-orm";
import { allowRequest, ipKey } from "../lib/ipRateLimiter";
import bcrypt from "bcrypt";
import { db, pool, adminAccountsTable, adminAuditLogTable } from "@workspace/db";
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
  const staffRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_staff_list", staffRlIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const rawLimit  = Number(req.query.limit  ?? 100);
  const rawOffset = Number(req.query.offset ?? 0);
  const limit  = Number.isFinite(rawLimit)  && rawLimit  > 0 ? Math.min(rawLimit, 500) : 100;
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const escapedSearch = search ? search.replace(/[%_\\]/g, "\\$&") : "";
  const filterRole = typeof req.query.role === "string" && req.query.role.trim() ? req.query.role.trim() : null;
  const validRoles = ["super_admin", "finance_manager", "verifier", "ads_specialist", "support_agent"];
  if (filterRole && !validRoles.includes(filterRole)) {
    res.status(400).json({ error: `role غير صالح. القيم المتاحة: ${validRoles.join(", ")}` }); return;
  }
  const filterIsActive = req.query.isActive === "true" ? true : req.query.isActive === "false" ? false : null;
  const validStaffSorts: Record<string, ReturnType<typeof asc | typeof desc>> = {
    id:        asc(adminAccountsTable.id),
    createdAt: desc(adminAccountsTable.createdAt),
    name:      asc(adminAccountsTable.name),
  };
  const rawStaffSort = typeof req.query.sort === "string" ? req.query.sort.trim() : "id";
  if (rawStaffSort && !validStaffSorts[rawStaffSort]) {
    res.status(400).json({ error: `sort غير صالح. القيم المتاحة: ${Object.keys(validStaffSorts).join(", ")}` }); return;
  }
  const staffOrderBy = validStaffSorts[rawStaffSort] ?? validStaffSorts.id;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const staffConditions: any[] = [];
  if (escapedSearch) staffConditions.push(sql`(${adminAccountsTable.name} ilike ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${adminAccountsTable.email} ilike ${"%" + escapedSearch + "%"} ESCAPE '\\')`);
  if (filterRole) staffConditions.push(eq(adminAccountsTable.role, filterRole));
  if (filterIsActive !== null) staffConditions.push(eq(adminAccountsTable.isActive, filterIsActive));
  const searchCondition = staffConditions.length > 0 ? and(...staffConditions) : undefined;
  const safeSelect = {
    id: adminAccountsTable.id,
    name: adminAccountsTable.name,
    email: adminAccountsTable.email,
    phone: adminAccountsTable.phone,
    role: adminAccountsTable.role,
    isActive: adminAccountsTable.isActive,
    createdAt: adminAccountsTable.createdAt,
  };
  const [accounts, [{ total }]] = await Promise.all([
    db.select(safeSelect).from(adminAccountsTable).where(searchCondition).orderBy(staffOrderBy).limit(limit).offset(offset),
    db.select({ total: count() }).from(adminAccountsTable).where(searchCondition),
  ]);
  res.setHeader("X-Total-Count", String(total));
  res.json(accounts.map((a) => ({
    id: a.id,
    name: a.name,
    email: a.email,
    phone: a.phone ?? null,
    role: a.role,
    isActive: a.isActive,
    createdAt: a.createdAt instanceof Date ? a.createdAt.toISOString() : a.createdAt,
  })));
});

/* ── Create staff (super_admin only) ── */
router.post("/admin/staff", superAdminOnly, async (req, res): Promise<void> => {
  const staffPostRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_staff_post", staffPostRlIp), 15, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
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

/* ── Single staff detail ── */
router.get("/admin/staff/:staffId", requireAdmin(), async (req, res): Promise<void> => {
  const staffGetRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_staff_get", staffGetRlIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const staffId = Number(req.params.staffId);
  if (isNaN(staffId)) { res.status(400).json({ error: "معرّف غير صالح" }); return; }
  const [account] = await db.select({
    id: adminAccountsTable.id,
    name: adminAccountsTable.name,
    email: adminAccountsTable.email,
    phone: adminAccountsTable.phone,
    role: adminAccountsTable.role,
    isActive: adminAccountsTable.isActive,
    createdAt: adminAccountsTable.createdAt,
  }).from(adminAccountsTable).where(eq(adminAccountsTable.id, staffId)).limit(1);
  if (!account) { res.status(404).json({ error: "الموظف غير موجود" }); return; }
  res.json({
    id: account.id,
    name: account.name,
    email: account.email,
    phone: account.phone ?? null,
    role: account.role,
    isActive: account.isActive,
    createdAt: account.createdAt.toISOString(),
  });
});

/* ── Update staff (super_admin only) ── */
router.patch("/admin/staff/:staffId", superAdminOnly, async (req, res): Promise<void> => {
  const staffPatchRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_staff_patch", staffPatchRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const staffId = Number(req.params.staffId);
  if (isNaN(staffId)) { res.status(400).json({ error: "معرّف غير صالح" }); return; }

  const { name, email, phone, role, isActive, password } = req.body as {
    name?: string; email?: string; phone?: string | null; role?: string; isActive?: boolean; password?: string;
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
  if (email !== undefined) {
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail.includes("@") || trimmedEmail.length > 254) {
      res.status(400).json({ error: "البريد الإلكتروني غير صالح" }); return;
    }
    // Check for duplicate email (excluding self)
    const [dupEmail] = await db.select({ id: adminAccountsTable.id }).from(adminAccountsTable).where(and(eq(adminAccountsTable.email, trimmedEmail), sql`${adminAccountsTable.id} != ${staffId}`)).limit(1);
    if (dupEmail) { res.status(409).json({ error: "البريد الإلكتروني مستخدم من قبل موظف آخر" }); return; }
    updates.email = trimmedEmail;
  }
  if (name !== undefined) {
    const trimmedName = name.trim();
    if (!trimmedName) { res.status(400).json({ error: "الاسم مطلوب" }); return; }
    if (trimmedName.length > 100) { res.status(400).json({ error: "الاسم لا يتجاوز 100 حرف" }); return; }
    updates.name = trimmedName;
  }
  if (phone !== undefined) {
    const trimmedPhone = phone?.trim().replace(/\s/g, "") ?? "";
    if (trimmedPhone && trimmedPhone.length > 20) { res.status(400).json({ error: "رقم الجوال طويل جداً" }); return; }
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

  if (role !== undefined || isActive !== undefined || (password !== undefined && password.trim() !== "")) {
    await pool.query(
      `DELETE FROM session WHERE sess->>'adminAccountId' = $1`,
      [String(staffId)],
    );
  }

  const changeParts: string[] = [];
  if (email !== undefined) changeParts.push(`البريد: ${email}`);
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
  const staffDelRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_staff_delete", staffDelRlIp), 10, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const staffId = Number(req.params.staffId);
  if (isNaN(staffId)) { res.status(400).json({ error: "معرّف غير صالح" }); return; }

  if (staffId === req.session.adminAccountId) {
    res.status(400).json({ error: "لا يمكنك تعطيل حسابك بنفسك" });
    return;
  }

  // Prevent deactivating the last active super_admin
  const [target] = await db.select({ role: adminAccountsTable.role, isActive: adminAccountsTable.isActive }).from(adminAccountsTable).where(eq(adminAccountsTable.id, staffId)).limit(1);
  if (!target) { res.status(404).json({ error: "الموظف غير موجود" }); return; }
  if (target.role === "super_admin" && target.isActive) {
    const [{ superAdminCount }] = await db.select({ superAdminCount: count() }).from(adminAccountsTable)
      .where(and(eq(adminAccountsTable.role, "super_admin"), eq(adminAccountsTable.isActive, true)));
    if (superAdminCount <= 1) {
      res.status(409).json({ error: "لا يمكن تعطيل آخر مدير عام نشط في النظام" }); return;
    }
  }

  const [updated] = await db
    .update(adminAccountsTable)
    .set({ isActive: false })
    .where(eq(adminAccountsTable.id, staffId))
    .returning();

  if (!updated) { res.status(404).json({ error: "الموظف غير موجود" }); return; }

  await pool.query(
    `DELETE FROM session WHERE sess->>'adminAccountId' = $1`,
    [String(staffId)],
  );

  await logAudit(req, "deactivate_staff", {
    targetType: "staff",
    targetId: staffId,
    targetName: updated.name,
    details: "تم تعطيل الحساب",
  });

  res.json(formatAccount(updated));
});

/* ── Audit log ── */
// Soft rate limit: admin auth already restricts access, but cap pagination speed to slow exfiltration
const _auditLogIpTimestamps = new Map<string, number[]>();
router.get("/admin/audit-log", requireAdmin(), async (req, res): Promise<void> => {
  const rlIp = (req.ip ?? "unknown").replace(/^::ffff:/, "");
  const now = Date.now();
  const window = _auditLogIpTimestamps.get(rlIp) ?? [];
  const recent = window.filter((t) => t > now - 60_000); // last 60 seconds
  if (recent.length >= 60) { // max 60 requests/minute per admin IP
    res.status(429).json({ error: "طلبات كثيرة جداً. يرجى الانتظار" }); return;
  }
  recent.push(now);
  _auditLogIpTimestamps.set(rlIp, recent);
  // Prune old entries to avoid unbounded memory growth
  if (_auditLogIpTimestamps.size > 500) {
    const cutoff = now - 120_000;
    for (const [k, ts] of _auditLogIpTimestamps) { if (ts.every((t) => t < cutoff)) _auditLogIpTimestamps.delete(k); }
  }
  const rawLimit  = Number(req.query.limit ?? 50);
  const rawOffset = Number(req.query.offset ?? 0);
  const limit  = Number.isFinite(rawLimit)  && rawLimit  > 0 ? Math.min(rawLimit, 200)  : 50;
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;

  const filterSearch     = typeof req.query.search      === "string" && req.query.search.trim()      ? req.query.search.trim()      : null;
  const filterAction     = typeof req.query.action      === "string" && req.query.action.trim()      ? req.query.action.trim()      : null;
  const filterAdminName  = typeof req.query.adminName   === "string" && req.query.adminName.trim()   ? req.query.adminName.trim()   : null;
  const filterTargetName = typeof req.query.targetName  === "string" && req.query.targetName.trim()  ? req.query.targetName.trim()  : null;
  const filterTargetType = typeof req.query.targetType  === "string" && req.query.targetType.trim()  ? req.query.targetType.trim()  : null;
  const rawTargetId = req.query.targetId ? String(req.query.targetId).trim() : null;
  const filterTargetId   = rawTargetId ? (/^\d+$/.test(rawTargetId) ? parseInt(rawTargetId, 10) : null) : null;
  if (rawTargetId && filterTargetId === null) { res.status(400).json({ error: "targetId يجب أن يكون رقماً صحيحاً موجباً" }); return; }
  const rawAdminId = req.query.adminId ? String(req.query.adminId).trim() : null;
  const filterAdminId = rawAdminId ? (/^\d+$/.test(rawAdminId) ? parseInt(rawAdminId, 10) : null) : null;
  if (rawAdminId && filterAdminId === null) { res.status(400).json({ error: "adminId يجب أن يكون رقماً صحيحاً موجباً" }); return; }
  const isValidDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
  const rawDateFrom = typeof req.query.dateFrom === "string" ? req.query.dateFrom.trim() : "";
  const rawDateTo   = typeof req.query.dateTo   === "string" ? req.query.dateTo.trim()   : "";
  if (rawDateFrom && !isValidDate(rawDateFrom)) { res.status(400).json({ error: "dateFrom يجب أن يكون بصيغة YYYY-MM-DD" }); return; }
  if (rawDateTo   && !isValidDate(rawDateTo))   { res.status(400).json({ error: "dateTo يجب أن يكون بصيغة YYYY-MM-DD" });   return; }
  const filterDateFrom = rawDateFrom || null;
  const filterDateTo   = rawDateTo   || null;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const conditions: any[] = [];
  if (filterAction) {
    // Support wildcard prefix filter: e.g. action=approval_* matches all approval_* actions
    if (filterAction.endsWith("*")) {
      const prefix = filterAction.slice(0, -1).replace(/[%_\\]/g, "\\$&");
      conditions.push(sql`${adminAuditLogTable.actionType} LIKE ${prefix + "%"} ESCAPE '\\'`);
    } else {
      conditions.push(eq(adminAuditLogTable.actionType, filterAction));
    }
  }
  const escapedAdmin  = filterAdminName  ? filterAdminName.replace(/[%_\\]/g, "\\$&")  : null;
  const escapedTarget = filterTargetName ? filterTargetName.replace(/[%_\\]/g, "\\$&") : null;
  if (escapedAdmin)  conditions.push(sql`${adminAuditLogTable.adminName} ILIKE ${"%" + escapedAdmin + "%"} ESCAPE '\\'`);
  if (escapedTarget) conditions.push(sql`${adminAuditLogTable.targetName} ILIKE ${"%" + escapedTarget + "%"} ESCAPE '\\'`);
  if (filterTargetType) conditions.push(eq(adminAuditLogTable.targetType, filterTargetType));
  if (filterTargetId !== null && !isNaN(filterTargetId)) conditions.push(eq(adminAuditLogTable.targetId, filterTargetId));
  if (filterAdminId !== null && !isNaN(filterAdminId)) conditions.push(eq(adminAuditLogTable.adminId, filterAdminId));
  if (filterDateFrom)   conditions.push(sql`${adminAuditLogTable.createdAt} >= ${filterDateFrom}::timestamptz`);
  if (filterDateTo)     conditions.push(sql`${adminAuditLogTable.createdAt} < (${filterDateTo}::date + interval '1 day')`);
  if (filterSearch) {
    const q = "%" + filterSearch.replace(/[%_\\]/g, "\\$&") + "%";
    conditions.push(sql`(${adminAuditLogTable.adminName} ILIKE ${q} ESCAPE '\\' OR ${adminAuditLogTable.targetName} ILIKE ${q} ESCAPE '\\' OR ${adminAuditLogTable.details} ILIKE ${q} ESCAPE '\\' OR ${adminAuditLogTable.actionType} ILIKE ${q} ESCAPE '\\')`);
  }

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

  const formatted = entries.map((e) => ({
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
  }));

  // Support CSV download when Accept: text/csv or format=csv
  const wantCsv = req.query.format === "csv" || req.headers.accept?.includes("text/csv");
  if (wantCsv) {
    const headers = ["id", "adminId", "adminName", "adminRole", "actionType", "targetType", "targetId", "targetName", "details", "createdAt"];
    const escape = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = [headers.join(","), ...formatted.map((r) => headers.map((h) => escape((r as Record<string, unknown>)[h])).join(","))].join("\n");
    const fnParts = ["audit-log", new Date().toISOString().slice(0, 10)];
    if (filterDateFrom) fnParts.push(`from-${filterDateFrom}`);
    if (filterDateTo)   fnParts.push(`to-${filterDateTo}`);
    if (filterAction)   fnParts.push(`action-${filterAction.replace(/[^a-zA-Z0-9_-]/g, "")}`);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${fnParts.join("_")}.csv"`);
    res.send(csv);
    return;
  }

  res.json(formatted);
});

export default router;
