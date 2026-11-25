import { Router, type Request } from "express";
import { and, desc, eq, gt, isNotNull, isNull } from "drizzle-orm";
import bcrypt from "bcrypt";
import { agreementsTable, db, ownerAccountsTable, restaurantsTable } from "@workspace/db";
import { isLocked, ownerLoginKey, recordFailure, reset } from "../lib/loginRateLimiter";
import { allowRequest, ipKey } from "../lib/ipRateLimiter";
import {
  EmailVerificationDeliveryError,
  EmailVerificationRateLimitError,
  hashEmailVerificationToken,
  issueAndSendOwnerEmailVerification,
} from "../lib/ownerEmailVerification";
import { logAudit } from "../lib/adminAuditLog";
import { ResendOwnerEmailVerificationBody, VerifyOwnerEmailBody } from "@workspace/api-zod";

const router = Router();

/** Returns true when the stored value is a bcrypt hash (starts with $2b$ or $2a$). */
function isBcryptHash(value: string): boolean {
  return /^\$2[ab]\$/.test(value);
}

/**
 * Verify an owner password. Plaintext legacy values are deliberately rejected;
 * all known legacy rows are migrated before this fallback is removed.
 */
async function verifyOwnerPassword(
  plaintext: string,
  stored: string,
  _ownerAccountId: number,
): Promise<boolean> {
  if (!isBcryptHash(stored)) return false;
  return bcrypt.compare(plaintext, stored);
}

async function getBranches(ownerAccountId: number) {
  return db
    .select({
      id: restaurantsTable.id,
      name: restaurantsTable.name,
      nameEn: restaurantsTable.nameEn,
      cityEn: restaurantsTable.cityEn,
      kind: restaurantsTable.kind,
      cityId: restaurantsTable.cityId,
      logoUrl: restaurantsTable.logoUrl,
      approvalStatus: restaurantsTable.approvalStatus,
      startDate: restaurantsTable.startDate,
      subscriptionStatus: restaurantsTable.subscriptionStatus,
      subscriptionEndsAt: restaurantsTable.subscriptionEndsAt,
    })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.ownerAccountId, ownerAccountId), isNull(restaurantsTable.deletedAt)));
}

async function getRegistrationApprovalStatus(ownerAccountId: number): Promise<string | null> {
  const [agreement] = await db
    .select({ status: agreementsTable.status })
    .from(agreementsTable)
    .where(and(
      eq(agreementsTable.ownerAccountId, ownerAccountId),
      eq(agreementsTable.agreementType, "registration_acceptance"),
    ))
    .orderBy(desc(agreementsTable.id))
    .limit(1);
  return agreement?.status ?? null;
}

/** Shared helper — regenerate session, assign data, save, then call done(). */
function regenerateAndSave(
  req: Request,
  data: Record<string, unknown>,
  done: (err?: Error | null) => void,
): void {
  req.session.regenerate((err) => {
    if (err) return done(err);
    Object.assign(req.session, data);
    req.session.save(done);
  });
}

