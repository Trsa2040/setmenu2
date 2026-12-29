import { Request, Response, NextFunction } from "express";
import { db } from "@workspace/db";
import { adminAccountsTable, restaurantsTable, ownerAccountsTable } from "@workspace/db";
import { eq, and, isNull } from "drizzle-orm";

/**
 * Middleware: requires a valid owner session.
 * If `checkOwnership` is true (default), also verifies via a DB lookup that
 * the restaurantId in `req.params` belongs to the logged-in ownerAccountId.
 * Admins bypass the ownership check according to their role (see adminMayBypass).
 */
/** Mirrors the role limits of the equivalent /admin routes. */
function adminMayBypass(role: string, req: Request): boolean {
  if (req.method === "GET" || req.method === "HEAD" || role === "super_admin") return true;
  return role === "verifier" && req.method !== "DELETE" && !/\/profile\/?$/i.test(req.path);
}

export function requireOwner({ checkOwnership = true } = {}) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    // Only a currently active admin may bypass owner checks.
    if (req.session.adminAccountId) {
      try {
        const [admin] = await db
          .select({ role: adminAccountsTable.role })
          .from(adminAccountsTable)
          .where(and(
            eq(adminAccountsTable.id, req.session.adminAccountId),
            eq(adminAccountsTable.isActive, true),
          ))
          .limit(1);
        if (!admin) {
          req.session.adminAccountId = undefined;
          req.session.adminRole = undefined;
          req.session.adminName = undefined;
        } else if (adminMayBypass(admin.role, req)) {
          next();
          return;
        } else if (!req.session.ownerAccountId) {
          res.status(403).json({ error: "ليس لديك صلاحية لتنفيذ هذا الإجراء" });
          return;
        }
      } catch (err) {
        next(err);
        return;
      }
    }

    if (!req.session.ownerAccountId) {
      res.status(401).json({ error: "يجب تسجيل الدخول كمالك منشأة أولاً" });
      return;
    }

    if (checkOwnership) {
      // Combined query: verify owner isActive AND restaurant ownership in one round-trip
      const routeRestaurantId = Number(req.params.restaurantId);
      if (isNaN(routeRestaurantId)) {
        res.status(400).json({ error: "معرّف المنشأة غير صالح" });
        return;
      }

      try {
        const [row] = await db
          .select({
            restaurantId: restaurantsTable.id,
            isActive: ownerAccountsTable.isActive,
            requiresEmailVerification: ownerAccountsTable.requiresEmailVerification,
            emailVerifiedAt: ownerAccountsTable.emailVerifiedAt,
            approvalStatus: restaurantsTable.approvalStatus,
          })
          .from(restaurantsTable)
          .innerJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
          .where(
            and(
              eq(restaurantsTable.id, routeRestaurantId),
              eq(restaurantsTable.ownerAccountId, req.session.ownerAccountId),
              isNull(restaurantsTable.deletedAt),
            ),
          )
          .limit(1);

        if (!row) {
          res.status(403).json({ error: "ليس لديك صلاحية لتعديل هذه المنشأة" });
          return;
        }
        if (!row.isActive) {
          req.session.destroy(() => {});
          res.status(403).json({ error: "تم تعطيل حسابك. يرجى التواصل مع الإدارة." });
          return;
        }
        if (row.requiresEmailVerification && !row.emailVerifiedAt) {
          req.session.destroy(() => {});
          res.status(403).json({ error: "يجب تأكيد بريدك الإلكتروني قبل استخدام لوحة التحكم." });
          return;
        }
        // Only approved restaurants may update their content (packages, menu, gallery),
        // EXCEPT that draft/rejected branches may still create/update packages and menu
        // so they can prepare content before requesting approval.
        // Rejected/draft branches cannot update gallery images or venue data.
        const isDraftOrRejected = row.approvalStatus === "draft" || row.approvalStatus === "rejected";
        const isPendingOrHidden = row.approvalStatus === "pending" || row.approvalStatus === "hidden";
        const isWriteRequest = req.method !== "GET";
        if (isWriteRequest && isPendingOrHidden) {
          res.status(403).json({ error: "لا يمكن تعديل محتوى المنشأة أثناء مراجعة الطلب" });
          return;
        }
        if (isWriteRequest && isDraftOrRejected) {
          // Draft/rejected branches may modify profile fields (name, phone, location, etc.),
          // packages, menu items, and gallery — all the content needed to complete their application.
          // Only highly privileged admin-facing actions and subscription operations are blocked.
          const blockedForDraftPaths = ["/subscription", "/invoice", "/ads"];
          const isBlockedPath = blockedForDraftPaths.some((p) => req.path.includes(p));
          if (isBlockedPath) {
            res.status(403).json({ error: "لا يمكن تعديل هذه البيانات إلا بعد الاعتماد" });
            return;
          }
        }
      } catch (err) {
        next(err);
        return;
      }
    } else {
      // Session-only path: still must verify isActive
      try {
        const [owner] = await db
          .select({
            isActive: ownerAccountsTable.isActive,
            requiresEmailVerification: ownerAccountsTable.requiresEmailVerification,
            emailVerifiedAt: ownerAccountsTable.emailVerifiedAt,
          })
          .from(ownerAccountsTable)
          .where(eq(ownerAccountsTable.id, req.session.ownerAccountId))
          .limit(1);
        if (!owner || !owner.isActive) {
          req.session.destroy(() => {});
          res.status(403).json({ error: "تم تعطيل حسابك. يرجى التواصل مع الإدارة." });
          return;
        }
        if (owner.requiresEmailVerification && !owner.emailVerifiedAt) {
          req.session.destroy(() => {});
          res.status(403).json({ error: "يجب تأكيد بريدك الإلكتروني قبل استخدام لوحة التحكم." });
          return;
        }
      } catch (err) {
        next(err);
        return;
      }
    }

    next();
  };
}
