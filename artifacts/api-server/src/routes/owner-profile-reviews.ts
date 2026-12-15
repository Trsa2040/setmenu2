import { Router } from "express";
import { db, ownerAccountsTable, ownerProfileReviewsTable, pool } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { ReviewOwnerProfileRequestBody, ListOwnerProfileRequestsResponse, ReviewOwnerProfileRequestResponse } from "@workspace/api-zod";
import { requireAdmin } from "../middlewares/requireAdmin";
import { formatProfileReview, type ProfileReviewRow } from "../lib/ownerProfileReviews";
import { logAudit } from "../lib/adminAuditLog";
import { allowRequest, ipKey } from "../lib/ipRateLimiter";

const router = Router();
router.use("/admin/owner-profile-requests", requireAdmin(["super_admin"]));

router.get("/admin/owner-profile-requests", async (_req, res): Promise<void> => {
  const { rows } = await pool.query<ProfileReviewRow & { owner_name: string }>(`
    SELECT r.id,r.owner_id,r.status,r.changes,r.previous,
      r.accepted_terms_version,r.accepted_terms_text,r.accepted_at,r.created_at,o.name AS owner_name
    FROM set_menu_owner_profile_reviews r JOIN set_menu_owner_accounts o ON o.id=r.owner_id
    WHERE r.status='pending' ORDER BY r.created_at DESC
  `);
  res.json(ListOwnerProfileRequestsResponse.parse(rows.map((r) => formatProfileReview(r, r.owner_name))));
});

router.patch("/admin/owner-profile-requests/:requestId", async (req, res): Promise<void> => {
  if (!allowRequest(ipKey("owner_profile_review", req.ip ?? "unknown"), 30, 60_000)) {
    res.status(429).json({ error: "طلبات كثيرة جداً" }); return;
  }
  const id = Number(req.params.requestId);
  const body = ReviewOwnerProfileRequestBody.safeParse(req.body);
  if (!Number.isSafeInteger(id) || id <= 0 || !body.success) {
    res.status(400).json({ error: "طلب غير صالح" }); return;
  }
  const result = await db.transaction(async (tx) => {
    // Same owner-first lock order as submission prevents deadlocks.
    const [reference] = await tx.select({ ownerId: ownerProfileReviewsTable.ownerId })
      .from(ownerProfileReviewsTable).where(eq(ownerProfileReviewsTable.id, id));
    if (!reference) return { error: 404 };
    const [owner] = await tx.select().from(ownerAccountsTable)
      .where(eq(ownerAccountsTable.id, reference.ownerId)).for("update");
    const [review] = await tx.select().from(ownerProfileReviewsTable)
      .where(eq(ownerProfileReviewsTable.id, id)).for("update");
    if (!owner || !review) return { error: 404 };
    if (review.status !== "pending") return { error: 409 };
    if (body.data.decision === "approved") {
      if (!review.acceptedTermsVersion || !review.acceptedTermsText || !review.acceptedAt) return { error: 409 };
      const changes: Partial<typeof ownerAccountsTable.$inferInsert> = {};
      // Explicit allowlist: never let a stored JSON request change credentials,
      // email verification, activation or ownership.
      for (const key of ["name", "phone", "vatNumber", "commercialRegNumber", "commercialRegFileUrl"] as const) {
        if (!(key in review.changes)) continue;
        if ((owner[key] ?? null) !== (review.previous[key] ?? null)) return { error: 409 };
        const value = review.changes[key];
        if (key === "name") {
          if (!value?.trim() || value.length > 100) return { error: 400 };
          changes.name = value;
        } else changes[key] = value;
      }
      await tx.update(ownerAccountsTable).set(changes).where(eq(ownerAccountsTable.id, owner.id));
    }
    const [updated] = await tx.update(ownerProfileReviewsTable).set({
      status: body.data.decision, reviewedAt: new Date(), reviewedBy: req.session.adminAccountId,
    }).where(and(eq(ownerProfileReviewsTable.id, id), eq(ownerProfileReviewsTable.status, "pending"))).returning();
    return { data: {
      id: updated.id, ownerId: owner.id, ownerName: owner.name, status: body.data.decision,
      changes: updated.changes, previous: updated.previous,
      acceptedTermsVersion: updated.acceptedTermsVersion ?? null,
      acceptedTermsText: updated.acceptedTermsText ?? null,
      acceptedAt: updated.acceptedAt?.toISOString() ?? null,
      createdAt: updated.createdAt.toISOString(),
    } };
  }).catch((err: { code?: string }) => {
    if (err.code === "23505") return { error: 409 };
    throw err;
  });
  if (!("data" in result) || !result.data) {
    res.status(result.error ?? 409).json({ error: "تعذرت المراجعة: تم تغيير البيانات أو سبق معالجة الطلب، أو توجد بيانات مكررة." }); return;
  }
  await logAudit(req, "owner_profile_reviewed", {
    targetType: "owner", targetId: result.data!.ownerId, targetName: result.data!.ownerName,
    details: body.data.decision,
  }).catch((err) => req.log.warn({ err }, "Profile review committed; audit failed"));
  res.json(ReviewOwnerProfileRequestResponse.parse(result.data));
});

export default router;
