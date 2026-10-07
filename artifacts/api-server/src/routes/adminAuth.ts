import { Router } from "express";
import { eq } from "drizzle-orm";
import bcrypt from "bcrypt";
import { db, pool, adminAccountsTable, adminAuditLogTable } from "@workspace/db";
import { AdminLoginBody, AdminLoginResponse, GetAdminMeResponse, ChangeAdminPasswordBody } from "@workspace/api-zod";
import { logAudit } from "../lib/adminAuditLog";
import { isLocked, recordFailure, reset, adminLoginKey } from "../lib/loginRateLimiter";
import { getAdminPasswordPolicyError } from "../lib/passwordPolicy";
import { logger } from "../lib/logger";

/** Insert an audit log entry without a session (e.g. for failed logins). */
async function logSystemAudit(
  actionType: string,
  details: string,
  targetName?: string,
): Promise<void> {
  await db.insert(adminAuditLogTable).values({
    adminId: null,
    adminName: "النظام",
    adminRole: "system",
    actionType,
    targetType: null,
    targetId: null,
    targetName: targetName ?? null,
    details,
  }).catch(() => { /* best-effort */ });
}

const router = Router();

/** Returns true when the stored value is a bcrypt hash (starts with $2b$ or $2a$). */
function isBcryptHash(value: string): boolean {
  return /^\$2[ab]\$/.test(value);
}

/**
 * Verify a bcrypt password. Plaintext legacy values are deliberately rejected.
 */
async function verifyAndMaybeRehash(
  plaintext: string,
  stored: string,
  _accountId: number,
): Promise<boolean> {
  if (!isBcryptHash(stored)) return false;
  return bcrypt.compare(plaintext, stored);
}

router.post("/admin/auth/login", async (req, res): Promise<void> => {
  const rawBody = AdminLoginBody.safeParse(req.body);
  if (!rawBody.success) {
    res.status(400).json({ error: "البريد الإلكتروني وكلمة المرور مطلوبان" });
    return;
  }
  // Normalize email: trim + lowercase so casing/space variants don't bypass rate-limiting or fail lookup
  const normalizedEmail = rawBody.data.email.trim().toLowerCase();
  const body = { data: { ...rawBody.data, email: normalizedEmail } };

  // Brute-force protection — reject before any DB look-up if the key is locked
  const ip = (req.ip ?? req.socket?.remoteAddress ?? "unknown");
  const rlKey = adminLoginKey(ip, body.data.email);
  if (isLocked(rlKey)) {
    await logSystemAudit("brute_force_blocked", `محاولات تسجيل دخول متكررة محظورة — IP: ${ip} — البريد: ${body.data.email}`);
    res.status(429).json({ error: "تم تجاوز الحد الأقصى لمحاولات الدخول، يرجى المحاولة لاحقاً" });
    return;
  }

  const [account] = await db
    .select()
    .from(adminAccountsTable)
    .where(eq(adminAccountsTable.email, body.data.email))
    .limit(1);

  if (!account) {
    recordFailure(rlKey);
    await logSystemAudit("failed_login", `محاولة دخول فاشلة — البريد غير موجود: ${body.data.email}`);
    res.status(401).json({ error: "البريد الإلكتروني أو كلمة المرور غير صحيحة" });
    return;
  }
  if (!account.isActive) {
    recordFailure(rlKey);
    await logSystemAudit("failed_login", `محاولة دخول على حساب معطّل: ${account.email}`, account.name);
    res.status(403).json({ error: "الحساب معطّل، يرجى التواصل مع المدير العام" });
    return;
  }
  const passwordMatch = await verifyAndMaybeRehash(body.data.password, account.passwordHash, account.id);
  if (!passwordMatch) {
    recordFailure(rlKey);
    await logSystemAudit("failed_login", `محاولة دخول فاشلة — كلمة مرور خاطئة: ${account.email}`, account.name);
    res.status(401).json({ error: "البريد الإلكتروني أو كلمة المرور غير صحيحة" });
    return;
  }

  // Successful login — clear failure counter and rotate session (prevent fixation)
  reset(rlKey);
  req.session.regenerate((err) => {
    if (err) {
      res.status(500).json({ error: "خطأ داخلي في الخادم" });
      return;
    }
    req.session.adminAccountId = account.id;
    req.session.adminRole = account.role;
    req.session.adminName = account.name;
    req.session.save((saveErr) => {
      if (saveErr) {
        res.status(500).json({ error: "خطأ داخلي في الخادم" });
        return;
      }
      res.once("finish", () => {
        logger.info(
          {
            requestSecure: req.secure,
            forwardedProto: req.get("x-forwarded-proto") ?? null,
            sessionCookieIssued: res.hasHeader("set-cookie"),
          },
          "admin login session cookie status",
        );
      });
      res.json(AdminLoginResponse.parse({ id: account.id, name: account.name, email: account.email, role: account.role }));
    });
  });
});

router.post("/admin/auth/logout", (req, res): void => {
  req.session.adminAccountId = undefined;
  req.session.adminRole = undefined;
  req.session.adminName = undefined;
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
    req.session.adminAccountId = undefined;
    req.session.adminRole = undefined;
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

  // Rate-limit password-change attempts per admin account
  const pwRlKey = `admin_pwd:${req.session.adminAccountId}`;
  if (isLocked(pwRlKey)) {
    res.status(429).json({ error: "تم تجاوز عدد المحاولات المسموح بها. يرجى المحاولة لاحقاً." });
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
  if (newPassword === currentPassword) {
    res.status(400).json({ error: "كلمة المرور الجديدة يجب أن تختلف عن الحالية" });
    return;
  }

  const passwordError = getAdminPasswordPolicyError(newPassword, "كلمة المرور الجديدة");
  if (passwordError) {
    res.status(400).json({ error: passwordError });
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
    const { isLocked: nowLocked, remaining } = recordFailure(pwRlKey);
    await logAudit(req, "change_password_failed", {
      targetType: "staff",
      targetId: account.id,
      targetName: account.name,
      details: `محاولة تغيير كلمة المرور فشلت — كلمة المرور الحالية غير صحيحة (${remaining} محاولات متبقية)`,
    }).catch(() => {});
    if (nowLocked) {
      await db.insert(adminAuditLogTable).values({
        adminId: account.id,
        adminName: account.name,
        adminRole: account.role,
        actionType: "brute_force_blocked",
        targetType: "staff",
        targetId: account.id,
        targetName: account.name,
        details: "تم حجب محاولات تغيير كلمة المرور بعد تجاوز الحد المسموح",
      }).catch(() => {});
      res.status(429).json({ error: "تم تجاوز عدد المحاولات المسموح بها. يرجى المحاولة لاحقاً." });
      return;
    }
    res.status(401).json({ error: "كلمة المرور الحالية غير صحيحة" });
    return;
  }
  reset(pwRlKey); // clear counter on success

  const newPasswordHash = await bcrypt.hash(newPassword, 12);
  const currentSessionId = req.sessionID;

  await db
    .update(adminAccountsTable)
    .set({ passwordHash: newPasswordHash })
    .where(eq(adminAccountsTable.id, account.id));

  // Sign out all OTHER sessions for this account (Task #5)
  await pool.query(
    `DELETE FROM session WHERE sess->>'adminAccountId' = $1 AND sid != $2`,
    [String(account.id), currentSessionId],
  ).catch(() => { /* best-effort — current session is unaffected */ });

  res.json({ ok: true });
});

export default router;
