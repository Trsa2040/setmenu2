import { settleSecondary } from "../lib/settle-secondary";
import { Router } from "express";
import { and, asc, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { allowRequest, ipKey } from "../lib/ipRateLimiter";
import bcrypt from "bcrypt";
import { branchMessagesTable, db, pool, ownerAccountsTable, restaurantsTable, subscriptionInvoicesTable } from "@workspace/db";
import { requireAdmin } from "../middlewares/requireAdmin";
import { logAudit } from "../lib/adminAuditLog";
import { isManagedPrivateObjectPath } from "../lib/uploadValidation";
import { latestRegistrationAgreementId, pendingOwnerRegistration } from "../lib/pendingOwnerRegistration";
import { effectiveInvoiceAmount } from "../lib/invoice-discounts";

const router = Router();
const superAdminOnly = requireAdmin(["super_admin"]);

// Keep this as a Drizzle-built fragment so table names remain correct when the
// database schema is namespaced/prefixed.
const paidOwnerRevenue = sql<number>`COALESCE((
  SELECT SUM(${effectiveInvoiceAmount(subscriptionInvoicesTable)})
  FROM ${subscriptionInvoicesTable}
  INNER JOIN ${restaurantsTable}
    ON ${restaurantsTable.id} = ${subscriptionInvoicesTable.restaurantId}
  WHERE ${restaurantsTable.ownerAccountId} = ${ownerAccountsTable.id}
    AND ${subscriptionInvoicesTable.status} = 'paid'
    AND ${subscriptionInvoicesTable.currency} = 'USD'
), 0)`;
const ownerRevenueCurrencies = sql<Array<{currency: string; amount: number}>>`COALESCE((
  SELECT jsonb_agg(t) FROM (
    SELECT ${subscriptionInvoicesTable.currency} AS currency, SUM(${effectiveInvoiceAmount(subscriptionInvoicesTable)}) AS amount
    FROM ${subscriptionInvoicesTable} INNER JOIN ${restaurantsTable} ON ${restaurantsTable.id} = ${subscriptionInvoicesTable.restaurantId}
    WHERE ${restaurantsTable.ownerAccountId} = ${ownerAccountsTable.id} AND ${subscriptionInvoicesTable.status} = 'paid'
    GROUP BY ${subscriptionInvoicesTable.currency}
  ) t
), '[]'::jsonb)`;

// Safe fields — never expose passwordHash
function formatOwner(
  o: typeof ownerAccountsTable.$inferSelect,
  restaurantCount = 0,
  activeSubscriptionCount = 0,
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
    activeSubscriptionCount,
  };
}

