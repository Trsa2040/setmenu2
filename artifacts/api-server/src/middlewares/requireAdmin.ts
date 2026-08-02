import { Request, Response, NextFunction } from "express";

/** Middleware: requires valid admin session. Optionally restrict to specific roles. */
export function requireAdmin(roles?: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.session.adminAccountId) {
      res.status(401).json({ error: "غير مسجل الدخول كمدير" });
      return;
    }
    if (roles && roles.length > 0 && !roles.includes(req.session.adminRole ?? "")) {
      res.status(403).json({ error: "ليس لديك صلاحية لتنفيذ هذا الإجراء" });
      return;
    }
    next();
  };
}