router.post("/auth/login", async (req, res): Promise<void> => {
  const { email: rawEmail, password } = req.body as { email?: string; password?: string };
  if (!rawEmail || !password) {
    res.status(400).json({ error: "البريد الإلكتروني وكلمة المرور مطلوبان" });
    return;
  }
  const email = rawEmail.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: "البريد الإلكتروني غير صالح" }); return;
  }

  const ip = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  const rlKey = ownerLoginKey(ip, email);

  if (isLocked(rlKey)) {
    res.status(429).json({ error: "تم تجاوز عدد محاولات تسجيل الدخول المسموح بها. يرجى المحاولة بعد 15 دقيقة." });
    return;
  }

  const [ownerAccount] = await db
    .select()
    .from(ownerAccountsTable)
    .where(eq(ownerAccountsTable.email, email))
    .limit(1);

  if (ownerAccount) {
    const match = await verifyOwnerPassword(password, ownerAccount.passwordHash, ownerAccount.id);
    if (!match) {
      const { isLocked: nowLocked } = recordFailure(rlKey);
      if (nowLocked) {
        res.status(429).json({ error: "تم تجاوز عدد محاولات تسجيل الدخول المسموح بها. يرجى المحاولة بعد 15 دقيقة." });
      } else {
        res.status(401).json({ error: "البريد الإلكتروني أو كلمة المرور غير صحيحة" });
      }
      return;
    }
    if (!ownerAccount.isActive) {
      res.status(403).json({ error: "تم تعليق هذا الحساب. يرجى التواصل مع الدعم." });
      return;
    }
    if (ownerAccount.requiresEmailVerification && !ownerAccount.emailVerifiedAt) {
      res.status(403).json({
        error: "يجب تأكيد بريدك الإلكتروني قبل تسجيل الدخول. يمكنك طلب رابط تحقق جديد.",
        code: "EMAIL_NOT_VERIFIED",
      });
      return;
    }
    const registrationStatus = await getRegistrationApprovalStatus(ownerAccount.id);
    if (registrationStatus && registrationStatus !== "active" && registrationStatus !== "cancelled") {
      res.status(403).json({
        error: "تم تأكيد بريدك الإلكتروني. طلب التسجيل بانتظار موافقة الإدارة، وسيصلك القرار عبر البريد الإلكتروني.",
        code: "OWNER_PENDING_APPROVAL",
      });
      return;
    }
    if (registrationStatus === "cancelled") {
      res.status(403).json({
        error: "لم تتم الموافقة على طلب التسجيل. راجع بريدك الإلكتروني أو تواصل مع فريق الدعم.",
        code: "OWNER_REGISTRATION_REJECTED",
      });
      return;
    }

    reset(rlKey);
    const branches = await getBranches(ownerAccount.id);

    regenerateAndSave(req, { ownerAccountId: ownerAccount.id }, (err) => {
      if (err) {
        res.status(500).json({ error: "خطأ داخلي في الخادم" });
        return;
      }
      res.json({ id: ownerAccount.id, name: ownerAccount.name, branches });
    });
    return;
  }

  const [restaurant] = await db
    .select()
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.email, email), isNull(restaurantsTable.deletedAt)))
    .limit(1);

  const restaurantMatch = restaurant && restaurant.passwordHash
    ? await (isBcryptHash(restaurant.passwordHash)
        ? bcrypt.compare(password, restaurant.passwordHash)
        : Promise.resolve(false))
    : Promise.resolve(false);

  if (!restaurant || !restaurantMatch) {
    const { isLocked: nowLocked } = recordFailure(rlKey);
    if (nowLocked) {
      res.status(429).json({ error: "تم تجاوز عدد محاولات تسجيل الدخول المسموح بها. يرجى المحاولة بعد 15 دقيقة." });
    } else {
      res.status(401).json({ error: "البريد الإلكتروني أو كلمة المرور غير صحيحة" });
    }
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

  let ownerId: number;
  if (restaurant.ownerAccountId) {
    ownerId = restaurant.ownerAccountId;
  } else {
    const hashedPw = restaurant.passwordHash!;
    const [created] = await db
      .insert(ownerAccountsTable)
      .values({ name: restaurant.name ?? email, email: email, passwordHash: hashedPw })
      .returning();
    ownerId = created.id;
    await db.update(restaurantsTable).set({ ownerAccountId: ownerId }).where(eq(restaurantsTable.id, restaurant.id));
  }

  reset(rlKey);
  const branches = await getBranches(ownerId);

  regenerateAndSave(
    req,
    {
      ownerAccountId: ownerId,
      restaurantId: restaurant.id,
      restaurantKind: restaurant.kind,
      restaurantName: restaurant.name,
    },
    (err) => {
      if (err) {
        res.status(500).json({ error: "خطأ داخلي في الخادم" });
        return;
      }
      res.json({ id: ownerId, name: restaurant.name, branches });
    },
  );
});

router.post("/auth/logout", (req, res): void => {
  req.session.destroy(() => {
    res.clearCookie("connect.sid");
    res.json({ ok: true });
  });
});

router.post("/auth/verify-email", async (req, res): Promise<void> => {
  const body = VerifyOwnerEmailBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: "رابط التحقق غير صالح" });
    return;
  }

  const tokenHash = hashEmailVerificationToken(body.data.token);
  const now = new Date();
  const [owner] = await db
    .update(ownerAccountsTable)
    .set({
      emailVerifiedAt: now,
    })
    .where(and(
      eq(ownerAccountsTable.emailVerificationTokenHash, tokenHash),
      gt(ownerAccountsTable.emailVerificationExpiresAt, now),
      eq(ownerAccountsTable.requiresEmailVerification, true),
      isNull(ownerAccountsTable.emailVerifiedAt),
    ))
    .returning();

  if (!owner) {
    const [alreadyVerified] = await db
      .select({ id: ownerAccountsTable.id })
      .from(ownerAccountsTable)
      .where(and(
        eq(ownerAccountsTable.emailVerificationTokenHash, tokenHash),
        gt(ownerAccountsTable.emailVerificationExpiresAt, now),
        eq(ownerAccountsTable.requiresEmailVerification, true),
        isNotNull(ownerAccountsTable.emailVerifiedAt),
      ))
      .limit(1);
    if (alreadyVerified) {
      res.json({ verified: true, message: "تم تأكيد بريدك الإلكتروني بنجاح. طلبك الآن بانتظار موافقة الإدارة، وسيصلك القرار عبر البريد الإلكتروني." });
      return;
    }
    res.status(400).json({ error: "رابط التحقق غير صالح أو انتهت صلاحيته. اطلب رابطًا جديدًا." });
    return;
  }

  try {
    await logAudit(req, "owner_email_verified", {
      targetType: "owner_account",
      targetId: owner.id,
      targetName: owner.email,
      details: "تم تأكيد البريد الإلكتروني عبر رابط التحقق",
    });
  } catch (error) {
    // Verification is already committed. A secondary audit failure must not
    // report an invalid link after the account has been successfully verified.
    req.log.error({ err: error, ownerAccountId: owner.id }, "Could not audit verified owner email");
  }
  res.json({ verified: true, message: "تم تأكيد بريدك الإلكتروني بنجاح. طلبك الآن بانتظار موافقة الإدارة، وسيصلك القرار عبر البريد الإلكتروني." });
});

