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
): Promise<void> {
  await db.insert(adminAuditLogTable).values({
    adminId: req.session.adminAccountId ?? null,
    adminName: (req.session as any).adminName ?? "النظام",
    adminRole: req.session.adminRole ?? "system",
    actionType,
    targetType: opts.targetType ?? null,
    targetId: opts.targetId ?? null,
    targetName: opts.targetName ?? null,
    details: opts.details ?? null,
  });
}
