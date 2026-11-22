import { db, adminAuditLogTable } from "@workspace/db";
import type { Request } from "express";

export async function logAudit(
  req: Request,
  actionType: string,
  opts: {
    targetType?: string;
    targetId?: number;
    targetName?: string;
    details?: string;
  } = {},
  executor: Pick<typeof db, "insert"> = db,
): Promise<void> {
  await executor.insert(adminAuditLogTable).values({
    adminId: req.session.adminAccountId ?? null,
    adminName: req.session.adminName ?? "النظام",
    adminRole: req.session.adminRole ?? "system",
    actionType,
    targetType: opts.targetType ?? null,
    targetId: opts.targetId ?? null,
    targetName: opts.targetName ?? null,
    details: opts.details ?? null,
  });
}