router.post("/auth/resend-email-verification", async (req, res): Promise<void> => {
  const body = ResendOwnerEmailVerificationBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: "أدخل بريدًا إلكترونيًا وكلمة مرور صحيحين" });
    return;
  }

  const email = body.data.email.trim().toLowerCase();
  // Passwords are opaque: use the exact value, just as registration and login do.
  const password = body.data.password;

  const ip = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("resend_email_verification", ip), 5, 15 * 60_000)) {
    res.status(429).json({ error: "تم تجاوز حد إرسال الروابط. حاول مرة أخرى بعد 15 دقيقة." });
    return;
  }

  const [owner] = await db
    .select()
    .from(ownerAccountsTable)
    .where(eq(ownerAccountsTable.email, email))
    .limit(1);

  if (!owner || !await verifyOwnerPassword(password, owner.passwordHash, owner.id)) {
    res.status(401).json({
      error: "تعذر التحقق من بيانات الدخول. استخدم البريد وكلمة المرور نفسيهما المستخدمين عند التسجيل.",
      code: "INVALID_CREDENTIALS",
    });
    return;
  }

  if (!owner.isActive) {
    res.status(403).json({ error: "تم تعليق هذا الحساب. يرجى التواصل مع الدعم." });
    return;
  }

  if (!owner.requiresEmailVerification || owner.emailVerifiedAt) {
    const registrationStatus = await getRegistrationApprovalStatus(owner.id);
    const message = registrationStatus && registrationStatus !== "active"
      ? "هذا البريد الإلكتروني مؤكد بالفعل. طلب التسجيل بانتظار موافقة الإدارة، وسيصلك القرار عبر البريد الإلكتروني."
      : "هذا البريد الإلكتروني مؤكد بالفعل. يمكنك تسجيل الدخول.";
    res.json({ verified: true, message });
    return;
  }

  try {
    await issueAndSendOwnerEmailVerification(owner, { isResend: true });
  } catch (error) {
    if (error instanceof EmailVerificationRateLimitError) {
      res.set("Retry-After", String(error.retryAfterSeconds));
      res.status(429).json({
        error: "يرجى الانتظار قبل طلب رابط جديد. الحد الأقصى خمسة روابط خلال 15 دقيقة.",
        code: "EMAIL_VERIFICATION_RATE_LIMITED",
        retryAfterSeconds: error.retryAfterSeconds,
      });
      return;
    }
    if (error instanceof EmailVerificationDeliveryError) {
      req.log.error({
        ownerAccountId: owner.id,
        deliveryFailure: {
          kind: error.kind,
          providerStatus: error.providerStatus,
          providerCode: error.providerCode,
        },
      }, "Could not resend verification email");
      const configurationFailure = error.kind === "configuration";
      res.status(503).json({
        error: configurationFailure
          ? "تعذر إرسال رابط التحقق بسبب إعدادات البريد الإلكتروني. يرجى التواصل مع الدعم."
          : "تعذر إرسال رابط التحقق مؤقتًا. حاول مرة أخرى بعد قليل.",
        code: configurationFailure
          ? "EMAIL_VERIFICATION_CONFIGURATION"
          : "EMAIL_VERIFICATION_DELIVERY_FAILED",
      });
      return;
    }
    req.log.error({ err: error, ownerAccountId: owner.id }, "Could not resend verification email");
    res.status(503).json({
      error: "تعذر إرسال رابط التحقق مؤقتًا. حاول مرة أخرى بعد قليل.",
      code: "EMAIL_VERIFICATION_DELIVERY_FAILED",
    });
    return;
  }

  try {
    await logAudit(req, "owner_email_verification_resent", {
      targetType: "owner_account",
      targetId: owner.id,
      targetName: owner.email,
      details: "تم إرسال رابط جديد لتأكيد البريد الإلكتروني",
    });
  } catch (error) {
    req.log.error({ err: error, ownerAccountId: owner.id }, "Could not audit resent verification email");
  }
  res.json({ verified: false, message: "أرسلنا رابط تحقق جديدًا إلى بريدك الإلكتروني." });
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

  const registrationStatus = owner ? await getRegistrationApprovalStatus(owner.id) : null;
  if (
    !owner
    || !owner.isActive
    || (owner.requiresEmailVerification && !owner.emailVerifiedAt)
    || (registrationStatus !== null && registrationStatus !== "active")
  ) {
    req.session.destroy((error) => {
      // The database callback may run after the 401 response is finished.
      // Never change response headers from this asynchronous cleanup callback.
      if (error) req.log.error({ err: error }, "Could not destroy invalid owner session");
    });
    res.clearCookie("connect.sid", { path: "/" });
    res.status(401).json({ error: "الحساب موقوف أو غير موجود" });
    return;
  }

  const branches = await getBranches(owner.id);
  res.json({ id: owner.id, name: owner.name, branches });
});

export default router;