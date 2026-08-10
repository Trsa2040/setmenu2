import { Router } from "express";
import { eq } from "drizzle-orm";
import bcrypt from "bcrypt";
import { db, ownerAccountsTable, restaurantsTable } from "@workspace/db";

const router = Router();

/** Returns true when the stored value is a bcrypt hash (starts with $2b$ or $2a$). */
function isBcryptHash(value: string): boolean {
  return /^\$2[ab]\$/.test(value);
}

/**
 * Verify an owner password against a stored value that may be either a bcrypt
 * hash (new-style) or a legacy plaintext value. Transparently migrates
 * plaintext passwords to bcrypt on first successful login.
 */
async function verifyOwnerPassword(
  plaintext: string,
  stored: string,
  ownerAccountId: number,
): Promise<boolean> {
  if (isBcryptHash(stored)) {
    return bcrypt.compare(plaintext, stored);
  }
  // Legacy plaintext — compare directly
  if (plaintext !== stored) return false;
  // Match: migrate to bcrypt
  const newHash = await bcrypt.hash(plaintext, 12);
  db.update(ownerAccountsTable)
    .set({ passwordHash: newHash })
    .where(eq(ownerAccountsTable.id, ownerAccountId))
    .catch(() => { /* best-effort */ });
  return true;
}

async function getBranches(ownerAccountId: number) {
  return db
    .select({
      id: restaurantsTable.id,
      name: restaurantsTable.name,
      kind: restaurantsTable.kind,
      cityId: restaurantsTable.cityId,
      approvalStatus: restaurantsTable.approvalStatus,
      subscriptionStatus: restaurantsTable.subscriptionStatus,
      subscriptionEndsAt: restaurantsTable.subscriptionEndsAt,
    })
    .from(restaurantsTable)
    .where(eq(restaurantsTable.ownerAccountId, ownerAccountId));
}

router.post("/auth/login", async (req, res): Promise<void> => {
  const { email, password } = req.body as { email?: string; password?: string };
  if (!email || !password) {
    res.status(400).json({ error: "البريد الإلكتروني وكلمة المرور مطلوبان" });
    return;
  }

  // Try owner account first
  const [ownerAccount] = await db
    .select()
    .from(ownerAccountsTable)
    .where(eq(ownerAccountsTable.email, email))
    .limit(1);

  if (ownerAccount) {
    const match = await verifyOwnerPassword(password, ownerAccount.passwordHash, ownerAccount.id);
    if (!match) {
      res.status(401).json({ error: "البريد الإلكتروني أو كلمة المرور غير صحيحة" });
      return;
    }
    if (!ownerAccount.isActive) {
      res.status(403).json({ error: "تم تعليق هذا الحساب. يرجى التواصل مع الدعم." });
      return;
    }
    req.session.ownerAccountId = ownerAccount.id;
    const branches = await getBranches(ownerAccount.id);
    res.json({ id: ownerAccount.id, name: ownerAccount.name, branches });
    return;
  }

  // Legacy fallback: login by restaurant email, auto-migrate to owner account
  const [restaurant] = await db
    .select()
    .from(restaurantsTable)
    .where(eq(restaurantsTable.email, email))
    .limit(1);

  // Legacy: restaurant may have plaintext or bcrypt hash
  const restaurantMatch = restaurant && restaurant.passwordHash
    ? await (isBcryptHash(restaurant.passwordHash)
        ? bcrypt.compare(password, restaurant.passwordHash)
        : Promise.resolve(restaurant.passwordHash === password))
    : Promise.resolve(false);

  if (!restaurant || !restaurantMatch) {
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

  // Auto-migrate: create or find owner account
  let ownerId: number;
  if (restaurant.ownerAccountId) {
    ownerId = restaurant.ownerAccountId;
  } else {
    // Hash the password when creating the owner account
    const hashedPw = restaurant.passwordHash && isBcryptHash(restaurant.passwordHash)
      ? restaurant.passwordHash
      : await bcrypt.hash(password, 12);
    const [created] = await db
      .insert(ownerAccountsTable)
      .values({ name: restaurant.name ?? email, email: email, passwordHash: hashedPw })
      .returning();
    ownerId = created.id;
    await db.update(restaurantsTable).set({ ownerAccountId: ownerId }).where(eq(restaurantsTable.id, restaurant.id));
  }

  req.session.ownerAccountId = ownerId;
  req.session.restaurantId = restaurant.id;
  req.session.restaurantKind = restaurant.kind;
  req.session.restaurantName = restaurant.name;

  const branches = await getBranches(ownerId);
  res.json({ id: ownerId, name: restaurant.name, branches });
});

router.post("/auth/logout", (req, res): void => {
  req.session.destroy(() => {
    res.json({ ok: true });
  });
});

router.get("/auth/me", async (req, res): Promise<void> => {
  if (!req.session.ownerAccountId) {
    res.status(401).json({ error: "غير مسجل الدخول" });
    return;
  }

  const [owner] = await db
    .select()
    .from(ownerAccountsTable)
    .where(eq(ownerAccountsTable.id, req.session.ownerAccountId))
    .limit(1);

  if (!owner) {
    req.session.destroy(() => {});
    res.status(401).json({ error: "غير مسجل الدخول" });
    return;
  }

  const branches = await getBranches(owner.id);
  res.json({ id: owner.id, name: owner.name, branches });
});

export default router;
