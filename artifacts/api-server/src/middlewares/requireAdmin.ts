import { Request, Response, NextFunction } from "express";
import { db, adminAccountsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

/** Middleware: requires a current, active admin account and optionally a current role. */
export function requireAdmin(roles?: string[]) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.session.adminAccountId) {
      res.status(401).json({ error: "غير مسجل الدخول كمدير" });
      return;
    }

    try {
      const cached = res.locals.currentAdmin as
        | { id: number; role: string; name: string; isActive: boolean }
        | undefined;
      const account = cached?.id === req.session.adminAccountId
        ? cached
        : (await db
            .select({
              id: adminAccountsTable.id,
              role: adminAccountsTable.role,
              name: adminAccountsTable.name,
              isActive: adminAccountsTable.isActive,
            })
            .from(adminAccountsTable)
            .where(eq(adminAccountsTable.id, req.session.adminAccountId))
            .limit(1))[0];

      if (!account || !account.isActive) {
        req.session.adminAccountId = undefined;
        req.session.adminRole = undefined;
        req.session.adminName = undefined;
        res.status(401).json({ error: "انتهت صلاحية جلسة المدير أو تم تعطيل الحساب" });
        return;
      }

      res.locals.currentAdmin = account;
      req.session.adminRole = account.role;
      req.session.adminName = account.name;
      if (roles && roles.length > 0 && !roles.includes(account.role)) {
        res.status(403).json({ error: "ليس لديك صلاحية لتنفيذ هذا الإجراء" });
        return;
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}
