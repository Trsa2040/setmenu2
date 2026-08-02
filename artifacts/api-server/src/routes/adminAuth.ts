import { Router } from "express";
import { eq } from "drizzle-orm";
import bcrypt from "bcrypt";
import { db, adminAccountsTable } from "@workspace/db";
import { AdminLoginBody, AdminLoginResponse, GetAdminMeResponse, ChangeAdminPasswordBody } from "@workspace/api-zod";

const router = Router();

/** Returns true when the stored value is a bcrypt hash (starts with $2b$ or $2a$). */
function isBcryptHash(value: string): boolean {
  return /^\$2[ab]\$/.test(value);
}

/**
 * Verify a password against a stored value that may be either a bcrypt hash
 * (new-style) or a legacy plaintext value. If it's plaintext and matches,
 * immediately re-hashes and persists the bcrypt hash so the account is
 * transparently migrated on first login.
 */
async function verifyAndMaybeRehash(
  plaintext: string,
  stored: string,
  accountId: number,
): Promise<boolean> {
  if (isBcryptHash(stored)) {
    return bcrypt.compare(plaintext, stored);
  }
  // Legacy plaintext — compare directly
  if (plaintext !== stored) return false;
  // Match: migrate to bcrypt in the background (don't await to keep login fast)
  const newHash = await bcrypt.hash(plaintext, 12);
  db.update(adminAccountsTable)
    .set({ passwordHash: newHash })
    .where(eq(adminAccountsTable.id, accountId))
    .catch(() => { /* best-effort — next login will retry */ });
  return true;
}

router.post("/admin/auth/login", async (req, res): Promise<void> => {
  const body = AdminLoginBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: "البريد الإلكتروني وكلمة المرور مطلوبان" });
    return;
  }

  const [account] = await db
    .select()
    .from(adminAccountsTable)
    .where(eq(adminAccountsTable.email, body.data.email))
    .limit(1);

  if (!account) {
    res.status(401).json({ error: "البريد الإلكتروني أو كلمة المرور غير صحيحة" });
    return;
  }
  if (!account.isActive) {
    res.status(403).json({ error: "الحساب معطّل، يرجى التواصل مع المدير العام" });
    return;
  }
  const passwordMatch = await verifyAndMaybeRehash(body.data.password, account.passwordHash, account.id);
  if (!passwordMatch) {
    res.status(401).json({ error: "البريد الإلكتروني أو كلمة المرور غير صحيحة" });
    return;
  }

  req.session.adminAccountId = account.id;
  req.session.adminRole = account.role;
  (req.session as any).adminName = account.name;

  res.json(AdminLoginResponse.parse({ id: account.id, name: account.name, email: account.email, role: account.role }));
});

router.post("/admin/auth/logout", (req, res): void => {
  req.session.adminAccountId = undefined as any;
  req.session.adminRole = undefined as any;
  (req.session as any).adminName = undefined;
  req.session.save(() => res.json({ ok: true }));
});

router.get("/admin/auth/me", async (req, res): Promise<void> => {
  if (!req.session.adminAccountId) {
    res.status(401).json({ error: "غير مسجل الدخول" });
    return;
  }

  const [account] = await db
    .select()
    .from(adminAccountsTable)
    .where(eq(adminAccountsTable.id, req.session.adminAccountId))
    .limit(1);

  if (!account || !account.isActive) {
    req.session.adminAccountId = undefined as any;
    req.session.adminRole = undefined as any;
    res.status(401).json({ error: "غير مسجل الدخول" });
    return;
  }

  res.json(GetAdminMeResponse.parse({ id: account.id, name: account.name, email: account.email, role: account.role }));
});

router.patch("/admin/auth/password", async (req, res): Promise<void> => {
  if (!req.session.adminAccountId) {
    res.status(401).json({ error: "غير مسجل الدخول" });
    return;
  }

  const body = ChangeAdminPasswordBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: "البيانات المدخلة غير صحيحة" });
    return;
  }

  const { currentPassword, newPassword, confirmPassword } = body.data;

  if (newPassword !== confirmPassword) {
    res.status(400).json({ error: "كلمة المرور الجديدة وتأكيدها غير متطابقتين" });
    return;
  }

  if (newPassword.length < 6) {
    res.status(400).json({ error: "كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل" });
    return;
  }

  const [account] = await db
    .select()
    .from(adminAccountsTable)
    .where(eq(adminAccountsTable.id, req.session.adminAccountId))
    .limit(1);

  if (!account || !account.isActive) {
    res.status(401).json({ error: "غير مسجل الدخول" });
    return;
  }

  const currentPasswordMatch = await verifyAndMaybeRehash(currentPassword, account.passwordHash, account.id);
  if (!currentPasswordMatch) {
    res.status(401).json({ error: "كلمة المرور الحالية غير صحيحة" });
    return;
  }

  const newPasswordHash = await bcrypt.hash(newPassword, 12);
  await db
    .update(adminAccountsTable)
    .set({ passwordHash: newPasswordHash })
    .where(eq(adminAccountsTable.id, account.id));

  res.json({ ok: true });
});

export default router;