/* ── Create owner account manually (super_admin only) ── */
router.post(
  "/admin/owner-accounts",
  superAdminOnly,
  async (req, res): Promise<void> => {
    const ownerPostRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
    if (!allowRequest(ipKey("admin_owner_accounts_post", ownerPostRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
    const { name, email, password, phone, commercialRegNumber, vatNumber } = req.body as {
      name?: string;
      email?: string;
      password?: string;
      phone?: string | null;
      commercialRegNumber?: string | null;
      vatNumber?: string | null;
    };

    const trimmedName = typeof name === "string" ? name.trim() : "";
    if (!trimmedName || trimmedName.length > 100) {
      res.status(400).json({ error: "الاسم مطلوب ولا يتجاوز 100 حرف" }); return;
    }
    const trimmedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    if (!trimmedEmail || !trimmedEmail.includes("@") || trimmedEmail.length > 254) {
      res.status(400).json({ error: "البريد الإلكتروني غير صالح" }); return;
    }
    if (!password || typeof password !== "string" || password.length < 8 || password.length > 128) {
      res.status(400).json({ error: "كلمة المرور يجب أن تكون بين 8 و128 حرفاً" }); return;
    }
    if (!/[0-9]/.test(password)) {
      res.status(400).json({ error: "كلمة المرور يجب أن تحتوي على رقم واحد على الأقل" }); return;
    }
    if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      res.status(400).json({ error: "كلمة المرور يجب أن تحتوي على رمز خاص واحد على الأقل" }); return;
    }

    const trimmedPhone = typeof phone === "string" ? phone.trim() : null;
    const trimmedCR = typeof commercialRegNumber === "string" ? commercialRegNumber.trim() : null;
    if (trimmedCR && !/^\d{10}$/.test(trimmedCR)) {
      res.status(400).json({ error: "رقم السجل التجاري يجب أن يكون 10 أرقام" }); return;
    }
    const trimmedVat = typeof vatNumber === "string" ? vatNumber.trim() : null;
    if (trimmedVat && trimmedVat.length > 15) {
      res.status(400).json({ error: "الرقم الضريبي لا يتجاوز 15 حرفاً" }); return;
    }

    // Check for duplicate email
    const [existing] = await db.select({ id: ownerAccountsTable.id }).from(ownerAccountsTable).where(eq(ownerAccountsTable.email, trimmedEmail)).limit(1);
    if (existing) {
      res.status(409).json({ error: "البريد الإلكتروني مسجّل مسبقاً" }); return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const [created] = await db.insert(ownerAccountsTable).values({
      name: trimmedName,
      email: trimmedEmail,
      passwordHash,
      phone: trimmedPhone || null,
      commercialRegNumber: trimmedCR || null,
      vatNumber: trimmedVat || null,
      isActive: true,
    }).returning();

    await logAudit(req, "create_owner_account", {
      targetType: "owner_account",
      targetId: created.id,
      targetName: created.name,
      details: `إنشاء حساب مالك جديد بالبريد: ${trimmedEmail}`,
    });

    res.status(201).json(formatOwner(created));
  },
);

/* ── List all owner accounts ── */
router.get(
  "/admin/owner-accounts",
  requireAdmin(),
  async (req, res): Promise<void> => {
    const ownerAccRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
    if (!allowRequest(ipKey("admin_owner_accounts_list", ownerAccRlIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const escapedSearch = search ? search.replace(/[%_\\]/g, "\\$&") : "";
    const isActiveParam = req.query.isActive;
    const isActiveFilter = isActiveParam === "true" ? true : isActiveParam === "false" ? false : null;
    const pendingParam = req.query.pendingApproval;
    if (pendingParam !== undefined && pendingParam !== "true" && pendingParam !== "false") {
      res.status(400).json({ error: "pendingApproval غير صالح" }); return;
    }
    const rawLimit  = parseInt(String(req.query.limit  ?? "200"), 10);
    const rawOffset = parseInt(String(req.query.offset ?? "0"),   10);
    const limit  = Number.isFinite(rawLimit)  && rawLimit  > 0 ? Math.min(rawLimit, 1000) : 200;
    const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
    const filterSubStatus = typeof req.query.subscriptionStatus === "string" && req.query.subscriptionStatus.trim() ? req.query.subscriptionStatus.trim() : null;
    const validSubStatuses = ["active", "expired", "inactive"];
    if (filterSubStatus && !validSubStatuses.includes(filterSubStatus)) {
      res.status(400).json({ error: `subscriptionStatus غير صالح. القيم المتاحة: ${validSubStatuses.join(", ")}` }); return;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const conditions: any[] = [];
    if (escapedSearch) conditions.push(sql`(${ownerAccountsTable.name} ilike ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${ownerAccountsTable.email} ilike ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${ownerAccountsTable.phone} ilike ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${ownerAccountsTable.commercialRegNumber} ilike ${"%" + escapedSearch + "%"} ESCAPE '\\')`);
    if (isActiveFilter !== null) conditions.push(eq(ownerAccountsTable.isActive, isActiveFilter));
    if (pendingParam === "true") conditions.push(pendingOwnerRegistration);
    if (pendingParam === "false") conditions.push(sql`NOT (${pendingOwnerRegistration})`);
    // subscriptionStatus: owner must have at least one non-deleted restaurant matching the status
    if (filterSubStatus) {
      conditions.push(sql`EXISTS (SELECT 1 FROM ${restaurantsTable} r WHERE r.owner_account_id = ${ownerAccountsTable.id} AND r.deleted_at IS NULL AND r.subscription_status = ${filterSubStatus})`);
    }
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const validOwnerSortKeys = ["id", "createdAt", "name", "restaurantCount", "totalRevenuePaid"] as const;
    type OwnerSortKey = typeof validOwnerSortKeys[number];
    const rawOwnerSort = typeof req.query.sort === "string" ? req.query.sort.trim() as OwnerSortKey : "id";
    if (rawOwnerSort && !validOwnerSortKeys.includes(rawOwnerSort)) {
      res.status(400).json({ error: `sort غير صالح. القيم المتاحة: ${validOwnerSortKeys.join(", ")}` }); return;
    }
    const ownerOrderByMap: Record<OwnerSortKey, ReturnType<typeof asc | typeof desc>> = {
      id:              asc(ownerAccountsTable.id),
      createdAt:       desc(ownerAccountsTable.createdAt),
      name:            asc(ownerAccountsTable.name),
      restaurantCount: desc(sql`count(${restaurantsTable.id})`),
      totalRevenuePaid: desc(paidOwnerRevenue),
    };
    const ownerOrderBy = ownerOrderByMap[rawOwnerSort] ?? ownerOrderByMap.id;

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
          pendingRegistrationApproval: pendingOwnerRegistration,
          registrationAgreementId: latestRegistrationAgreementId,
          createdAt: ownerAccountsTable.createdAt,
          restaurantCount: count(restaurantsTable.id),
          archivedRestaurantCount: sql<number>`count(case when ${restaurantsTable.deletedAt} IS NOT NULL then 1 end)`,
          pendingRestaurantCount: sql<number>`count(case when ${restaurantsTable.deletedAt} IS NULL and ${restaurantsTable.approvalStatus} = 'pending' then 1 end)`,
          activeSubscriptionCount: sql<number>`count(case when ${restaurantsTable.deletedAt} IS NULL and ${restaurantsTable.subscriptionStatus} = 'active' and ${restaurantsTable.subscriptionEndsAt}::date >= current_date then 1 end)`,
          totalRevenuePaid: paidOwnerRevenue,
          revenueByCurrency: ownerRevenueCurrencies,
        })
        .from(ownerAccountsTable)
        .leftJoin(
          restaurantsTable,
          eq(restaurantsTable.ownerAccountId, ownerAccountsTable.id),
        )
        .where(whereClause)
        .groupBy(ownerAccountsTable.id)
        .orderBy(ownerOrderBy)
        .limit(limit)
        .offset(offset),
      db
        .select({ total: count() })
        .from(ownerAccountsTable)
        .where(whereClause),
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
        pendingRegistrationApproval: r.pendingRegistrationApproval,
        registrationAgreementId: r.registrationAgreementId,
        createdAt: r.createdAt.toISOString(),
        restaurantCount: Number(r.restaurantCount),
        archivedRestaurantCount: Number(r.archivedRestaurantCount ?? 0),
        pendingRestaurantCount: Number(r.pendingRestaurantCount ?? 0),
        activeSubscriptionCount: Number(r.activeSubscriptionCount ?? 0),
        totalRevenuePaid: Number(r.totalRevenuePaid ?? 0),
        revenueByCurrency: r.revenueByCurrency,
      })),
    );
  },
);

/* ── Get one owner + their restaurants ── */
router.get(
  "/admin/owner-accounts/:ownerId",
  requireAdmin(),
  async (req, res): Promise<void> => {
    const ownerOneRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
    if (!allowRequest(ipKey("admin_owner_account_get", ownerOneRlIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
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
        requiresReApproval: restaurantsTable.requiresReApproval,
        deletedAt: restaurantsTable.deletedAt,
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
            amount: effectiveInvoiceAmount(subscriptionInvoicesTable),
            currency: subscriptionInvoicesTable.currency,
            discount: subscriptionInvoicesTable.discount,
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

    const paidRevRows = restaurantIds.length > 0
      ? await db.select({ currency: subscriptionInvoicesTable.currency, total: sql<string>`COALESCE(SUM(${effectiveInvoiceAmount(subscriptionInvoicesTable)}), 0)` })
          .from(subscriptionInvoicesTable)
           .where(and(inArray(subscriptionInvoicesTable.restaurantId, restaurantIds), eq(subscriptionInvoicesTable.status, "paid")))
           .groupBy(subscriptionInvoicesTable.currency)
      : [];

    const activeSubCount = restaurants.filter(r => !r.deletedAt && r.subscriptionStatus === "active" && r.subscriptionEndsAt && String(r.subscriptionEndsAt).slice(0, 10) >= new Date().toISOString().slice(0, 10)).length;
    res.json({
      ...formatOwner(owner, restaurants.length, activeSubCount),
      totalRevenuePaid: Number(paidRevRows.find(row => row.currency === "USD")?.total ?? 0),
      revenueByCurrency: paidRevRows.map(row => ({ currency: row.currency, amount: Number(row.total) })),
      restaurants: restaurants.map((restaurant) => ({
        ...restaurant,
        deletedAt: restaurant.deletedAt?.toISOString() ?? null,
      })),
      invoices: invoices.map((inv) => ({
        ...inv,
        discount: inv.discount ?? undefined,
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
    const ownerPatchRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
    if (!allowRequest(ipKey("admin_owner_accounts_patch", ownerPatchRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
    const ownerId = Number(req.params.ownerId);
    if (isNaN(ownerId)) {
      res.status(400).json({ error: "معرّف غير صالح" });
      return;
    }

    const { name, email, phone, commercialRegNumber, vatNumber, commercialRegFileUrl } = req.body as {
      name?: string;
      email?: string;
      phone?: string | null;
      commercialRegNumber?: string | null;
      vatNumber?: string | null;
      commercialRegFileUrl?: string | null;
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
      if (trimmedPhone && trimmedPhone !== existing.phone) {
        const [phoneConflict] = await db.select({ id: ownerAccountsTable.id }).from(ownerAccountsTable)
          .where(eq(ownerAccountsTable.phone, trimmedPhone)).limit(1);
        if (phoneConflict) { res.status(409).json({ error: "رقم الجوال مستخدم من حساب آخر" }); return; }
      }
      updates.phone = trimmedPhone || null;
    }
    if (commercialRegNumber !== undefined) {
      const trimmedCR = commercialRegNumber?.trim() ?? "";
      if (trimmedCR && !/^\d{10}$/.test(trimmedCR)) {
        res.status(400).json({ error: "رقم السجل التجاري يجب أن يكون 10 أرقام" }); return;
      }
      if (trimmedCR && trimmedCR !== existing.commercialRegNumber) {
        const [crConflict] = await db
          .select({ id: ownerAccountsTable.id })
          .from(ownerAccountsTable)
          .where(eq(ownerAccountsTable.commercialRegNumber, trimmedCR))
          .limit(1);
        if (crConflict) {
          res.status(409).json({ error: "رقم السجل التجاري مستخدم من حساب آخر" }); return;
        }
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
    if (commercialRegFileUrl !== undefined) {
      const trimmedUrl = commercialRegFileUrl?.trim() ?? "";
      if (trimmedUrl && (!isManagedPrivateObjectPath(trimmedUrl) || trimmedUrl.length > 1000)) {
        res.status(400).json({ error: "يجب رفع ملف السجل التجاري عبر المنصة" }); return;
      }
      updates.commercialRegFileUrl = trimmedUrl || null;
    }

    if (Object.keys(updates).length === 0) {
      const [{ activeSubs }] = await db.select({ activeSubs: sql<number>`count(case when ${restaurantsTable.subscriptionStatus} = 'active' and ${restaurantsTable.subscriptionEndsAt}::date >= current_date then 1 end)` }).from(restaurantsTable).where(and(eq(restaurantsTable.ownerAccountId, ownerId), isNull(restaurantsTable.deletedAt)));
      res.json(formatOwner(existing, undefined, Number(activeSubs ?? 0)));
      return;
    }

    const [updated] = await db
      .update(ownerAccountsTable)
      .set(updates)
      .where(eq(ownerAccountsTable.id, ownerId))
      .returning();

    const [{ activeSubs }] = await db.select({ activeSubs: sql<number>`count(case when ${restaurantsTable.subscriptionStatus} = 'active' and ${restaurantsTable.subscriptionEndsAt}::date >= current_date then 1 end)` }).from(restaurantsTable).where(and(eq(restaurantsTable.ownerAccountId, ownerId), isNull(restaurantsTable.deletedAt)));

    await logAudit(req, "update_owner_account", {
      targetType: "owner_account",
      targetId: ownerId,
      targetName: existing.name,
      details: `تم تعديل بيانات الحساب: ${Object.keys(updates).join(", ")}`,
    });

    res.json(formatOwner(updated, undefined, Number(activeSubs ?? 0)));
  },
);

/* ── Toggle suspend/activate (super_admin only) ── */
router.patch(
  "/admin/owner-accounts/:ownerId/toggle-status",
  superAdminOnly,
  async (req, res): Promise<void> => {
    const toggleRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
    if (!allowRequest(ipKey("admin_owner_toggle_status", toggleRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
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

    // When deactivating, destroy all active sessions for this owner so they cannot continue using the app
    if (!newStatus) {
      try {
        await db.execute(sql`DELETE FROM session WHERE sess->>'ownerAccountId' = ${String(ownerId)}`);
      } catch { /* session table may not exist in dev — ignore */ }
    }

    // Notify owner's branches on status change
    const branches = await db
      .select({ id: restaurantsTable.id })
      .from(restaurantsTable)
      .where(and(eq(restaurantsTable.ownerAccountId, ownerId), isNull(restaurantsTable.deletedAt)));

    const notifyTasks: Promise<unknown>[] = [
      logAudit(req, newStatus ? "activate_owner_account" : "suspend_owner_account", {
        targetType: "owner_account",
        targetId: ownerId,
        targetName: existing.name,
        details: newStatus ? "تم تفعيل حساب المالك" : "تم تعليق حساب المالك",
      }),
    ];
    for (const branch of branches) {
      notifyTasks.push(
        db.insert(branchMessagesTable).values({
          restaurantId: branch.id,
          subject: newStatus
            ? "✅ تم تفعيل حسابك | Your account has been activated"
            : "⚠️ تم تعليق حسابك | Your account has been suspended",
          body: newStatus
            ? "مرحباً،\n\nيسعدنا إبلاغك بأن حسابك في منصة سيت منيو قد تم تفعيله مجدداً. يمكنك تسجيل الدخول والاستفادة من جميع خدمات المنصة.\n\nشكراً لثقتك بنا.\n\n---\n\nHello,\n\nWe are pleased to let you know that your Set Menu account has been reactivated. You can sign in and use all platform services.\n\nThank you for trusting us."
            : "مرحباً،\n\nنودّ إبلاغك بأن حسابك في منصة سيت منيو قد تم تعليقه مؤقتاً من قِبَل الإدارة. يرجى التواصل مع الدعم الفني لمزيد من التفاصيل.\n\nشكراً لتفهمك.\n\n---\n\nHello,\n\nYour Set Menu account has been temporarily suspended by administration. Please contact support for more details.\n\nThank you for your understanding.",
          isRead: false,
        }),
      );
    }
    // When deactivating: destroy active sessions and expire all active restaurant subscriptions
    if (!newStatus) {
      await pool.query(
        `DELETE FROM session WHERE sess->>'ownerAccountId' = $1`,
        [String(ownerId)],
      ).catch(() => { /* best-effort */ });

      // Expire subscriptions for all non-deleted restaurants owned by this account
      await db.update(restaurantsTable)
        .set({ subscriptionStatus: "expired" as const })
        .where(and(
          eq(restaurantsTable.ownerAccountId, ownerId),
          isNull(restaurantsTable.deletedAt),
          eq(restaurantsTable.subscriptionStatus, "active"),
        ));
    }

    await settleSecondary(req, notifyTasks);

    const [{ activeSubs: toggleActiveSubs }] = await db.select({ activeSubs: sql<number>`count(case when ${restaurantsTable.subscriptionStatus} = 'active' and ${restaurantsTable.subscriptionEndsAt}::date >= current_date then 1 end)` }).from(restaurantsTable).where(and(eq(restaurantsTable.ownerAccountId, ownerId), isNull(restaurantsTable.deletedAt)));
    res.json(formatOwner(updated, undefined, Number(toggleActiveSubs ?? 0)));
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
    if (!/[0-9]/.test(newPassword)) {
      res.status(400).json({ error: "كلمة المرور يجب أن تحتوي على رقم واحد على الأقل" });
      return;
    }
    if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(newPassword)) {
      res.status(400).json({ error: "كلمة المرور يجب أن تحتوي على رمز خاص واحد على الأقل" });
      return;
    }

    const [existing] = await db
      .select({ id: ownerAccountsTable.id, name: ownerAccountsTable.name, isActive: ownerAccountsTable.isActive })
      .from(ownerAccountsTable)
      .where(eq(ownerAccountsTable.id, ownerId))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: "الحساب غير موجود" });
      return;
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    const [updated] = await db
      .update(ownerAccountsTable)
      .set({ passwordHash })
      .where(eq(ownerAccountsTable.id, ownerId))
      .returning();

    // Invalidate all active sessions for this owner so the reset takes effect immediately
    await pool.query(
      `DELETE FROM session WHERE sess->>'ownerAccountId' = $1`,
      [String(ownerId)],
    ).catch(() => { /* best-effort */ });

    await logAudit(req, "reset_owner_password", {
      targetType: "owner_account",
      targetId: ownerId,
      targetName: existing.name,
      details: "تم إعادة تعيين كلمة مرور صاحب الحساب وإبطال جلساته النشطة",
    });

    // Return the updated owner with activeSubscriptionCount
    const [[{ activeSubs }]] = await Promise.all([
      db.select({ activeSubs: sql<number>`count(case when ${restaurantsTable.subscriptionStatus} = 'active' and ${restaurantsTable.subscriptionEndsAt}::date >= current_date then 1 end)` })
        .from(restaurantsTable)
        .where(and(eq(restaurantsTable.ownerAccountId, ownerId), isNull(restaurantsTable.deletedAt))),
    ]);

    res.json(formatOwner(updated, undefined, Number(activeSubs ?? 0)));
  },
);

/* ── Delete owner account (super_admin only) ── */
router.delete(
  "/admin/owner-accounts/:ownerId",
  superAdminOnly,
  async (req, res): Promise<void> => {
    const ownerDelRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
    if (!allowRequest(ipKey("admin_owner_accounts_delete", ownerDelRlIp), 15, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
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
