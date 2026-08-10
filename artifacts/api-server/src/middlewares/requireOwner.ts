import { Request, Response, NextFunction } from "express";

/**
 * Middleware: requires a valid owner session.
 * If `checkRestaurantOwnership` is true (default), also verifies that the
 * restaurantId in `req.params` belongs to the logged-in owner.
 * Admins bypass the ownership check so they can manage any restaurant.
 */
export function requireOwner({ checkOwnership = true } = {}) {
  return (req: Request, res: Response, next: NextFunction): void => {
    // Admins can always proceed
    if (req.session.adminAccountId) {
      next();
      return;
    }

    if (!req.session.ownerAccountId) {
      res.status(401).json({ error: "يجب تسجيل الدخول كمالك منشأة أولاً" });
      return;
    }

    if (checkOwnership) {
      const routeRestaurantId = Number(req.params.restaurantId);
      if (isNaN(routeRestaurantId) || req.session.restaurantId !== routeRestaurantId) {
        res.status(403).json({ error: "ليس لديك صلاحية لتعديل هذه المنشأة" });
        return;
      }
    }

    next();
  };
}
