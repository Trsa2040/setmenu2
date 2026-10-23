import { Router, type IRouter } from "express";
import { and, eq, isNull } from "drizzle-orm";
import { branchBillingPreferencesTable, db, restaurantsTable } from "@workspace/db";
import { UpdateOwnerBranchBillingBody } from "@workspace/api-zod";
import { requireOwner } from "../middlewares/requireOwner";
import { branchBilling } from "../lib/usage-billing";
import { allowRequest, ipKey } from "../lib/ipRateLimiter";
import { logAudit } from "../lib/adminAuditLog";

const router: IRouter = Router();
router.use("/owner/branches/:branchId/billing", requireOwner({ checkOwnership: false }));
router.route("/owner/branches/:branchId/billing")
  .all(async (req, res, next) => {
    const branchId = Number(req.params.branchId);
    if (!Number.isSafeInteger(branchId) || branchId < 1) { res.status(400).json({ error: "معرّف الفرع غير صحيح" }); return; }
    const [branch] = await db.select({ id: restaurantsTable.id }).from(restaurantsTable)
      .where(and(eq(restaurantsTable.id, branchId), eq(restaurantsTable.ownerAccountId, req.session.ownerAccountId ?? 0), isNull(restaurantsTable.deletedAt)));
    if (!branch) { res.status(403).json({ error: "لا تملك صلاحية إدارة هذا الفرع" }); return; }
    res.setHeader("Cache-Control", "private, no-store");
    next();
  })
  .get(async (req, res) => { res.json(await branchBilling(Number(req.params.branchId))); })
  .patch(async (req, res) => {
    if (!allowRequest(ipKey("billing_preferences", req.ip ?? ""), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
    const parsed = UpdateOwnerBranchBillingBody.safeParse(req.body);
    if (!parsed.success || (parsed.data.mode === "custom_days" && !parsed.data.customDays)) {
      res.status(400).json({ error: "حدد نمط الفوترة وعدد الأيام الصحيح من 1 إلى 365" }); return;
    }
    const branchId = Number(req.params.branchId);
    const mode = parsed.data.mode;
    const customDays = mode === "custom_days" ? parsed.data.customDays! : null;
    await db.insert(branchBillingPreferencesTable).values({ branchId, mode, customDays })
      .onConflictDoUpdate({ target: branchBillingPreferencesTable.branchId, set: { mode, customDays, updatedAt: new Date() } });
    await logAudit(req, "owner_billing_preferences_update", { targetType: "restaurant", targetId: branchId, details: `mode=${mode}; customDays=${customDays ?? "automatic"}; applies next activation` });
    res.json(await branchBilling(branchId));
  });

export default router;
