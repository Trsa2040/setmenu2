import { Router, type IRouter } from "express";
import { and, count, desc, eq, gt, inArray, max } from "drizzle-orm";
import { adminAuditLogTable, db } from "@workspace/db";
import { requireAdmin } from "../middlewares/requireAdmin";
import { logAudit } from "../lib/adminAuditLog";

const router: IRouter = Router();
const superAdmin = requireAdmin(["super_admin"]);

/** Removals initiated by owners; central administration is alerted until it acknowledges them. */
const OWNER_ACTIONS = ["owner_delete_branch", "owner_self_delete", "owner_delete_ad"];
const ARCHIVE_ACTIONS = [
  ...OWNER_ACTIONS,
  "delete_restaurant", "restore_restaurant", "permanent_delete_restaurant",
  "archive_ad", "restore_ad", "permanent_delete_ad",
  "archive_ad_invoice", "restore_ad_invoice", "permanent_delete_ad_invoice",
  "archive_subscription_invoice", "restore_subscription_invoice", "permanent_delete_subscription_invoice",
  "delete_owner_account", "admin_delete_package", "delete_message", "delete_city", "delete_country", "agreement_delete",
];
// The acknowledgement is itself an audit entry whose target is the newest operation seen.
const ACKNOWLEDGE_ACTION = "acknowledge_archive_operations";
const LIMIT = 1000;

async function acknowledgedUpTo(): Promise<number> {
  const [row] = await db.select({ id: max(adminAuditLogTable.targetId) }).from(adminAuditLogTable)
    .where(eq(adminAuditLogTable.actionType, ACKNOWLEDGE_ACTION));
  return Number(row?.id ?? 0);
}

router.get("/admin/archive-operations", superAdmin, async (_req, res): Promise<void> => {
  const seen = await acknowledgedUpTo();
  const registered = inArray(adminAuditLogTable.actionType, ARCHIVE_ACTIONS);
  const unseenCondition = and(inArray(adminAuditLogTable.actionType, OWNER_ACTIONS), gt(adminAuditLogTable.id, seen));
  const [rows, [{ total }], [{ unseen }]] = await Promise.all([
    db.select().from(adminAuditLogTable).where(registered).orderBy(desc(adminAuditLogTable.id)).limit(LIMIT),
    db.select({ total: count() }).from(adminAuditLogTable).where(registered),
    db.select({ unseen: count() }).from(adminAuditLogTable).where(unseenCondition),
  ]);
  res.setHeader("Cache-Control", "private, no-store");
  res.json({
    total: Number(total),
    unseenCount: Number(unseen),
    operations: rows.map((row) => ({
      id: row.id,
      actionType: row.actionType,
      actorName: OWNER_ACTIONS.includes(row.actionType) ? "مالك المنشأة" : row.adminName,
      unseen: OWNER_ACTIONS.includes(row.actionType) && row.id > seen,
      targetId: row.targetId,
      targetName: row.targetName,
      details: row.details,
      createdAt: row.createdAt.toISOString(),
    })),
  });
});

router.post("/admin/archive-operations/acknowledge", superAdmin, async (req, res): Promise<void> => {
  const upToId: unknown = req.body?.upToId;
  if (typeof upToId !== "number" || !Number.isSafeInteger(upToId) || upToId < 1) {
    res.status(400).json({ error: "معرّف غير صالح" }); return;
  }
  const [operation] = await db.select({ id: adminAuditLogTable.id }).from(adminAuditLogTable)
    .where(and(eq(adminAuditLogTable.id, upToId), inArray(adminAuditLogTable.actionType, ARCHIVE_ACTIONS)));
  if (!operation) { res.status(404).json({ error: "العملية غير موجودة" }); return; }
  await logAudit(req, ACKNOWLEDGE_ACTION, {
    targetType: "audit", targetId: upToId, details: "اطلاع الإدارة المركزية على عمليات الحذف",
  });
  res.json({ ok: true });
});

export default router;
