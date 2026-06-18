import { Router } from "express";
import { eq } from "drizzle-orm";
import { db, restaurantsTable } from "@workspace/db";

const router = Router();

router.post("/auth/login", async (req, res): Promise<void> => {
  const { email, password } = req.body as { email?: string; password?: string };
  if (!email || !password) {
    res.status(400).json({ error: "البريد الإلكتروني وكلمة المرور مطلوبان" });
    return;
  }

  const [restaurant] = await db
    .select()
    .from(restaurantsTable)
    .where(eq(restaurantsTable.email, email))
    .limit(1);

  if (!restaurant || restaurant.passwordHash !== password) {
    res.status(401).json({ error: "البريد الإلكتروني أو كلمة المرور غير صحيحة" });
    return;
  }

  if (restaurant.approvalStatus === "pending") {
    res.status(403).json({ error: "عذراً، حسابك لا يزال قيد المراجعة من قِبل الإدارة" });
    return;
  }

  if (restaurant.approvalStatus === "rejected") {
    res.status(403).json({ error: "عذراً، تم رفض طلبك. يرجى التواصل مع فريق الدعم" });
    return;
  }

  req.session.restaurantId = restaurant.id;
  req.session.restaurantKind = restaurant.kind;
  req.session.restaurantName = restaurant.name;

  res.json({
    id: restaurant.id,
    name: restaurant.name,
    kind: restaurant.kind,
    approvalStatus: restaurant.approvalStatus,
  });
});

router.post("/auth/logout", (req, res): void => {
  req.session.destroy(() => {
    res.json({ ok: true });
  });
});

router.get("/auth/me", async (req, res): Promise<void> => {
  if (!req.session.restaurantId) {
    res.status(401).json({ error: "غير مسجل الدخول" });
    return;
  }

  const [restaurant] = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name, kind: restaurantsTable.kind, approvalStatus: restaurantsTable.approvalStatus })
    .from(restaurantsTable)
    .where(eq(restaurantsTable.id, req.session.restaurantId))
    .limit(1);

  if (!restaurant) {
    req.session.destroy(() => {});
    res.status(401).json({ error: "غير مسجل الدخول" });
    return;
  }

  res.json(restaurant);
});

export default router;
