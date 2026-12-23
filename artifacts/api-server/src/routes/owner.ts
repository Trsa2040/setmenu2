import { Router, type IRouter } from "express";
import { bookAdSlotsForRange, calculateAdEstimatedPrice, cancelAdBookingsAndRebalance, getAdPricingConfig, getAdSlotSummaries, parseMapAdMediaSlides, parsePreferredSlot } from "../lib/ad-slots";
import { and, asc, count, desc, eq, gte, inArray, isNull, lte, ne, sql } from "drizzle-orm";
import bcrypt from "bcrypt";
import { adsTable, adInvoicesTable, adminAuditLogTable, agreementsTable, billingSessionsTable, monthlyBillingInvoicesTable, branchMessagesTable, citiesTable, companySettingsTable, db, menuItemsTable, pool, mealPackagesTable, ownerAccountsTable, ownerToAdminMessagesTable, restaurantAnalyticsTable, restaurantAnalyticsDailyTable, restaurantImagesTable, restaurantsTable, subscriptionInvoicesTable } from "@workspace/db";
import {
  ChangeOwnerPasswordBody,
  CreateOwnerAdBody,
  CreateOwnerBranchBody,
  ListOwnerBranchesResponse,
  RegisterOwnerAccountBody,
  UpdateAdResponse,
  UpdateOwnBranchSubscriptionBody,
  UpdateOwnerProfileBody,
  UpdateOwnerAdBody,
} from "@workspace/api-zod";
import { requireOwner } from "../middlewares/requireOwner";
import { isLocked, recordFailure, reset } from "../lib/loginRateLimiter";
import { allowRequest, ipKey } from "../lib/ipRateLimiter";
import { logAudit } from "../lib/adminAuditLog";
import {
  assertRegistrationAgreementVersionMapping,
  backfillRegistrationAgreementHistory,
  RegistrationAgreementHistoryConflictError,
} from "../lib/registrationAgreementHistory";
import { EmailVerificationDeliveryError, issueAndSendOwnerEmailVerification } from "../lib/ownerEmailVerification";
import { hasStagedUploadCapability, isAllowedImageUrl, isManagedPrivateObjectPath } from "../lib/uploadValidation";
import { isManagedPdfObjectPath } from "../lib/pdfUploadValidation";
import { parseBranchTranslations } from "../lib/branchTranslations";
import { latestProfileReview, formatProfileReview, type ProfileReviewRow } from "../lib/ownerProfileReviews";
import { validateRegulatoryDocument } from "../lib/regulatoryDocuments";
import { subscriptionRequirementsError } from "../lib/subscriptionRequirements";
import { BillingError, closeBillingSessions, subscriptionPlan, updateUsageSubscription } from "../lib/usage-billing";
import { businessDate } from "../lib/billing-calendar";
import { ownerAdStatusAt, ownerAdStatusSql, withOwnerAdStatus } from "../lib/ad-schedule";
import { invoiceNote } from "../lib/invoice-language";
import { effectiveInvoiceAmount, invoiceAmount } from "../lib/invoice-discounts";
import { REQUIRED_BRANCH_TEXT_FIELDS, validateBranchSetup } from "../lib/branchSetup";

const router: IRouter = Router();

/** Session-only auth guard — does NOT check branch ownership (used on non-branch routes). */
const ownerSessionOnly = requireOwner({ checkOwnership: false });

const MEAL_LABELS: Record<string, string> = {
  breakfast: "الفطور",
  lunch: "الغداء",
  dinner: "العشاء",
  evening: "قهوة المساء",
};

const MEAL_TYPES_BY_KIND: Record<string, string[]> = {
  restaurant: ["breakfast", "lunch", "dinner"],
  cafe: ["breakfast", "evening"],
};

class RegistrationAgreementChangedError extends Error {}

async function getCurrentRegistrationAgreement() {
  const [existing] = await db
    .select()
    .from(companySettingsTable)
    .orderBy(desc(companySettingsTable.updatedAt), desc(companySettingsTable.id))
    .limit(1);
  if (existing) return existing;

  const [created] = await db.insert(companySettingsTable).values({ companyName: "سيت منيو" }).returning();
  return created;
}

router.get("/owner/registration-agreement", async (req, res): Promise<void> => {
  const ip = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("registration_agreement_get", ip), 120, 60_000)) {
    res.status(429).json({ error: "طلبات كثيرة جداً، حاول مرة أخرى بعد قليل" });
    return;
  }

  const agreement = await getCurrentRegistrationAgreement();
  res.json({
    version: agreement.registrationAgreementVersion,
    text: agreement.registrationAgreementText,
    updatedAt: agreement.updatedAt.toISOString(),
  });
});

router.post("/owner/register", async (req, res): Promise<void> => {
  // Rate-limit registrations: max 10 per IP per 15-minute window
  const ip = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  const rlKey = `register:${ip}`;
  if (isLocked(rlKey)) {
    res.status(429).json({ error: "لقد تجاوزت الحد المسموح من المحاولات، حاول مجدداً بعد 15 دقيقة" });
    return;
  }

  const body = RegisterOwnerAccountBody.safeParse(req.body);
  if (!body.success) {
    recordFailure(rlKey);
    res.status(400).json({ error: body.error.message });
    return;
  }

  // Field validation
  const trimCompany = body.data.companyName.trim();
  if (!trimCompany) {
    res.status(400).json({ error: "اسم الشركة مطلوب" }); return;
  }
  if (trimCompany.length > 100) {
    res.status(400).json({ error: "اسم الشركة لا يتجاوز 100 حرف" }); return;
  }
  const trimPhone = body.data.phone.trim();
  if (!/^(05\d{8}|\+9665\d{8})$/.test(trimPhone)) {
    res.status(400).json({ error: "رقم الجوال يجب أن يكون بالصيغة السعودية (05XXXXXXXX أو +9665XXXXXXXX)" }); return;
  }
  const trimCR = body.data.commercialRegNumber.trim();
  if (!trimCR) {
    res.status(400).json({ error: "رقم السجل التجاري مطلوب" }); return;
  }
  if (!/^\d{10}$/.test(trimCR)) {
    res.status(400).json({ error: "رقم السجل التجاري يجب أن يتكون من 10 أرقام" }); return;
  }

  // Email max-length (RFC 5321)
  const trimEmail = body.data.email.trim().toLowerCase();
  if (trimEmail.length > 254) {
    res.status(400).json({ error: "البريد الإلكتروني طويل جداً" }); return;
  }

  // Check email and CR number uniqueness
  const [existingByEmail] = await db
    .select({ id: ownerAccountsTable.id })
    .from(ownerAccountsTable)
    .where(eq(ownerAccountsTable.email, trimEmail))
    .limit(1);
  if (existingByEmail) {
    recordFailure(rlKey);
    res.status(409).json({ error: "البريد الإلكتروني مسجّل مسبقاً" });
    return;
  }
  const [existingByCR] = await db
    .select({ id: ownerAccountsTable.id })
    .from(ownerAccountsTable)
    .where(eq(ownerAccountsTable.commercialRegNumber, trimCR))
    .limit(1);
  if (existingByCR) {
    recordFailure(rlKey);
    res.status(409).json({ error: "رقم السجل التجاري مسجّل مسبقاً لحساب آخر" });
    return;
  }
  const [existingRestaurantByCR] = await db
    .select({ id: restaurantsTable.id })
    .from(restaurantsTable)
    .where(eq(restaurantsTable.commercialRegNumber, trimCR))
    .limit(1);
  if (existingRestaurantByCR) {
    recordFailure(rlKey);
    res.status(409).json({ error: "رقم السجل التجاري مسجّل مسبقاً لمنشأة أخرى" });
    return;
  }

  // Password strength: min 8, must contain at least one digit and one special char
  if (body.data.password.length < 8) {
    res.status(400).json({ error: "كلمة المرور يجب أن تكون 8 أحرف على الأقل" }); return;
  }
  if (body.data.password.length > 128) {
    res.status(400).json({ error: "كلمة المرور طويلة جداً" }); return;
  }
  if (!/[0-9]/.test(body.data.password) || !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/.test(body.data.password)) {
    res.status(400).json({ error: "كلمة المرور يجب أن تحتوي على رقم ورمز خاص واحد على الأقل" }); return;
  }
  if (body.data.commercialRegFileUrl && body.data.commercialRegFileUrl.length > 1000) {
    res.status(400).json({ error: "رابط ملف السجل التجاري طويل جداً" }); return;
  }
  if (
    !isManagedPdfObjectPath(body.data.commercialRegFileUrl) ||
    !hasStagedUploadCapability(body.data.commercialRegFileUrl, req.session.stagedCommercialRegisterObjectPaths)
  ) {
    recordFailure(rlKey);
    res.status(400).json({ error: "يجب رفع السجل التجاري بصيغة PDF عبر المنصة في جلسة التسجيل الحالية" }); return;
  }

  if (!body.data.agreementAccepted) {
    recordFailure(rlKey);
    res.status(400).json({ error: "يجب الموافقة على اتفاقية التسجيل لإكمال إنشاء الحساب" });
    return;
  }
  // Ensure there is a current record before taking a transaction-level lock below.
  await getCurrentRegistrationAgreement();

  const hashedPassword = await bcrypt.hash(body.data.password, 12);
  const acceptedAt = new Date();
  const acceptedIp = ip.slice(0, 64);
  const acceptedUserAgent = (req.get("user-agent") ?? "").slice(0, 500) || null;
  const agreementStartDate = acceptedAt.toISOString().slice(0, 10);

  let registration: {
    owner: typeof ownerAccountsTable.$inferSelect;
    agreement: typeof agreementsTable.$inferSelect;
  };
  try {
    registration = await db.transaction(async (tx) => {
      const [registrationAgreement] = await tx
        .select()
        .from(companySettingsTable)
        .orderBy(desc(companySettingsTable.updatedAt), desc(companySettingsTable.id))
        .limit(1)
        .for("update");
      if (!registrationAgreement || body.data.agreementVersion !== registrationAgreement.registrationAgreementVersion) {
        throw new RegistrationAgreementChangedError();
      }
      await backfillRegistrationAgreementHistory(tx);
      await assertRegistrationAgreementVersionMapping(
        tx,
        registrationAgreement.registrationAgreementVersion,
        registrationAgreement.registrationAgreementText,
      );

      const [createdOwner] = await tx
        .insert(ownerAccountsTable)
        .values({
          name: trimCompany,
          email: trimEmail,
          passwordHash: hashedPassword,
          phone: trimPhone,
          commercialRegNumber: trimCR,
          commercialRegFileUrl: body.data.commercialRegFileUrl,
          requiresEmailVerification: true,
        })
        .returning();

      const [createdAgreement] = await tx.insert(agreementsTable).values({
        ownerAccountId: createdOwner.id,
        agreementNumber: `REG-${createdOwner.id}-${registrationAgreement.registrationAgreementVersion}`,
        agreementType: "registration_acceptance",
        status: "pending_signature",
        partyName: trimCompany,
        partyCommercialRegNumber: trimCR,
        representativeName: trimCompany,
        representativeTitle: "صاحب الحساب",
        representativeEmail: trimEmail,
        representativePhone: trimPhone,
        startDate: agreementStartDate,
        acceptedTermsVersion: registrationAgreement.registrationAgreementVersion,
        acceptedTermsText: registrationAgreement.registrationAgreementText,
        acceptedAt,
        acceptedIp,
        acceptedUserAgent,
      }).returning();

      return { owner: createdOwner, agreement: createdAgreement };
    });
  } catch (error) {
    if (error instanceof RegistrationAgreementChangedError || error instanceof RegistrationAgreementHistoryConflictError) {
      res.status(409).json({ error: "تم تحديث اتفاقية التسجيل. يرجى مراجعة الإصدار الجديد والموافقة عليه قبل المتابعة." });
      return;
    }
    throw error;
  }

  const { owner, agreement } = registration;
  reset(rlKey); // clear rate-limit counter on successful registration
  try {
    await logAudit(req, "registration_agreement_accepted", {
      targetType: "agreement",
      targetId: agreement.id,
      targetName: agreement.agreementNumber,
      details: `وافق على اتفاقية التسجيل الإصدار ${agreement.acceptedTermsVersion}`,
    });
  } catch (error) {
    // The accepted agreement is already persisted in the registration transaction.
    // A secondary audit failure must not misreport the committed account as failed.
    req.log.error({ err: error, ownerAccountId: owner.id }, "Could not audit completed registration");
  }

  try {
    await issueAndSendOwnerEmailVerification(owner);
  } catch (error) {
    const configurationFailure = error instanceof EmailVerificationDeliveryError && error.kind === "configuration";
    req.log.error({
      ownerAccountId: owner.id,
      deliveryFailure: error instanceof EmailVerificationDeliveryError
        ? { kind: error.kind, providerStatus: error.providerStatus, providerCode: error.providerCode }
        : { kind: "internal" },
    }, "Could not send registration verification email");
    // Account creation is complete. Report email delivery separately, not as a
    // failed registration that encourages duplicate submissions.
    res.status(201).json({
      id: owner.id,
      email: owner.email,
      verificationSent: false,
      verificationDeliveryCode: configurationFailure
        ? "EMAIL_VERIFICATION_CONFIGURATION"
        : "EMAIL_VERIFICATION_DELIVERY_FAILED",
    });
    return;
  }

  res.status(201).json({ id: owner.id, email: owner.email, verificationSent: true });
});

/* ─────────────────────────────────────────────
   PATCH /owner/auth/password  — change own password
───────────────────────────────────────────── */
router.patch("/owner/auth/password", ownerSessionOnly, async (req, res): Promise<void> => {
  // Rate-limit by ownerAccountId: max 5 attempts per 15-minute window
  const pwChangeKey = `owner-pw-change:${req.session.ownerAccountId ?? req.ip}`;
  if (isLocked(pwChangeKey)) {
    res.status(429).json({ error: "محاولات كثيرة جداً، حاول بعد 15 دقيقة" });
    return;
  }
  const body = ChangeOwnerPasswordBody.safeParse(req.body);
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

  if (newPassword.length < 8) {
    res.status(400).json({ error: "كلمة المرور الجديدة يجب أن تكون 8 أحرف على الأقل" });
    return;
  }
  if (newPassword.length > 128) {
    res.status(400).json({ error: "كلمة المرور طويلة جداً" });
    return;
  }

  if (!/[0-9]/.test(newPassword) || !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/.test(newPassword)) {
    res.status(400).json({ error: "كلمة المرور يجب أن تحتوي على رقم ورمز خاص واحد على الأقل" });
    return;
  }

  const [owner] = await db
    .select()
    .from(ownerAccountsTable)
    .where(eq(ownerAccountsTable.id, req.session.ownerAccountId!))
    .limit(1);

  if (!owner) {
    res.status(401).json({ error: "غير مسجل الدخول" });
    return;
  }

  const currentPasswordMatch = await bcrypt.compare(currentPassword, owner.passwordHash);
  if (!currentPasswordMatch) {
    const { isLocked: nowLocked, remaining } = recordFailure(pwChangeKey);
    await db.insert(adminAuditLogTable).values({
      adminId: null,
      adminName: `مالك: ${owner.name}`,
      adminRole: "owner",
      actionType: "failed_password_change",
      targetType: "owner",
      targetId: owner.id,
      targetName: owner.name,
      details: `محاولة تغيير كلمة المرور فشلت — كلمة المرور الحالية غير صحيحة (${remaining} محاولات متبقية)`,
    }).catch(() => {});
    if (nowLocked) {
      await db.insert(adminAuditLogTable).values({
        adminId: null,
        adminName: `مالك: ${owner.name}`,
        adminRole: "owner",
        actionType: "brute_force_blocked",
        targetType: "owner",
        targetId: owner.id,
        targetName: owner.name,
        details: "تم حجب محاولات تغيير كلمة المرور بعد تجاوز الحد المسموح",
      }).catch(() => {});
      res.status(429).json({ error: "تم تجاوز عدد المحاولات المسموح بها. يرجى المحاولة لاحقاً." });
      return;
    }
    res.status(401).json({ error: "كلمة المرور الحالية غير صحيحة" });
    return;
  }
  reset(pwChangeKey);

  const newPasswordHash = await bcrypt.hash(newPassword, 12);
  const currentSessionId = req.sessionID;

  await db
    .update(ownerAccountsTable)
    .set({ passwordHash: newPasswordHash })
    .where(eq(ownerAccountsTable.id, owner.id));

  // Invalidate all OTHER active sessions for this owner account
  await pool.query(
    `DELETE FROM session WHERE sess->>'ownerAccountId' = $1 AND sid != $2`,
    [String(owner.id), currentSessionId],
  ).catch(() => { /* best-effort — current session is unaffected */ });

  await logAudit(req, "owner_password_change", {
    targetType: "owner",
    targetId: owner.id,
    targetName: owner.name,
    details: "غيّر المالك كلمة مروره",
  });

  // Rotate session token to prevent session fixation, re-attaching ownerAccountId
  await new Promise<void>((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) { reject(err); return; }
      req.session.ownerAccountId = owner.id;
      req.session.save((saveErr) => {
        if (saveErr) reject(saveErr);
        else resolve();
      });
    });
  });

  res.json({ ok: true });
});

/* ── Owner self-service account deletion ── */
router.delete("/owner/account", ownerSessionOnly, async (req, res): Promise<void> => {
  const delAccRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_delete_account", delAccRlIp), 5, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const ownerId = req.session.ownerAccountId!;

  // Only allow self-deletion when the owner has no approved+active branches
  const [activeBranch] = await db
    .select({ id: restaurantsTable.id })
    .from(restaurantsTable)
    .where(and(
      eq(restaurantsTable.ownerAccountId, ownerId),
      isNull(restaurantsTable.deletedAt),
      eq(restaurantsTable.approvalStatus, "approved"),
      eq(restaurantsTable.subscriptionStatus, "active"),
    ))
    .limit(1);

  if (activeBranch) {
    res.status(409).json({ error: "لا يمكن حذف الحساب وهناك فروع نشطة ومعتمدة. يُرجى التواصل مع الإدارة." });
    return;
  }

  // Fetch active branches BEFORE soft-deleting them, so we can send final notifications
  const activeBranchesBeforeDelete = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.ownerAccountId, ownerId), isNull(restaurantsTable.deletedAt)));

  // Soft-delete all non-active branches before removing the owner account
  const deletedAt = new Date();
  await db.update(restaurantsTable)
    .set({ deletedAt, subscriptionStatus: "inactive" })
    .where(and(eq(restaurantsTable.ownerAccountId, ownerId), isNull(restaurantsTable.deletedAt)));

  // End all ads and cancel all pending invoices for this owner's branches
  if (activeBranchesBeforeDelete.length > 0) {
    const branchIds = activeBranchesBeforeDelete.map((b) => b.id);
    await Promise.all([
      db.update(adsTable)
        .set({ status: "ended", endDate: deletedAt.toISOString().slice(0, 10) })
        .where(and(inArray(adsTable.restaurantId, branchIds), sql`${adsTable.status} IN ('active', 'paused')`)),
      db.update(adInvoicesTable)
        .set({ status: "cancelled" })
        .where(and(inArray(adInvoicesTable.restaurantId, branchIds), eq(adInvoicesTable.status, "pending"))),
      db.update(subscriptionInvoicesTable)
        .set({ status: "cancelled" })
        .where(and(inArray(subscriptionInvoicesTable.restaurantId, branchIds), eq(subscriptionInvoicesTable.status, "pending"))),
    ]);
  }

  // Send a final notification message to each branch that was just deleted
  if (activeBranchesBeforeDelete.length > 0) {
    await db.insert(branchMessagesTable).values(
      activeBranchesBeforeDelete.map((b) => ({
        restaurantId: b.id,
        subject: "تم إغلاق الحساب بناءً على طلبك",
        body: `مرحباً،\n\nتم إغلاق حساب منشأتك «${b.name}» بناءً على طلبك. لن تتمكن من الوصول إلى المنصة بعد الآن.\n\nإذا كان هذا خطأ، يرجى التواصل مع فريق الدعم.\n\nشكراً لاستخدامك سيت منيو.`,
        isRead: false,
      })),
    );
  }

  // Mark account inactive first so future session checks fail
  await db.update(ownerAccountsTable)
    .set({ isActive: false })
    .where(eq(ownerAccountsTable.id, ownerId));

  // Destroy all active sessions for this owner by deleting from the session store table
  // (express-session with pg store uses the 'session' table keyed by sid; we delete by owner id in sess JSON)
  try {
    await db.execute(sql`DELETE FROM session WHERE sess->>'ownerAccountId' = ${String(ownerId)}`);
  } catch { /* session table may not exist in dev — ignore */ }

  req.session.destroy(() => { /* ignore */ });

  await logAudit(req, "owner_self_delete", { targetType: "owner", targetId: ownerId, details: "Owner requested account deletion" });

  res.json({ ok: true });
});

router.get("/owner/profile", ownerSessionOnly, async (req, res): Promise<void> => {
  const profileRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_profile", profileRlIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const [owner] = await db
    .select()
    .from(ownerAccountsTable)
    .where(eq(ownerAccountsTable.id, req.session.ownerAccountId!))
    .limit(1);
  if (!owner) {
    res.status(401).json({ error: "حساب غير موجود" });
    return;
  }

  // Count unread branch messages across all of this owner's branches
  const branches = await db
    .select({ id: restaurantsTable.id })
    .from(restaurantsTable)
    .where(eq(restaurantsTable.ownerAccountId, owner.id));
  let unreadMessageCount = 0;
  if (branches.length > 0) {
    const branchIds = branches.map((b) => b.id);
    const [{ cnt }] = await db
      .select({ cnt: count() })
      .from(branchMessagesTable)
      .where(and(inArray(branchMessagesTable.restaurantId, branchIds), eq(branchMessagesTable.isRead, false)));
    unreadMessageCount = cnt;
  }

  res.json({
    id: owner.id,
    name: owner.name,
    email: owner.email,
    phone: owner.phone ?? null,
    isActive: owner.isActive,
    commercialRegNumber: owner.commercialRegNumber ?? null,
    vatNumber: owner.vatNumber ?? null,
    commercialRegFileUrl: owner.commercialRegFileUrl ?? null,
    createdAt: owner.createdAt instanceof Date ? owner.createdAt.toISOString() : owner.createdAt,
    unreadMessageCount,
    profileReview: await latestProfileReview(owner.id, owner.name),
  });
});

router.patch("/owner/profile", ownerSessionOnly, async (req, res): Promise<void> => {
  // Rate limit: 20 profile updates per minute per IP
  const ip = (req.headers["x-forwarded-for"] as string | undefined)?.split(",")[0].trim() ?? req.socket.remoteAddress ?? "unknown";
  if (!allowRequest(ipKey("owner-profile", ip), 20, 60_000)) {
    res.status(429).json({ error: "طلبات كثيرة. حاول لاحقاً." });
    return;
  }

  const body = UpdateOwnerProfileBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  if (!body.data.agreementAccepted) {
    res.status(400).json({ error: "يجب الموافقة على شروط اتفاقية التسجيل قبل إرسال التعديلات" });
    return;
  }
  await getCurrentRegistrationAgreement();
  const updates: Record<string, unknown> = {};
  if (body.data.name !== undefined) {
    const trimmedName = body.data.name.trim();
    if (!trimmedName) { res.status(400).json({ error: "اسم الشركة مطلوب" }); return; }
    if (trimmedName.length > 100) { res.status(400).json({ error: "اسم الشركة لا يتجاوز 100 حرف" }); return; }
    updates.name = trimmedName;
  }
  if (body.data.email !== undefined) {
    const trimmedEmail = body.data.email.trim().toLowerCase();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      res.status(400).json({ error: "البريد الإلكتروني غير صالح" }); return;
    }
    if (trimmedEmail.length > 254) { res.status(400).json({ error: "البريد الإلكتروني طويل جداً" }); return; }
    const [currentOwner] = await db
      .select({ email: ownerAccountsTable.email })
      .from(ownerAccountsTable)
      .where(eq(ownerAccountsTable.id, req.session.ownerAccountId!))
      .limit(1);
    if (!currentOwner) {
      res.status(401).json({ error: "حساب غير موجود" }); return;
    }
    if (trimmedEmail !== currentOwner.email) {
      res.status(400).json({ error: "لا يمكن تغيير البريد الإلكتروني من الملف الشخصي حاليًا. تواصل مع الدعم لتحديثه بشكل آمن." });
      return;
    }
    const [emailConflict] = await db
      .select({ id: ownerAccountsTable.id })
      .from(ownerAccountsTable)
      .where(and(eq(ownerAccountsTable.email, trimmedEmail), sql`${ownerAccountsTable.id} <> ${req.session.ownerAccountId!}`))
      .limit(1);
    if (emailConflict) { res.status(409).json({ error: "البريد الإلكتروني مسجّل مسبقاً لحساب آخر" }); return; }
    updates.email = trimmedEmail;
  }
  if (body.data.phone !== undefined) {
    const trimmedPhone = body.data.phone.trim().replace(/\s/g, "");
    if (trimmedPhone && !/^(05\d{8}|\+9665\d{8})$/.test(trimmedPhone)) {
      res.status(400).json({ error: "رقم الجوال غير صالح. أدخل رقماً سعودياً (05XXXXXXXX أو +9665XXXXXXXX)" }); return;
    }
    if (trimmedPhone) {
      const [phoneConflict] = await db
        .select({ id: ownerAccountsTable.id })
        .from(ownerAccountsTable)
        .where(and(eq(ownerAccountsTable.phone, trimmedPhone), sql`${ownerAccountsTable.id} <> ${req.session.ownerAccountId!}`))
        .limit(1);
      if (phoneConflict) { res.status(409).json({ error: "رقم الجوال مسجّل مسبقاً لحساب آخر" }); return; }
    }
    updates.phone = trimmedPhone || null;
  }
  if (body.data.vatNumber !== undefined) {
    const trimmedVat = body.data.vatNumber.trim();
    if (trimmedVat && !/^3\d{14}$/.test(trimmedVat)) {
      res.status(400).json({ error: "رقم ضريبة القيمة المضافة يجب أن يتكون من 15 رقماً ويبدأ بالرقم 3" }); return;
    }
    updates.vatNumber = trimmedVat || null;
  }
  if (body.data.commercialRegNumber !== undefined) {
    const trimmedCrn = body.data.commercialRegNumber.trim();
    if (trimmedCrn && !/^\d{10}$/.test(trimmedCrn)) {
      res.status(400).json({ error: "رقم السجل التجاري يجب أن يتكون من 10 أرقام" }); return;
    }
    if (trimmedCrn) {
      const [crConflict] = await db
        .select({ id: ownerAccountsTable.id })
        .from(ownerAccountsTable)
        .where(and(eq(ownerAccountsTable.commercialRegNumber, trimmedCrn), sql`${ownerAccountsTable.id} <> ${req.session.ownerAccountId!}`))
        .limit(1);
      if (crConflict) {
        res.status(409).json({ error: "رقم السجل التجاري مسجّل مسبقاً لحساب آخر" }); return;
      }
    }
    updates.commercialRegNumber = trimmedCrn || null;
  }
  if (body.data.commercialRegFileUrl !== undefined) {
    if (body.data.commercialRegFileUrl) {
      if (body.data.commercialRegFileUrl.length > 1000) {
        res.status(400).json({ error: "رابط ملف السجل التجاري طويل جداً" }); return;
      }
      if (!isManagedPrivateObjectPath(body.data.commercialRegFileUrl) && !isManagedPdfObjectPath(body.data.commercialRegFileUrl)) {
        res.status(400).json({ error: "يجب رفع ملف السجل التجاري عبر المنصة" }); return;
      }
      const [current] = await db.select({ file: ownerAccountsTable.commercialRegFileUrl, name: ownerAccountsTable.name })
        .from(ownerAccountsTable).where(eq(ownerAccountsTable.id, req.session.ownerAccountId!)).limit(1);
      const pending = current ? await latestProfileReview(req.session.ownerAccountId!, current.name) : undefined;
      const isExistingReference = body.data.commercialRegFileUrl === current?.file ||
        (pending?.status === "pending" && pending.changes.commercialRegFileUrl === body.data.commercialRegFileUrl);
      if (!isExistingReference && !hasStagedUploadCapability(
        body.data.commercialRegFileUrl, req.session.stagedCommercialRegisterObjectPaths,
      )) {
        res.status(403).json({ error: "ارفع ملف السجل التجاري من حسابك قبل إرساله للمراجعة." }); return;
      }
    }
    updates.commercialRegFileUrl = body.data.commercialRegFileUrl || null;
  }
  if (Object.keys(updates).length === 0) {
    res.status(400).json({ error: "لا توجد بيانات للتحديث" });
    return;
  }
  // Staging never changes login identity or approved public data. Lock the owner
  // to serialize submissions and keep exactly one pending request per account.
  type ProfileSubmission = {
    owner: typeof ownerAccountsTable.$inferSelect;
    review: ReturnType<typeof formatProfileReview> | undefined;
  } | { error: "agreement_changed" };
  let submission: ProfileSubmission;
  try {
    submission = await db.transaction(async (tx) => {
      const [owner] = await tx.select().from(ownerAccountsTable)
        .where(eq(ownerAccountsTable.id, req.session.ownerAccountId!)).for("update");
      if (!owner) throw new Error("Owner account missing");
      const changes: Record<string, string | null> = {};
      const previous: Record<string, string | null> = {};
      for (const [field, value] of Object.entries(updates)) {
        const old = owner[field as keyof typeof owner] ?? null;
        if (value !== old) {
          changes[field] = value as string | null;
          previous[field] = old as string | null;
        }
      }
      if (!Object.keys(changes).length) return { owner, review: undefined };

      const [agreement] = await tx.select({
        version: companySettingsTable.registrationAgreementVersion,
        text: companySettingsTable.registrationAgreementText,
      }).from(companySettingsTable)
        .orderBy(desc(companySettingsTable.updatedAt), desc(companySettingsTable.id))
        .limit(1)
        .for("update");
      if (!agreement || agreement.version !== body.data.agreementVersion) return { error: "agreement_changed" as const };
      await assertRegistrationAgreementVersionMapping(tx, agreement.version, agreement.text);

      // Preserve the old consent record while ensuring stale admin screens cannot
      // approve a resubmitted revision.
      await tx.execute(sql`
        UPDATE set_menu_owner_profile_reviews SET status='superseded'
        WHERE owner_id=${owner.id} AND status='pending'
      `);
      const result = await tx.execute(sql`
        INSERT INTO set_menu_owner_profile_reviews(
          owner_id, changes, previous, accepted_terms_version, accepted_terms_text, accepted_at
        )
        VALUES (
          ${owner.id}, ${JSON.stringify(changes)}::jsonb, ${JSON.stringify(previous)}::jsonb,
          ${agreement.version}, ${agreement.text}, now()
        )
        RETURNING id, owner_id, status, changes, previous, accepted_terms_version, accepted_terms_text, accepted_at, created_at
      `);
      return { owner, review: formatProfileReview(result.rows[0] as ProfileReviewRow, owner.name) };
    });
  } catch (err) {
    if (err instanceof RegistrationAgreementHistoryConflictError) {
      res.status(409).json({ error: "تعذر توثيق الموافقة: إصدار الشروط مرتبط بنص مختلف. يرجى التواصل مع الإدارة." });
      return;
    }
    throw err;
  }
  if ("error" in submission) {
    res.status(409).json({ error: "تم تحديث شروط الاتفاقية. أعد مراجعتها ووافق على الإصدار الحالي قبل الإرسال." });
    return;
  }
  const { owner: updated, review } = submission;
  await logAudit(req, "owner_profile_review_requested", {
    targetType: "owner", targetId: updated.id, targetName: updated.name,
    details: "طلب مراجعة تعديلات الحساب",
  }).catch((err) => req.log.warn({ err }, "Profile review saved; audit failed"));

  res.json({
    id: updated.id,
    name: updated.name,
    email: updated.email,
    phone: updated.phone ?? null,
    commercialRegNumber: updated.commercialRegNumber ?? null,
    vatNumber: updated.vatNumber ?? null,
    commercialRegFileUrl: updated.commercialRegFileUrl ?? null,
    isActive: updated.isActive,
    createdAt: updated.createdAt.toISOString(),
    unreadMessageCount: 0,
    profileReview: review ?? await latestProfileReview(updated.id, updated.name),
  });
});

router.get("/owner/branches", ownerSessionOnly, async (req, res): Promise<void> => {
  const brIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_branches_list", brIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const branches = await db
    .select({
      id: restaurantsTable.id,
      name: restaurantsTable.name,
      email: restaurantsTable.email,
      nameEn: restaurantsTable.nameEn,
      summaryEn: restaurantsTable.summaryEn,
      cuisineTypeEn: restaurantsTable.cuisineTypeEn,
      cityEn: restaurantsTable.cityEn,
      kind: restaurantsTable.kind,
      cityId: restaurantsTable.cityId,
      cityNameAr: citiesTable.nameAr,
      cityNameEn: citiesTable.nameEn,
      approvalStatus: restaurantsTable.approvalStatus,
      subscriptionStatus: restaurantsTable.subscriptionStatus,
      startDate: restaurantsTable.startDate,
      subscriptionEndsAt: restaurantsTable.subscriptionEndsAt,
      rating: restaurantsTable.rating,
      ratingCount: restaurantsTable.ratingCount,
      logoUrl: restaurantsTable.logoUrl,
      rejectionReason: restaurantsTable.rejectionReason,
      commercialRegImageUrl: restaurantsTable.commercialRegImageUrl,
      createdAt: restaurantsTable.createdAt,
      updatedAt: restaurantsTable.updatedAt,
      requiresReApproval: restaurantsTable.requiresReApproval,
      commercialRegNumber: restaurantsTable.commercialRegNumber,
      adminNotes: restaurantsTable.adminNotes,
    })
    .from(restaurantsTable)
    .leftJoin(citiesTable, eq(citiesTable.id, restaurantsTable.cityId))
    .where(and(eq(restaurantsTable.ownerAccountId, req.session.ownerAccountId!), isNull(restaurantsTable.deletedAt)))
    .orderBy(asc(restaurantsTable.id))
    .limit(10); // hard cap at 10 — per-owner branch cap is also 10

  // Attach pending invoice counts, unread message counts, and cover images per branch
  const branchIds = branches.map(b => b.id);
  const [pendingCounts, unreadMsgCounts, coverImgs] = branchIds.length > 0
    ? await Promise.all([
        db
          .select({ restaurantId: subscriptionInvoicesTable.restaurantId, cnt: count() })
          .from(subscriptionInvoicesTable)
          .where(and(
            inArray(subscriptionInvoicesTable.restaurantId, branchIds),
            eq(subscriptionInvoicesTable.status, "pending"),
          ))
          .groupBy(subscriptionInvoicesTable.restaurantId),
        db
          .select({ restaurantId: branchMessagesTable.restaurantId, cnt: count() })
          .from(branchMessagesTable)
          .where(and(
            inArray(branchMessagesTable.restaurantId, branchIds),
            eq(branchMessagesTable.isRead, false),
          ))
          .groupBy(branchMessagesTable.restaurantId),
        db
          .select({ restaurantId: restaurantImagesTable.restaurantId, url: restaurantImagesTable.url, sortOrder: restaurantImagesTable.sortOrder })
          .from(restaurantImagesTable)
          .where(and(inArray(restaurantImagesTable.restaurantId, branchIds), eq(restaurantImagesTable.imageType, "venue")))
          .orderBy(asc(restaurantImagesTable.sortOrder)),
      ])
    : [[], [], []];

  const pendingMap  = Object.fromEntries(pendingCounts.map(r => [r.restaurantId, Number(r.cnt)]));
  const unreadMap   = Object.fromEntries(unreadMsgCounts.map(r => [r.restaurantId, Number(r.cnt)]));
  const coverMap    = new Map<number, string>();
  for (const img of coverImgs) { if (!coverMap.has(img.restaurantId)) coverMap.set(img.restaurantId, img.url); }

  res.json(ListOwnerBranchesResponse.parse(branches.map(b => ({
    ...b,
    cityNameEn: b.cityEn?.trim() || b.cityNameEn,
    pendingInvoiceCount: pendingMap[b.id] ?? 0,
    unreadMessageCount: unreadMap[b.id] ?? 0,
    coverImageUrl: coverMap.get(b.id) ?? null,
  }))));
});

router.post("/owner/branches", ownerSessionOnly, async (req, res): Promise<void> => {
  const postBranchRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_post_branch", postBranchRlIp), 10, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const body = CreateOwnerBranchBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  // Enforce non-empty required fields with trim
  const setupError = validateBranchSetup(body.data as Record<string, unknown>);
  if (setupError) { res.status(400).json({ error: setupError }); return; }
  if ((body.data.logoUrl && !isAllowedImageUrl(body.data.logoUrl)) || body.data.imageUrls?.some((url) => !isAllowedImageUrl(url))) {
    res.status(400).json({ error: "رابط الشعار أو صور المكان غير صالح / Invalid image URL" }); return;
  }
  const branchName = body.data.name.trim();
  const translations = parseBranchTranslations(body.data);
  if (!translations.data) { res.status(400).json({ error: translations.error }); return; }
  if (!branchName) { res.status(400).json({ error: "اسم الفرع مطلوب" }); return; }
  if (branchName.length > 100) { res.status(400).json({ error: "اسم الفرع لا يتجاوز 100 حرف" }); return; }
  if (body.data.commercialRegImageUrl && body.data.commercialRegImageUrl.length > 1000) {
    res.status(400).json({ error: "رابط صورة السجل التجاري طويل جداً" }); return;
  }
  if (body.data.shopLicenseImageUrl && body.data.shopLicenseImageUrl.length > 1000) {
    res.status(400).json({ error: "رابط صورة رخصة المحل طويل جداً" }); return;
  }
  for (const value of [body.data.commercialRegImageUrl, body.data.shopLicenseImageUrl, body.data.agreementFileUrl]) {
    if (!value) continue;
    const documentError = await validateRegulatoryDocument(value, null, req.session.stagedCommercialRegisterObjectPaths, req.sessionID);
    if (documentError) { res.status(400).json({ error: documentError }); return; }
  }
  const branchPhone = body.data.phone?.trim().replace(/\s/g, "") ?? "";
  if (branchPhone && !/^(05\d{8}|\+9665\d{8})$/.test(branchPhone)) {
    res.status(400).json({ error: "رقم الجوال غير صالح. أدخل رقماً سعودياً (05XXXXXXXX أو +9665XXXXXXXX)" }); return;
  }
  if (branchPhone) {
    const [phoneConflictBranch] = await db.select({ id: restaurantsTable.id }).from(restaurantsTable)
      .where(and(eq(restaurantsTable.phone, branchPhone), isNull(restaurantsTable.deletedAt))).limit(1);
    if (phoneConflictBranch) { res.status(409).json({ error: "رقم الهاتف مستخدم من قِبَل منشأة أخرى" }); return; }
  }
  const branchCR = (body.data.commercialRegNumber ?? "").trim();
  if (branchCR && !/^\d{10}$/.test(branchCR)) {
    res.status(400).json({ error: "رقم السجل التجاري يجب أن يكون 10 أرقام" }); return;
  }
  const branchRegName = body.data.commercialRegName?.trim() ?? "";
  if (branchRegName.length > 100) {
    res.status(400).json({ error: "اسم السجل التجاري لا يتجاوز 100 حرف" }); return;
  }
  const branchGoogleMapsUrl = body.data.googleMapsUrl?.trim() ?? "";
  if (branchGoogleMapsUrl.length > 500) {
    res.status(400).json({ error: "رابط خرائط جوجل لا يتجاوز 500 حرف" }); return;
  }
  if (branchGoogleMapsUrl && !branchGoogleMapsUrl.startsWith("https://")) {
    res.status(400).json({ error: "رابط خرائط جوجل يجب أن يبدأ بـ https://" }); return;
  }
  const branchEmail = body.data.email ? body.data.email.trim().toLowerCase() : null;
  if (branchEmail) {
    if (branchEmail.length > 254) { res.status(400).json({ error: "البريد الإلكتروني لا يتجاوز 254 حرفاً" }); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(branchEmail)) { res.status(400).json({ error: "البريد الإلكتروني غير صالح" }); return; }
  }

  // Enforce per-owner branch cap (max 10 active branches)
  const [{ branchCount }] = await db
    .select({ branchCount: count() })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.ownerAccountId, req.session.ownerAccountId!), isNull(restaurantsTable.deletedAt)));
  if (branchCount >= 10) {
    res.status(400).json({ error: "لا يمكن إضافة أكثر من 10 فروع لحساب واحد" });
    return;
  }

  // Check branch CR number uniqueness (if provided)
  if (branchCR) {
    const [existingCR] = await db
      .select({ id: restaurantsTable.id })
      .from(restaurantsTable)
      .where(and(eq(restaurantsTable.commercialRegNumber, branchCR), isNull(restaurantsTable.deletedAt)))
      .limit(1);
    if (existingCR) {
      res.status(409).json({ error: "رقم السجل التجاري مسجّل مسبقاً لفرع آخر" }); return;
    }
  }

  // Check branch name uniqueness platform-wide (case-insensitive)
  const [existingName] = await db
    .select({ id: restaurantsTable.id })
    .from(restaurantsTable)
    .where(and(
      isNull(restaurantsTable.deletedAt),
      sql`LOWER(TRIM(${restaurantsTable.name})) = LOWER(TRIM(${body.data.name}))`,
    ))
    .limit(1);
  if (existingName) {
    res.status(409).json({ error: "هذا الاسم مستخدم من قِبل منشأة أخرى" }); return;
  }

  // Check branch email uniqueness (if provided)
  if (branchEmail) {
    const [existingEmail] = await db
      .select({ id: restaurantsTable.id })
      .from(restaurantsTable)
      .where(and(eq(restaurantsTable.email, branchEmail), isNull(restaurantsTable.deletedAt)))
      .limit(1);
    if (existingEmail) {
      res.status(409).json({ error: "البريد الإلكتروني مسجّل مسبقاً لفرع آخر" }); return;
    }
  }

  // Validate cityId exists and is active
  const [city] = await db.select({ id: citiesTable.id, isActive: citiesTable.isActive }).from(citiesTable).where(eq(citiesTable.id, body.data.cityId)).limit(1);
  if (!city) {
    res.status(400).json({ error: "المدينة المحددة غير موجودة" }); return;
  }
  if (city.isActive === false) {
    res.status(400).json({ error: "المدينة المحددة غير متاحة حالياً" }); return;
  }

  const kind = body.data.kind ?? "restaurant";
  const endsAt = (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString().slice(0, 10); })();

  // Wrap all inserts in a transaction to prevent partial branch creation
  const created = await db.transaction(async (tx) => {
    const [restaurant] = await tx
      .insert(restaurantsTable)
      .values({
        ownerAccountId: req.session.ownerAccountId!,
        cityId: body.data.cityId,
        kind,
        name: branchName,
        ...translations.data,
        logoUrl: body.data.logoUrl?.trim() || "",
        summary: body.data.summary?.trim() ?? "",
        cuisineType: body.data.cuisineType?.trim() || null,
        phone: branchPhone,
        googleMapsUrl: branchGoogleMapsUrl,
        commercialRegName: branchRegName || null,
        commercialRegNumber: branchCR || null,
        shopLicenseNumber: body.data.shopLicenseNumber.trim(),
        commercialRegImageUrl: body.data.commercialRegImageUrl ?? null,
        shopLicenseImageUrl: body.data.shopLicenseImageUrl ?? null,
        agreementFileUrl: body.data.agreementFileUrl?.trim() || null,
        email: branchEmail,
        passwordHash: null,
        approvalStatus: "draft",
        subscriptionStatus: "expired",
        subscriptionEndsAt: endsAt,
      })
      .returning();

    await tx.insert(restaurantAnalyticsTable).values({ restaurantId: restaurant.id });
    if (body.data.imageUrls?.length) await tx.insert(restaurantImagesTable).values(body.data.imageUrls.map((url, index) => ({
      restaurantId: restaurant.id, imageType: "venue", url, alt: branchName, sortOrder: index,
    })));

    const newBranchCurrency = (await subscriptionPlan()).currency;
    const slots = MEAL_TYPES_BY_KIND[kind] ?? MEAL_TYPES_BY_KIND.restaurant;
    await tx.insert(mealPackagesTable).values(
      slots.map((mealType) => ({
        restaurantId: restaurant.id,
        mealType,
        title: MEAL_LABELS[mealType] ?? mealType,
        imageUrl: "",
        price: 0,
        currencyCode: newBranchCurrency,
        shortDescription: "",
        isActive: false,
      }))
    );

    // Owner inbox notifications are sent by the approval workflow, not draft creation.
    await tx.execute(sql`
      INSERT INTO set_menu_owner_to_admin_messages (restaurant_id, subject, body, is_read)
      VALUES (
        ${restaurant.id},
        ${`🆕 تسجيل فرع جديد — ${restaurant.name}`},
        ${`قام مالك (${req.session.ownerAccountId ?? "غير معروف"}) بتسجيل منشأة/فرع جديد بعنوان «${restaurant.name}» (النوع: ${kind}). يرجى مراجعة الطلب واتخاذ القرار المناسب.`},
        false
      )
    `);

    await tx.insert(adminAuditLogTable).values({
      adminId: req.session.adminAccountId ?? null,
      adminName: req.session.adminName ?? "النظام",
      adminRole: req.session.adminRole ?? "system",
      actionType: "create_branch",
      targetType: "restaurant",
      targetId: restaurant.id,
      targetName: restaurant.name,
      details: `أنشأ المالك فرعاً جديداً — النوع: ${kind}`,
    });

    return restaurant;
  });

  req.session.stagedCommercialRegisterObjectPaths = (req.session.stagedCommercialRegisterObjectPaths ?? [])
    .filter((path) => path !== created.commercialRegImageUrl && path !== created.shopLicenseImageUrl && path !== created.agreementFileUrl);
  res.status(201).json({
    id: created.id,
    name: created.name,
    cityEn: created.cityEn,
    kind: created.kind,
    cityId: created.cityId,
    approvalStatus: created.approvalStatus,
    subscriptionStatus: created.subscriptionStatus,
    subscriptionEndsAt: created.subscriptionEndsAt,
    createdAt: created.createdAt instanceof Date ? created.createdAt.toISOString() : created.createdAt,
  });
});

/* ── Get single branch detail for the owner (includes sensitive fields) ── */
/* ── Owner: get menu items for a branch ── */
router.get("/owner/branches/:branchId/menu-items", ownerSessionOnly, async (req, res): Promise<void> => {
  const menuRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_branch_menu", menuRlIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const branchId = parseInt(String(req.params.branchId), 10);
  if (!Number.isInteger(branchId) || branchId <= 0) { res.status(400).json({ error: "معرّف الفرع غير صالح" }); return; }

  const [branch] = await db.select({ id: restaurantsTable.id, ownerAccountId: restaurantsTable.ownerAccountId, deletedAt: restaurantsTable.deletedAt })
    .from(restaurantsTable).where(eq(restaurantsTable.id, branchId)).limit(1);
  if (!branch || branch.deletedAt) { res.status(404).json({ error: "الفرع غير موجود" }); return; }
  if (branch.ownerAccountId !== req.session.ownerAccountId) { res.status(403).json({ error: "لا تملك صلاحية الاطلاع على هذا الفرع" }); return; }

  const category = typeof req.query.category === "string" ? req.query.category.trim() : null;
  const items = await db
    .select()
    .from(menuItemsTable)
    .where(and(
      eq(menuItemsTable.restaurantId, branchId),
      category ? eq(menuItemsTable.category, category) : undefined,
    ))
    .orderBy(asc(menuItemsTable.sortOrder))
    .limit(300);
  res.json(items);
});

router.get("/owner/branches/:branchId", ownerSessionOnly, async (req, res): Promise<void> => {
  const branchGetRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_branch_get", branchGetRlIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const branchId = parseInt(String(req.params.branchId), 10);
  if (isNaN(branchId)) { res.status(400).json({ error: "معرّف الفرع غير صالح" }); return; }

  const [branch] = await db
    .select({
      id: restaurantsTable.id,
      name: restaurantsTable.name,
      kind: restaurantsTable.kind,
      email: restaurantsTable.email,
      phone: restaurantsTable.phone,
      summary: restaurantsTable.summary,
      nameEn: restaurantsTable.nameEn,
      summaryEn: restaurantsTable.summaryEn,
      cuisineTypeEn: restaurantsTable.cuisineTypeEn,
      cityEn: restaurantsTable.cityEn,
      googleMapsUrl: restaurantsTable.googleMapsUrl,
      latitude: restaurantsTable.latitude,
      longitude: restaurantsTable.longitude,
      logoUrl: restaurantsTable.logoUrl,
      cityId: restaurantsTable.cityId,
      cityNameAr: citiesTable.nameAr,
      cityNameEn: citiesTable.nameEn,
      cuisineType: restaurantsTable.cuisineType,
      approvalStatus: restaurantsTable.approvalStatus,
      subscriptionStatus: restaurantsTable.subscriptionStatus,
      startDate: restaurantsTable.startDate,
      subscriptionEndsAt: restaurantsTable.subscriptionEndsAt,
      rating: restaurantsTable.rating,
      ratingCount: restaurantsTable.ratingCount,
      rejectionReason: restaurantsTable.rejectionReason,
      commercialRegImageUrl: restaurantsTable.commercialRegImageUrl,
      commercialRegNumber: restaurantsTable.commercialRegNumber,
      commercialRegName: restaurantsTable.commercialRegName,
        shopLicenseNumber: restaurantsTable.shopLicenseNumber,
      shopLicenseImageUrl: restaurantsTable.shopLicenseImageUrl,
      agreementFileUrl: restaurantsTable.agreementFileUrl,
      ownerAccountId: restaurantsTable.ownerAccountId,
      requiresReApproval: restaurantsTable.requiresReApproval,
      updatedAt: restaurantsTable.updatedAt,
    })
    .from(restaurantsTable)
    .leftJoin(citiesTable, eq(citiesTable.id, restaurantsTable.cityId))
    .where(and(eq(restaurantsTable.id, branchId), isNull(restaurantsTable.deletedAt)))
    .limit(1);

  if (!branch) { res.status(404).json({ error: "الفرع غير موجود" }); return; }
  if (branch.ownerAccountId !== req.session.ownerAccountId) { res.status(403).json({ error: "لا تملك صلاحية الاطلاع على هذا الفرع" }); return; }

  const [packages, venueImages, analyticsRows] = await Promise.all([
    db
      .select({ id: mealPackagesTable.id, mealType: mealPackagesTable.mealType, title: mealPackagesTable.title, imageUrl: mealPackagesTable.imageUrl, price: mealPackagesTable.price, currencyCode: mealPackagesTable.currencyCode, shortDescription: mealPackagesTable.shortDescription, isActive: mealPackagesTable.isActive })
      .from(mealPackagesTable)
      .where(eq(mealPackagesTable.restaurantId, branchId))
      .orderBy(mealPackagesTable.id),
    db
      .select({ id: restaurantImagesTable.id, url: restaurantImagesTable.url, alt: restaurantImagesTable.alt, sortOrder: restaurantImagesTable.sortOrder })
      .from(restaurantImagesTable)
      .where(eq(restaurantImagesTable.restaurantId, branchId))
      .orderBy(restaurantImagesTable.sortOrder),
    db
      .select({ visitClicks: restaurantAnalyticsTable.visitClicks, callClicks: restaurantAnalyticsTable.callClicks, locationClicks: restaurantAnalyticsTable.locationClicks, shareClicks: restaurantAnalyticsTable.shareClicks })
      .from(restaurantAnalyticsTable)
      .where(eq(restaurantAnalyticsTable.restaurantId, branchId))
      .limit(1),
  ]);

  const subEndsAtRaw = branch.subscriptionEndsAt as unknown;
  const subEndsAt = subEndsAtRaw instanceof Date
    ? subEndsAtRaw.toISOString().slice(0, 10)
    : typeof subEndsAtRaw === "string"
      ? (subEndsAtRaw.length > 10 ? subEndsAtRaw.slice(0, 10) : subEndsAtRaw)
      : subEndsAtRaw;
  res.json({
    ...branch,
    cityNameEn: branch.cityEn?.trim() || branch.cityNameEn,
    subscriptionEndsAt: subEndsAt,
    updatedAt: (branch.updatedAt as unknown) instanceof Date ? (branch.updatedAt as unknown as Date).toISOString() : branch.updatedAt,
    packages,
    venueGallery: venueImages,
    analytics: analyticsRows[0] ?? { visitClicks: 0, callClicks: 0, locationClicks: 0, shareClicks: 0 },
  });
});

// ── Update branch profile (name, summary, phone, googleMapsUrl, lat/lon, cuisineType) ──
router.patch("/owner/branches/:branchId", ownerSessionOnly, async (req, res): Promise<void> => {
  const branchPatchIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_branch_patch", branchPatchIp), 30, 60 * 1000)) {
    res.status(429).json({ error: "طلبات كثيرة جداً" }); return;
  }
  const branchId = parseInt(String(req.params.branchId), 10);
  if (isNaN(branchId)) { res.status(400).json({ error: "معرّف الفرع غير صالح" }); return; }

  const [branch] = await db
    .select({
      id: restaurantsTable.id,
      ownerAccountId: restaurantsTable.ownerAccountId,
      name: restaurantsTable.name,
      nameEn: restaurantsTable.nameEn,
      cuisineTypeEn: restaurantsTable.cuisineTypeEn,
      cityEn: restaurantsTable.cityEn,
      kind: restaurantsTable.kind,
      approvalStatus: restaurantsTable.approvalStatus,
      cityId: restaurantsTable.cityId,
      phone: restaurantsTable.phone,
      googleMapsUrl: restaurantsTable.googleMapsUrl,
      latitude: restaurantsTable.latitude,
      longitude: restaurantsTable.longitude,
      cuisineType: restaurantsTable.cuisineType,
      logoUrl: restaurantsTable.logoUrl,
      commercialRegNumber: restaurantsTable.commercialRegNumber,
      commercialRegName: restaurantsTable.commercialRegName,
        shopLicenseNumber: restaurantsTable.shopLicenseNumber,
      email: restaurantsTable.email,
      commercialRegImageUrl: restaurantsTable.commercialRegImageUrl,
      shopLicenseImageUrl: restaurantsTable.shopLicenseImageUrl,
      agreementFileUrl: restaurantsTable.agreementFileUrl,
    })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, branchId), isNull(restaurantsTable.deletedAt)))
    .orderBy(asc(restaurantsTable.id))
    .limit(1);
  if (!branch) { res.status(404).json({ error: "الفرع غير موجود" }); return; }
  if (branch.ownerAccountId !== req.session.ownerAccountId) { res.status(403).json({ error: "لا تملك صلاحية تعديل هذا الفرع" }); return; }

  const { name, kind, summary, phone, email: branchEmail, googleMapsUrl, latitude, longitude, cuisineType, logoUrl, cityId, commercialRegImageUrl, shopLicenseImageUrl, commercialRegNumber: newCRNumber, shopLicenseNumber: newShopLicenseNumber } = req.body as Record<string, unknown>;
  const emptyFields = REQUIRED_BRANCH_TEXT_FIELDS.filter((field) =>
    field in req.body && (typeof req.body[field] !== "string" || !req.body[field].trim()));
  if (emptyFields.length) {
    res.status(400).json({ error: `لا يمكن إفراغ الحقول الإلزامية / Required fields cannot be empty: ${emptyFields.join(", ")}` }); return;
  }
  const updates: Partial<typeof restaurantsTable.$inferInsert> = {};
  const translations = parseBranchTranslations(req.body as Record<string, unknown>);
  if (!translations.data) { res.status(400).json({ error: translations.error }); return; }
  Object.assign(updates, translations.data);
  // Track whether significant fields that require re-approval were changed
  let requiresReApproval = false;
  if (
    (translations.data.nameEn !== undefined && translations.data.nameEn !== branch.nameEn)
    || (translations.data.cuisineTypeEn !== undefined && translations.data.cuisineTypeEn !== branch.cuisineTypeEn)
  ) requiresReApproval = true;

  if (typeof name === "string") {
    const trimmedName = name.trim();
    if (!trimmedName) { res.status(400).json({ error: "اسم الفرع لا يمكن أن يكون فارغاً" }); return; }
    if (trimmedName.length > 100) { res.status(400).json({ error: "اسم الفرع لا يتجاوز 100 حرف" }); return; }
    if (trimmedName !== branch.name) {
      // Enforce case-insensitive uniqueness across all active restaurants platform-wide (excluding self)
      const [nameDup] = await db
        .select({ id: restaurantsTable.id })
        .from(restaurantsTable)
        .where(and(
          isNull(restaurantsTable.deletedAt),
          sql`LOWER(TRIM(${restaurantsTable.name})) = LOWER(TRIM(${trimmedName}))`,
          sql`${restaurantsTable.id} != ${branchId}`,
        ))
        .limit(1);
      if (nameDup) { res.status(409).json({ error: "هذا الاسم مستخدم من قِبل منشأة أخرى" }); return; }
      updates.name = trimmedName;
      requiresReApproval = true; // Name (brand identity) change requires re-approval
    }
  }
  if (typeof kind === "string" && (kind === "restaurant" || kind === "cafe") && kind !== branch.kind) {
    updates.kind = kind;
    requiresReApproval = true; // Kind change affects listing category
  }
  if (cityId !== undefined) {
    const cid = typeof cityId === "number" ? cityId : Number(cityId);
    if (!Number.isInteger(cid) || cid <= 0) { res.status(400).json({ error: "معرّف المدينة غير صالح" }); return; }
    const [city] = await db.select({ id: citiesTable.id, isActive: citiesTable.isActive }).from(citiesTable).where(eq(citiesTable.id, cid)).limit(1);
    if (!city) { res.status(400).json({ error: "المدينة المختارة غير موجودة" }); return; }
    if (!city.isActive) { res.status(400).json({ error: "المدينة المختارة غير متاحة حالياً" }); return; }
    if (cid !== branch.cityId) {
      updates.cityId = cid;
      requiresReApproval = true;
    }
  }
  if (branchEmail !== undefined && typeof branchEmail !== "string" && branchEmail !== null) {
    res.status(400).json({ error: "البريد الإلكتروني غير صالح" }); return;
  }
  if (branchEmail === null || (typeof branchEmail === "string" && !branchEmail.trim())) {
    updates.email = null;
    if (branch.email) requiresReApproval = true;
  }
  if (typeof branchEmail === "string" && branchEmail.trim()) {
    const normalizedEmail = branchEmail.trim().toLowerCase();
    if (normalizedEmail.length > 254) { res.status(400).json({ error: "البريد الإلكتروني لا يتجاوز 254 حرفاً" }); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) { res.status(400).json({ error: "البريد الإلكتروني غير صالح" }); return; }
    // Check uniqueness across all restaurants except this one
    const [emailConflict] = await db
      .select({ id: restaurantsTable.id })
      .from(restaurantsTable)
      .where(and(eq(restaurantsTable.email, normalizedEmail), sql`${restaurantsTable.id} != ${branchId}`, isNull(restaurantsTable.deletedAt)))
      .limit(1);
    if (emailConflict) { res.status(409).json({ error: "هذا البريد الإلكتروني مستخدم من قِبل منشأة أخرى" }); return; }
    if (normalizedEmail !== (branch.email ?? "").toLowerCase()) {
      updates.email = normalizedEmail;
      requiresReApproval = true;
    }
  }
  if (typeof summary === "string") updates.summary = summary.trim().slice(0, 500);
  if (typeof phone === "string" && phone.trim()) {
    if (!/^(?:\+9665|05)\d{8}$/.test(phone.trim())) { res.status(400).json({ error: "رقم الهاتف غير صالح" }); return; }
    if (phone.trim() !== branch.phone) {
      // Enforce phone uniqueness across all non-deleted restaurants
      const [phoneConflict] = await db
        .select({ id: restaurantsTable.id })
        .from(restaurantsTable)
        .where(and(eq(restaurantsTable.phone, phone.trim()), isNull(restaurantsTable.deletedAt), ne(restaurantsTable.id, branchId)))
        .limit(1);
      if (phoneConflict) { res.status(409).json({ error: "رقم الهاتف مستخدم من قِبَل منشأة أخرى" }); return; }
      updates.phone = phone.trim();
      requiresReApproval = true;
    }
  }
  if (typeof googleMapsUrl === "string" && googleMapsUrl.trim()) {
    if (!googleMapsUrl.trim().startsWith("https://")) { res.status(400).json({ error: "رابط الخريطة يجب أن يبدأ بـ https://" }); return; }
    if (googleMapsUrl.trim().length > 500) { res.status(400).json({ error: "رابط الخريطة لا يتجاوز 500 حرف" }); return; }
    if (googleMapsUrl.trim() !== branch.googleMapsUrl) {
      updates.googleMapsUrl = googleMapsUrl.trim();
      requiresReApproval = true;
    }
  }
  if (latitude !== undefined) {
    if (typeof latitude === "string" && !latitude.trim()) {
      // empty string → clear the coordinate
      if (branch.latitude !== null) { updates.latitude = null; requiresReApproval = true; }
    } else {
      const lat = typeof latitude === "number" ? latitude : parseFloat(String(latitude));
      if (!Number.isFinite(lat) || lat < -90 || lat > 90) { res.status(400).json({ error: "خط العرض يجب أن يكون بين -90 و 90" }); return; }
      const latStr = String(lat);
      if (latStr !== branch.latitude) { updates.latitude = latStr; requiresReApproval = true; }
    }
  }
  if (longitude !== undefined) {
    if (typeof longitude === "string" && !longitude.trim()) {
      if (branch.longitude !== null) { updates.longitude = null; requiresReApproval = true; }
    } else {
      const lon = typeof longitude === "number" ? longitude : parseFloat(String(longitude));
      if (!Number.isFinite(lon) || lon < -180 || lon > 180) { res.status(400).json({ error: "خط الطول يجب أن يكون بين -180 و 180" }); return; }
      const lonStr = String(lon);
      if (lonStr !== branch.longitude) { updates.longitude = lonStr; requiresReApproval = true; }
    }
  }
  if (typeof cuisineType === "string") {
    const trimmedCuisine = cuisineType.trim() || null;
    if (trimmedCuisine && trimmedCuisine.length > 100) {
      res.status(400).json({ error: "نوع المطبخ لا يتجاوز 100 حرف" }); return;
    }
    if (trimmedCuisine !== branch.cuisineType) {
      updates.cuisineType = trimmedCuisine;
      requiresReApproval = true;
    }
  }
  if (typeof logoUrl === "string") {
    if (logoUrl.trim().length > 1000) { res.status(400).json({ error: "رابط الشعار لا يتجاوز 1000 حرف" }); return; }
    if (logoUrl.trim() && !isAllowedImageUrl(logoUrl.trim())) { res.status(400).json({ error: "رابط الشعار غير صالح" }); return; }
    if (logoUrl.trim() !== (branch.logoUrl ?? "")) {
      updates.logoUrl = logoUrl.trim();
      requiresReApproval = true; // Logo (brand identity) change requires re-approval
    }
  }
  if (typeof commercialRegImageUrl === "string") {
    if (commercialRegImageUrl.trim().length > 1000) { res.status(400).json({ error: "رابط صورة السجل التجاري لا يتجاوز 1000 حرف" }); return; }
    const documentError = await validateRegulatoryDocument(commercialRegImageUrl, branch.commercialRegImageUrl, req.session.stagedCommercialRegisterObjectPaths, req.sessionID);
    if (documentError) { res.status(400).json({ error: documentError }); return; }
    if (commercialRegImageUrl.trim() !== (branch.commercialRegImageUrl ?? "")) {
      updates.commercialRegImageUrl = commercialRegImageUrl.trim() || null;
      requiresReApproval = true;
    }
  }
  if (typeof shopLicenseImageUrl === "string") {
    if (shopLicenseImageUrl.trim().length > 1000) { res.status(400).json({ error: "رابط صورة رخصة المحل لا يتجاوز 1000 حرف" }); return; }
    const documentError = await validateRegulatoryDocument(shopLicenseImageUrl, branch.shopLicenseImageUrl, req.session.stagedCommercialRegisterObjectPaths, req.sessionID);
    if (documentError) { res.status(400).json({ error: documentError }); return; }
    if (shopLicenseImageUrl.trim() !== (branch.shopLicenseImageUrl ?? "")) {
      updates.shopLicenseImageUrl = shopLicenseImageUrl.trim() || null;
      requiresReApproval = true;
    }
  }
  if (typeof newCRNumber === "string" && newCRNumber.trim()) {
    const crTrim = newCRNumber.trim();
    if (!/^\d{10}$/.test(crTrim)) { res.status(400).json({ error: "رقم السجل التجاري يجب أن يكون 10 أرقام" }); return; }
    // Only flag for re-approval if value actually changed
    if (crTrim !== (branch.commercialRegNumber ?? "")) {
      // Uniqueness check against other branches
      const [dupCR] = await db
        .select({ id: restaurantsTable.id })
        .from(restaurantsTable)
        .where(and(eq(restaurantsTable.commercialRegNumber, crTrim), isNull(restaurantsTable.deletedAt), sql`${restaurantsTable.id} <> ${branchId}`))
        .limit(1);
      if (dupCR) { res.status(409).json({ error: "رقم السجل التجاري مسجّل مسبقاً لفرع آخر" }); return; }
      updates.commercialRegNumber = crTrim;
      requiresReApproval = true;
    }
  }
  if (typeof newShopLicenseNumber === "string") {
    const licenseNumber = newShopLicenseNumber.trim();
    if (!licenseNumber || licenseNumber.length > 50) {
      res.status(400).json({ error: "رقم رخصة المحل مطلوب ولا يتجاوز 50 حرفاً / Shop license number is required and must be 50 characters or fewer" }); return;
    }
    if (licenseNumber !== (branch.shopLicenseNumber ?? "")) {
      updates.shopLicenseNumber = licenseNumber;
      requiresReApproval = true;
    }
  }

  if (req.body.agreementFileUrl !== undefined) {
    const value = req.body.agreementFileUrl;
    if (typeof value !== "string" || !isManagedPdfObjectPath(value) || value.length > 1000) {
      res.status(400).json({ error: "ملف الاتفاقية PDF مطلوب / Agreement PDF is required" }); return;
    }
    const documentError = await validateRegulatoryDocument(value, branch.agreementFileUrl, req.session.stagedCommercialRegisterObjectPaths, req.sessionID);
    if (documentError) { res.status(400).json({ error: documentError }); return; }
    updates.agreementFileUrl = value;
    if (value !== branch.agreementFileUrl) requiresReApproval = true;
  }
  if (req.body.commercialRegName !== undefined) {
    if (typeof req.body.commercialRegName !== "string" || !req.body.commercialRegName.trim() || req.body.commercialRegName.trim().length > 100) {
      res.status(400).json({ error: "اسم السجل التجاري مطلوب ولا يتجاوز 100 حرف / Commercial registration name is required (max 100)" }); return;
    }
    updates.commercialRegName = req.body.commercialRegName.trim();
    if (updates.commercialRegName !== branch.commercialRegName) requiresReApproval = true;
  }
  const [storedSettings] = await db.select().from(restaurantsTable).where(eq(restaurantsTable.id, branchId)).limit(1);
  const storedGallery = await db.select({ url: restaurantImagesTable.url }).from(restaurantImagesTable)
    .where(and(eq(restaurantImagesTable.restaurantId, branchId), eq(restaurantImagesTable.imageType, "venue")));
  const incomingImages = req.body.imageUrls as unknown;
  if (incomingImages !== undefined && (!Array.isArray(incomingImages) || incomingImages.length > 20 ||
    incomingImages.some((url: unknown) => typeof url !== "string" || url.length > 1000 || !isAllowedImageUrl(url)))) {
    res.status(400).json({ error: "صور المكان غير صالحة / Invalid venue images" }); return;
  }
  const setupError = validateBranchSetup({
    ...storedSettings, ...updates, imageUrls: incomingImages ?? storedGallery.map((image) => image.url),
  });
  if (setupError) { res.status(400).json({ error: setupError }); return; }

  if (Object.keys(updates).length === 0 && incomingImages === undefined) {
    res.json({
      id: storedSettings.id, name: storedSettings.name, kind: storedSettings.kind, cityId: storedSettings.cityId,
      logoUrl: storedSettings.logoUrl, approvalStatus: storedSettings.approvalStatus,
      subscriptionStatus: storedSettings.subscriptionStatus, subscriptionEndsAt: storedSettings.subscriptionEndsAt,
      rejectionReason: storedSettings.rejectionReason, commercialRegImageUrl: storedSettings.commercialRegImageUrl,
    });
    return;
  }

  // When significant fields change, flag for re-approval. When no re-approval fields changed, preserve the existing flag.
  if (requiresReApproval) {
    updates.requiresReApproval = true;
    // Only move back to pending if currently approved or hidden
    if (branch.approvalStatus === "approved" || branch.approvalStatus === "hidden") {
      updates.approvalStatus = "pending";
    }
  }

  const { updated, endedForReview } = await db.transaction(async (tx) => {
    let [saved] = await tx.update(restaurantsTable).set({ ...updates, updatedAt: new Date() })
      .where(eq(restaurantsTable.id, branchId)).returning();
    let endedForReview = false;
    if (updates.approvalStatus === "pending" && saved.subscriptionStatus === "active") {
      const [standard] = await tx.select({ id: billingSessionsTable.id }).from(billingSessionsTable)
        .where(and(eq(billingSessionsTable.branchId, branchId), eq(billingSessionsTable.pricingKind, "standard"), isNull(billingSessionsTable.stoppedOn)));
      if (standard) {
        const today = businessDate();
        await closeBillingSessions(tx, branchId, today);
        [saved] = await tx.update(restaurantsTable).set({ subscriptionStatus: "expired", subscriptionEndsAt: today })
          .where(eq(restaurantsTable.id, branchId)).returning();
        endedForReview = true;
      }
    }
    if (Array.isArray(incomingImages)) {
      await tx.delete(restaurantImagesTable).where(and(eq(restaurantImagesTable.restaurantId, branchId), eq(restaurantImagesTable.imageType, "venue")));
      await tx.insert(restaurantImagesTable).values(incomingImages.map((url, index) => ({
        restaurantId: branchId, imageType: "venue", url: url as string, alt: saved.name, sortOrder: index,
      })));
    }
    return { updated: saved, endedForReview };
  });

  req.session.stagedCommercialRegisterObjectPaths = (req.session.stagedCommercialRegisterObjectPaths ?? [])
    .filter((path) => path !== updated.commercialRegImageUrl && path !== updated.shopLicenseImageUrl && path !== updated.agreementFileUrl);
  // Only notify once per 5 minutes for profile updates (avoid spam)
  const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);
  // Throttle: skip generic update notification if one was already sent in the last 5 minutes.
  // Re-approval notifications always fire (never throttled) so the owner is clearly informed.
  const needsThrottleCheck = !requiresReApproval || updates.approvalStatus !== "pending";
  const [recentMsg] = needsThrottleCheck ? await db
    .select({ id: branchMessagesTable.id })
    .from(branchMessagesTable)
    .where(and(
      eq(branchMessagesTable.restaurantId, branchId),
      eq(branchMessagesTable.subject, "✅ تم تحديث بيانات الفرع"),
      sql`${branchMessagesTable.createdAt} >= ${fiveMinAgo.toISOString()}::timestamptz`,
    ))
    .limit(1) : [];

  const messageSubject = requiresReApproval && updates.approvalStatus === "pending"
    ? "🔄 تم إعادة طلب اعتماد الفرع"
    : "✅ تم تحديث بيانات الفرع";
  const messageBody = (requiresReApproval && updates.approvalStatus === "pending"
    ? `تم حفظ تعديلاتك على منشأتك «${branch.name}».\n\nنظراً لتغيير الاسم أو المدينة، أُعيدت المنشأة إلى قائمة المراجعة. سيظهر فرعك للزوار بعد موافقة الإدارة، وقد يستغرق ذلك بضعة أيام.`
    : `تم حفظ التعديلات على بيانات منشأتك «${branch.name}» بنجاح.`) +
      (endedForReview ? "\n\nأُوقف الاشتراك العادي لمنع تراكم الرسوم أثناء المراجعة. يمكنك إعادة تفعيله بعد الاعتماد." : "");

  const notificationTasks: Promise<unknown>[] = [
    logAudit(req, "update_branch_profile", {
      targetType: "restaurant",
      targetId: branchId,
      targetName: branch.name,
      details: `تحديث ملف الفرع — الحقول: ${Object.keys(updates).join(", ")}`,
    }),
  ];

  // Production message tables may predate the optional updated_at column.
  // Insert only shared columns so saving the branch does not fail after the
  // restaurant update has already succeeded.
  if (!recentMsg) {
    notificationTasks.push(db.execute(sql`
      INSERT INTO set_menu_branch_messages (restaurant_id, subject, body, is_read)
      VALUES (${branchId}, ${messageSubject}, ${messageBody}, false)
    `));
  }

  // Notify admin when significant fields trigger re-approval (all cases, not just approved→pending).
  if (requiresReApproval) {
    notificationTasks.push(db.execute(sql`
      INSERT INTO set_menu_owner_to_admin_messages (restaurant_id, subject, body, is_read)
      VALUES (
        ${branchId},
        ${`🔄 طلب إعادة مراجعة — ${branch.name}`},
        ${`قام مالك المنشأة «${branch.name}» بتحديث بيانات جوهرية (مثل المدينة أو نوع المنشأة أو معلومات التواصل) وتحتاج إلى إعادة الموافقة.\n\nيرجى مراجعة الملف واتخاذ الإجراء المناسب.`},
        false
      )
    `));
  }

  await Promise.all(notificationTasks.map((task) => task.catch((err) => req.log.warn({ err }, "Branch saved; notification failed"))));

  res.json({
    id: updated.id,
    name: updated.name,
    kind: updated.kind,
    cityId: updated.cityId,
    logoUrl: updated.logoUrl ?? null,
    approvalStatus: updated.approvalStatus,
    subscriptionStatus: updated.subscriptionStatus,
    subscriptionEndsAt: (updated.subscriptionEndsAt as unknown) instanceof Date ? (updated.subscriptionEndsAt as unknown as Date).toISOString() : updated.subscriptionEndsAt,
    rejectionReason: updated.rejectionReason ?? null,
    commercialRegImageUrl: updated.commercialRegImageUrl ?? null,
  });
});

// ── Owner soft-delete a pending branch (before admin approval) ──
router.delete("/owner/branches/:branchId", ownerSessionOnly, async (req, res): Promise<void> => {
  const delBranchRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_delete_branch", delBranchRlIp), 10, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const branchId = parseInt(String(req.params.branchId), 10);
  if (isNaN(branchId)) { res.status(400).json({ error: "معرّف الفرع غير صالح" }); return; }

  const [branch] = await db
    .select({ id: restaurantsTable.id, ownerAccountId: restaurantsTable.ownerAccountId, name: restaurantsTable.name, approvalStatus: restaurantsTable.approvalStatus })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, branchId), isNull(restaurantsTable.deletedAt)))
    .limit(1);
  if (!branch) { res.status(404).json({ error: "الفرع غير موجود" }); return; }
  if (branch.ownerAccountId !== req.session.ownerAccountId) { res.status(403).json({ error: "لا تملك صلاحية حذف هذا الفرع" }); return; }
  // Archive atomically: keep paid invoices/history, stop public visibility and future activity.
  await db.transaction(async (tx) => {
    await tx.update(restaurantsTable).set({ deletedAt: new Date(), subscriptionStatus: "inactive" }).where(eq(restaurantsTable.id, branchId));
    await tx.update(subscriptionInvoicesTable).set({ status: "cancelled" })
      .where(and(eq(subscriptionInvoicesTable.restaurantId, branchId), eq(subscriptionInvoicesTable.status, "pending")));
    await tx.update(adInvoicesTable).set({ status: "cancelled" })
      .where(and(eq(adInvoicesTable.restaurantId, branchId), eq(adInvoicesTable.status, "pending")));
    await tx.update(adsTable).set({ isActive: false, status: "deleted" }).where(eq(adsTable.restaurantId, branchId));
    await tx.update(billingSessionsTable).set({ stoppedOn: businessDate() })
      .where(and(eq(billingSessionsTable.branchId, branchId), isNull(billingSessionsTable.stoppedOn)));
  });

  await logAudit(req, "owner_delete_branch", {
      targetType: "restaurant",
      targetId: branchId,
      targetName: branch.name,
      details: "أرشفة الفرع بطلب المالك مع الاحتفاظ بالسجل المالي",
    }).catch((err) => req.log.warn({ err }, "Branch archived; audit failed"));

  res.json({ ok: true });
});

// ── Branch analytics (daily — last 30 days) ──
router.get("/owner/branches/:branchId/analytics", ownerSessionOnly, async (req, res): Promise<void> => {
  const analyRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_branch_analytics", analyRlIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const branchId = parseInt(String(req.params.branchId), 10);
  if (isNaN(branchId)) { res.status(400).json({ error: "معرّف الفرع غير صالح" }); return; }

  const [branch] = await db
    .select({ id: restaurantsTable.id, ownerAccountId: restaurantsTable.ownerAccountId })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, branchId), isNull(restaurantsTable.deletedAt)))
    .limit(1);
  if (!branch) { res.status(404).json({ error: "الفرع غير موجود" }); return; }
  if (branch.ownerAccountId !== req.session.ownerAccountId) { res.status(403).json({ error: "لا تملك صلاحية الاطلاع على هذه البيانات" }); return; }

  // Support optional date range; default last 30 days
  const isValidDateStr = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
  const rawFrom = typeof req.query.from === "string" ? req.query.from.trim() : "";
  const rawTo   = typeof req.query.to   === "string" ? req.query.to.trim()   : "";
  if (rawFrom && !isValidDateStr(rawFrom)) { res.status(400).json({ error: "from يجب أن يكون بصيغة YYYY-MM-DD" }); return; }
  if (rawTo   && !isValidDateStr(rawTo))   { res.status(400).json({ error: "to يجب أن يكون بصيغة YYYY-MM-DD" });   return; }
  if (rawFrom && rawTo && rawFrom > rawTo) { res.status(400).json({ error: "تاريخ البداية يجب أن يكون قبل تاريخ النهاية" }); return; }
  // Cap the date range at 366 days to prevent excessively large queries
  if (rawFrom && rawTo) {
    const diffMs = Date.parse(rawTo) - Date.parse(rawFrom);
    if (diffMs > 366 * 24 * 60 * 60 * 1000) {
      res.status(400).json({ error: "نطاق التاريخ لا يتجاوز 366 يوماً" }); return;
    }
  }
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const fromDate = rawFrom || thirtyDaysAgo.toISOString().slice(0, 10);

  const [lifetime, dailyRows] = await Promise.all([
    db.select({ visitClicks: restaurantAnalyticsTable.visitClicks, callClicks: restaurantAnalyticsTable.callClicks, locationClicks: restaurantAnalyticsTable.locationClicks, shareClicks: restaurantAnalyticsTable.shareClicks })
      .from(restaurantAnalyticsTable).where(eq(restaurantAnalyticsTable.restaurantId, branchId)).limit(1),
    db.select({ day: restaurantAnalyticsDailyTable.day, visitClicks: restaurantAnalyticsDailyTable.visitClicks, callClicks: restaurantAnalyticsDailyTable.callClicks, locationClicks: restaurantAnalyticsDailyTable.locationClicks, shareClicks: restaurantAnalyticsDailyTable.shareClicks })
      .from(restaurantAnalyticsDailyTable)
      .where(and(
        eq(restaurantAnalyticsDailyTable.restaurantId, branchId),
        gte(restaurantAnalyticsDailyTable.day, fromDate),
        ...(rawTo ? [lte(restaurantAnalyticsDailyTable.day, rawTo)] : []),
      ))
      .orderBy(restaurantAnalyticsDailyTable.day),
  ]);

  const todayStr = new Date().toISOString().slice(0, 10);
  res.json({
    from: fromDate,
    to: rawTo || todayStr,
    lifetime: lifetime[0] ?? { visitClicks: 0, callClicks: 0, locationClicks: 0, shareClicks: 0 },
    daily: dailyRows.map((r) => ({ day: typeof r.day === "string" ? r.day : (r.day as Date).toISOString().slice(0, 10), visitClicks: r.visitClicks, callClicks: r.callClicks, locationClicks: r.locationClicks, shareClicks: r.shareClicks })),
  });
});

router.post("/owner/branches/:branchId/request-approval", ownerSessionOnly, async (req, res): Promise<void> => {
  const reqApprRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_request_approval", reqApprRlIp), 10, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const branchId = parseInt(String(req.params.branchId), 10);
  if (isNaN(branchId)) {
    res.status(400).json({ error: "معرّف الفرع غير صالح" });
    return;
  }
  const [branch] = await db
    .select()
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, branchId), isNull(restaurantsTable.deletedAt)))
    .limit(1);
  if (!branch) {
    res.status(404).json({ error: "الفرع غير موجود" });
    return;
  }
  if (branch.ownerAccountId !== req.session.ownerAccountId) {
    res.status(403).json({ error: "لا تملك صلاحية إدارة هذا الفرع" });
    return;
  }
  if (branch.approvalStatus === "pending") {
    res.status(400).json({ error: "طلب الاعتماد قيد المراجعة بالفعل. يرجى الانتظار حتى يتم البت في الطلب الحالي." });
    return;
  }
  if (branch.approvalStatus !== "draft" && branch.approvalStatus !== "rejected") {
    res.status(400).json({ error: "لا يمكن إرسال طلب الاعتماد في الحالة الحالية" });
    return;
  }

  // Rate-limit: allow at most 1 approval request per 10 minutes per branch
  const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000);
  const [recentApprovalReq] = await db
    .select({ id: adminAuditLogTable.id })
    .from(adminAuditLogTable)
    .where(and(
      eq(adminAuditLogTable.actionType, "owner_request_approval"),
      eq(adminAuditLogTable.targetId, branchId),
      sql`${adminAuditLogTable.createdAt} >= ${tenMinAgo.toISOString()}::timestamptz`,
    ))
    .limit(1);
  if (recentApprovalReq) {
    res.status(429).json({ error: "يمكنك إرسال طلب اعتماد واحد كل 10 دقائق لنفس الفرع" });
    return;
  }

  // ── Completeness checks ──
  const missingFields: string[] = [];
  if (!branch.logoUrl)        missingFields.push("الشعار");
  if (!branch.cuisineType)    missingFields.push("نوع المطبخ");
  if (!branch.phone)          missingFields.push("رقم التواصل");
  if (!branch.googleMapsUrl)  missingFields.push("رابط خرائط جوجل");

  const [{ venuePhotoCount }] = await db
    .select({ venuePhotoCount: count() })
    .from(restaurantImagesTable)
    .where(and(eq(restaurantImagesTable.restaurantId, branchId), eq(restaurantImagesTable.imageType, "venue")));
  if (venuePhotoCount < 3) missingFields.push("3 صور للمكان على الأقل");

  // At least one active meal package
  const [{ activePkgCount }] = await db
    .select({ activePkgCount: count() })
    .from(mealPackagesTable)
    .where(and(eq(mealPackagesTable.restaurantId, branchId), eq(mealPackagesTable.isActive, true)));
  if (activePkgCount === 0) missingFields.push("باكيج واحد نشط على الأقل");

  if (missingFields.length > 0) {
    res.status(400).json({ error: `يرجى إكمال البيانات التالية قبل الإرسال: ${missingFields.join(" • ")}` });
    return;
  }

  const [updated] = await db
    .update(restaurantsTable)
    .set({ approvalStatus: "pending", requiresReApproval: false })
    .where(eq(restaurantsTable.id, branchId))
    .returning();

  await Promise.all([
    logAudit(req, "owner_request_approval", {
      targetType: "restaurant",
      targetId: branchId,
      targetName: branch.name,
      details: "طلب المالك اعتماد الفرع",
    }),
    // Production may not have the optional updated_at column yet.
    // Use only columns shared by the current and legacy schemas.
    db.execute(sql`
      INSERT INTO set_menu_owner_to_admin_messages (restaurant_id, subject, body, is_read)
      VALUES (
        ${branchId},
        ${`📋 طلب اعتماد جديد — ${branch.name}`},
        ${`قدّمت المنشأة «${branch.name}» طلب اعتماد لنشرها على المنصة.\n\nيرجى مراجعة البيانات والاعتماد أو الرفض من لوحة التحكم.`},
        false
      )
    `),
  ]);

  res.json({
    id: updated.id,
    name: updated.name,
    kind: updated.kind,
    cityId: updated.cityId,
    approvalStatus: updated.approvalStatus,
    subscriptionStatus: updated.subscriptionStatus,
    subscriptionEndsAt: updated.subscriptionEndsAt,
  });
});

router.patch("/owner/branches/:branchId/subscription", ownerSessionOnly, async (req, res): Promise<void> => {
  const subPatchRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_branch_sub_patch", subPatchRlIp), 15, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const branchId = Number(req.params.branchId);
  if (!Number.isSafeInteger(branchId) || branchId < 1) {
    res.status(400).json({ error: "معرّف الفرع غير صالح" });
    return;
  }
  const body = UpdateOwnBranchSubscriptionBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  if (!req.session.ownerAccountId) { res.status(403).json({ error: "Owner session required" }); return; }
  if (["pricingKind", "free", "dailyRateUsd", "dailyRate", "currency", "taxInclusive"].some(key => Object.hasOwn(req.body, key))) {
    res.status(403).json({ error: "التفعيل المجاني متاح للإدارة العليا فقط / Free activation requires Super Admin" }); return;
  }
  if (body.data.action === "extend" && (body.data.acceptedDailyRate === undefined || !body.data.acceptedCurrency)) {
    res.status(409).json({ error: "Confirm the current rate and currency", code: "RATE_CONFIRMATION_REQUIRED" }); return;
  }
  try {
    const updated = await updateUsageSubscription(branchId, req.session.ownerAccountId, body.data.action, body.data.billingMode, body.data.days,
      (tx, branch, details) => logAudit(req, body.data.action === "extend" ? "owner_subscription_extend_request" : "owner_subscription_stop", {
        targetType: "restaurant", targetId: branchId, targetName: branch.name, details,
      }, tx), body.data.acceptedDailyRate, body.data.acceptedCurrency);
    res.json({
      id: updated.id, name: updated.name, kind: updated.kind, cityId: updated.cityId,
      approvalStatus: updated.approvalStatus, subscriptionStatus: updated.subscriptionStatus,
      subscriptionEndsAt: updated.subscriptionEndsAt,
    });
  } catch (error) {
    if (error instanceof BillingError) { res.status(error.status).json({ error: error.message }); return; }
    throw error;
  }
});

router.get("/owner/branches/:branchId/ads", ownerSessionOnly, async (req, res): Promise<void> => {
  const brAdsRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_branch_ads", brAdsRlIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const branchId = parseInt(String(req.params.branchId), 10);
  if (isNaN(branchId)) { res.status(400).json({ error: "معرّف الفرع غير صالح" }); return; }

  const [branch] = await db
    .select({ id: restaurantsTable.id, ownerAccountId: restaurantsTable.ownerAccountId })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, branchId), isNull(restaurantsTable.deletedAt)))
    .limit(1);
  if (!branch || branch.ownerAccountId !== req.session.ownerAccountId) {
    res.status(403).json({ error: "لا تملك صلاحية الوصول لهذا الفرع" }); return;
  }

  const status = typeof req.query.status === "string" ? req.query.status : "all";
  const limit  = Math.min(200, Math.max(1, parseInt(String(req.query.limit  ?? "50"), 10)));
  const offset = Math.max(0, parseInt(String(req.query.offset ?? "0"), 10));

  const today = businessDate();
  const whereClause = and(ne(adsTable.status, "deleted"), status === "all"
    ? eq(adsTable.restaurantId, branchId)
    : and(eq(adsTable.restaurantId, branchId), eq(ownerAdStatusSql(today), status)));

  const ads = await db
    .select()
    .from(adsTable)
    .where(whereClause)
    .orderBy(desc(adsTable.id))
    .limit(limit)
    .offset(offset);

  const toIsoSafe = (v: unknown) => v instanceof Date ? v.toISOString() : (v ? String(v) : null);
  res.json(ads.map(a => ({
    ...withOwnerAdStatus(a, today),
    startDate: toIsoSafe(a.startDate),
    endDate:   toIsoSafe(a.endDate),
    createdAt: toIsoSafe(a.createdAt),
  })));
});

router.post("/owner/branches/:branchId/ads", ownerSessionOnly, async (req, res): Promise<void> => {
  const branchAdsPostRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_branch_ads_post", branchAdsPostRlIp), 10, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const branchId = parseInt(String(req.params.branchId), 10);
  if (isNaN(branchId)) {
    res.status(400).json({ error: "معرّف الفرع غير صالح" });
    return;
  }
  const body = CreateOwnerAdBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  // Business-rule validation
  const placement = body.data.placement ?? "page";
  const isPriority = placement === "priority";
  const trimTitle = isPriority ? "إعلان الظهور الأول" : (body.data.title ?? "").trim();
  const trimDesc  = isPriority ? "" : (body.data.description ?? "").trim();
  const titleEn = isPriority ? "Top listing ad" : (body.data.titleEn?.trim() || null);
  const descriptionEn = isPriority ? null : (body.data.descriptionEn?.trim() || null);
  const resolvedImageUrl = isPriority ? "" : (body.data.imageUrl ?? "").trim();
  if (!isPriority) {
    if (!trimTitle) {
      res.status(400).json({ error: "عنوان الإعلان مطلوب" }); return;
    }
    if (trimTitle.length > 100) {
      res.status(400).json({ error: "عنوان الإعلان لا يتجاوز 100 حرف" }); return;
    }
    if (trimDesc.length > 300) {
      res.status(400).json({ error: "وصف الإعلان لا يتجاوز 300 حرف" }); return;
    }
    if (!resolvedImageUrl) {
      res.status(400).json({ error: "صورة الإعلان مطلوبة" }); return;
    }
    if (resolvedImageUrl.length > 1000) {
      res.status(400).json({ error: "رابط صورة الإعلان طويل جداً" }); return;
    }
    if (!isAllowedImageUrl(resolvedImageUrl)) {
      res.status(400).json({ error: "رابط صورة الإعلان غير صالح" }); return;
    }
  }
  const startDay = body.data.startDate.toISOString().slice(0, 10);
  const endDay = body.data.endDate.toISOString().slice(0, 10);
  if (endDay < startDay) {
    res.status(400).json({ error: "تاريخ انتهاء الإعلان يجب أن يكون بعد تاريخ البداية" }); return;
  }
  if (startDay < businessDate()) {
    res.status(400).json({ error: "تاريخ بداية الإعلان لا يمكن أن يكون في الماضي" }); return;
  }

  const [branch] = await db
    .select()
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, branchId), isNull(restaurantsTable.deletedAt)))
    .limit(1);
  if (!branch) {
    res.status(404).json({ error: "الفرع غير موجود" });
    return;
  }
  if (branch.ownerAccountId !== req.session.ownerAccountId) {
    res.status(403).json({ error: "لا تملك صلاحية إدارة هذا الفرع" });
    return;
  }

  const today = businessDate();

  // Enforce max total active/pending ads per branch (cap at 10; exclude ended/deleted history)
  const [{ totalAdCount }] = await db
    .select({ totalAdCount: count() })
    .from(adsTable)
    .where(and(
      eq(adsTable.restaurantId, branchId),
      sql`${adsTable.status} NOT IN ('deleted', 'ended')`,
      gte(adsTable.endDate, today),
    ));
  if (totalAdCount >= 10) {
    res.status(400).json({ error: "لا يمكن إضافة أكثر من 10 إعلانات نشطة أو معلّقة لكل فرع" });
    return;
  }

  // Rate-limit: max 5 active/pending ad creation requests per branch per 24 hours (exclude ended/deleted ads)
  const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [{ recentAdCount }] = await db
    .select({ recentAdCount: count() })
    .from(adsTable)
    .where(and(
      eq(adsTable.restaurantId, branchId),
      sql`${adsTable.status} NOT IN ('deleted', 'ended')`,
      gte(adsTable.endDate, today),
      sql`${adsTable.createdAt} >= ${oneDayAgo.toISOString()}::timestamptz`,
    ));
  if (recentAdCount >= 5) {
    res.status(429).json({ error: "تجاوزت الحد المسموح به لإنشاء الإعلانات (5 إعلانات كل 24 ساعة)" });
    return;
  }

  const requestedSlot = placement === "map" ? null : parsePreferredSlot((req.body as Record<string, unknown>)?.preferredSlot, placement);
  const parsedSlides = placement === "map"
    ? parseMapAdMediaSlides((req.body as Record<string, unknown>)?.mediaSlides, isAllowedImageUrl)
    : { slides: null };
  if (parsedSlides.error) {
    res.status(400).json({ error: parsedSlides.error });
    return;
  }
  const pricingConfig = await getAdPricingConfig();
  const estimated = calculateAdEstimatedPrice(pricingConfig, placement, startDay, endDay, requestedSlot);

  const ad = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(adsTable)
      .values({
        restaurantId: branch.id,
        cityId: branch.cityId,
        kind: branch.kind,
        placement,
        preferredSlot: requestedSlot,
        mediaSlides: parsedSlides.slides,
        imageUrl: resolvedImageUrl,
        title: trimTitle,
        titleEn,
        description: trimDesc,
        descriptionEn,
        startDate: startDay,
        endDate: endDay,
        price: estimated.total,
        currency: "SAR",
        status: "paused",
        isActive: false,
      })
      .returning();

    const notificationSubject = `طلب إعلان جديد — ${branch.name}`;
    const notificationBody = `قدّم المنشأة «${branch.name}» طلب نشر إعلان جديد بعنوان: ${trimTitle}.\n\nيرجى مراجعة الإعلانات المعلّقة لاتخاذ الإجراء المناسب.`;

    // Production may still use the legacy message table without updated_at.
    // Keep the ad and its admin notification atomic, using only shared columns.
    await tx.execute(sql`
      INSERT INTO set_menu_owner_to_admin_messages (restaurant_id, subject, body, is_read)
      VALUES (${branch.id}, ${notificationSubject}, ${notificationBody}, false)
    `);

    return created;
  });

  try {
    await logAudit(req, "owner_create_ad", {
      targetType: "restaurant",
      targetId: branch.id,
      targetName: branch.name,
      details: `طلب إعلان جديد: ${trimTitle}`,
    });
  } catch (error) {
    req.log.error({ err: error, adId: ad.id, restaurantId: branch.id }, "Ad created but audit logging failed");
  }

  res.status(201).json(UpdateAdResponse.parse(ad));
});

/* ── Update an owner ad (title, description, imageUrl, dates) ── */

router.patch("/owner/ads/:adId", ownerSessionOnly, async (req, res): Promise<void> => {
  const ownerAdPatchRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_ads_patch", ownerAdPatchRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const adId = parseInt(String(req.params.adId), 10);
  if (isNaN(adId)) { res.status(400).json({ error: "معرّف الإعلان غير صالح" }); return; }

  const [ad] = await db
    .select({ id: adsTable.id, restaurantId: adsTable.restaurantId, status: adsTable.status, startDate: adsTable.startDate, endDate: adsTable.endDate })
    .from(adsTable).where(eq(adsTable.id, adId)).limit(1);
  if (!ad) { res.status(404).json({ error: "الإعلان غير موجود" }); return; }

  // Verify ownership via the ad's restaurant
  const [branch] = await db
    .select({ ownerAccountId: restaurantsTable.ownerAccountId, name: restaurantsTable.name })
    .from(restaurantsTable).where(and(eq(restaurantsTable.id, ad.restaurantId), isNull(restaurantsTable.deletedAt))).limit(1);
  if (!branch || branch.ownerAccountId !== req.session.ownerAccountId) { res.status(403).json({ error: "لا تملك صلاحية إدارة هذا الإعلان" }); return; }

  if (ad.status === "deleted") { res.status(404).json({ error: "الإعلان غير موجود" }); return; }

  const validatedAd = UpdateOwnerAdBody.safeParse(req.body);
  if (!validatedAd.success) { res.status(400).json({ error: validatedAd.error.message }); return; }
  const { title, description, imageUrl, startDate, endDate, isActive } = validatedAd.data;
  const updates: Partial<typeof adsTable.$inferInsert> = {};
  for (const [field, max] of [["titleEn", 100], ["descriptionEn", 300]] as const) {
    if (!(field in req.body)) continue;
    const value: unknown = req.body[field];
    if (value !== null && (typeof value !== "string" || value.length > max)) {
      res.status(400).json({ error: `${field}: maximum ${max} characters` }); return;
    }
    updates[field] = typeof value === "string" ? value.trim() || null : null;
  }
  if (isActive !== undefined && typeof isActive !== "boolean") {
    res.status(400).json({ error: "حالة الإعلان غير صالحة" }); return;
  }
  if (typeof title === "string") {
    const t = title.trim();
    if (!t) { res.status(400).json({ error: "عنوان الإعلان لا يمكن أن يكون فارغاً" }); return; }
    if (t.length > 100) { res.status(400).json({ error: "عنوان الإعلان لا يتجاوز 100 حرف" }); return; }
    updates.title = t;
  }
  if (description !== undefined) {
    if (description && description.trim().length > 300) { res.status(400).json({ error: "وصف الإعلان لا يتجاوز 300 حرف" }); return; }
    updates.description = description?.trim() || "";
  }
  if (typeof imageUrl === "string") {
    if (imageUrl.trim().length > 1000) { res.status(400).json({ error: "رابط صورة الإعلان طويل جداً" }); return; }
    if (imageUrl.trim() && !isAllowedImageUrl(imageUrl.trim())) { res.status(400).json({ error: "رابط صورة الإعلان غير صالح" }); return; }
    updates.imageUrl = imageUrl.trim() || undefined;
  }
  const today = businessDate();
  const effectiveStatus = ownerAdStatusAt(ad, today);
  const startDay = startDate?.toISOString().slice(0, 10);
  const endDay = endDate?.toISOString().slice(0, 10);
  if ((startDay && (typeof req.body.startDate !== "string" || req.body.startDate.slice(0, 10) !== startDay))
    || (endDay && (typeof req.body.endDate !== "string" || req.body.endDate.slice(0, 10) !== endDay))) {
    res.status(400).json({ error: "تواريخ الإعلان غير صالحة / Invalid ad dates." }); return;
  }
  if (effectiveStatus === "ended" && (!startDay || !endDay || startDay < today || endDay < startDay)) {
    res.status(409).json({ error: "انتهت مدة الإعلان. احفظ تاريخ بداية ونهاية جديدين لإرساله للمراجعة. / This ad has expired. Save a valid new date range to submit it for review." }); return;
  }
  if (startDay || endDay) {
    const effectiveEnd = endDay ?? ad.endDate;
    if (effectiveEnd < (startDay ?? ad.startDate) || effectiveEnd < today) {
      res.status(400).json({ error: "تاريخ النهاية يجب أن يكون اليوم أو لاحقًا وألا يسبق تاريخ البداية" }); return;
    }
    if (startDay && startDay < today) { res.status(400).json({ error: "تاريخ البداية لا يمكن أن يكون في الماضي" }); return; }
    if (startDay) updates.startDate = startDay;
    if (endDay) updates.endDate = endDay;
  }

  const contentChanged = Object.keys(updates).length > 0;
  if (!contentChanged && typeof isActive === "boolean") {
    if (!["active", "paused"].includes(effectiveStatus)) {
      res.status(409).json({ error: "لا يمكن تنشيط إعلان لم تعتمده الإدارة أو انتهت مدته." }); return;
    }
    updates.isActive = isActive;
    updates.status = isActive ? "active" : "paused";
  } else if (contentChanged) {
    updates.status = "pending";
    updates.isActive = false;
  } else {
    res.status(400).json({ error: "لا يوجد بيانات للتحديث" }); return;
  }

  // Re-check the active-ad cap if dates are being changed (an update could push a draft into an active window)
  if (startDate !== undefined || endDate !== undefined) {
    const [{ activeCount }] = await db
      .select({ activeCount: count() })
      .from(adsTable)
      .where(and(
        eq(adsTable.restaurantId, ad.restaurantId),
        eq(adsTable.status, "active"),
        gte(adsTable.endDate, today),
        sql`${adsTable.id} != ${adId}`,
      ));
    if (activeCount >= 10) {
      res.status(409).json({ error: "وصل عدد الإعلانات النشطة للحد الأقصى (10 إعلانات). يرجى إنهاء أحد الإعلانات أولاً." });
      return;
    }
  }

  const ownerActorId = `owner:${req.session.ownerAccountId ?? "unknown"}`;
  const result = await db.transaction(async tx => {
    const [current] = await tx.select().from(adsTable).where(eq(adsTable.id, adId)).for("update");
    if (!current || current.status !== ad.status || current.startDate !== ad.startDate || current.endDate !== ad.endDate) return { error: "تم تغيير الإعلان. حدّث القائمة وحاول مجدداً." };
    if (updates.isActive === true) {
      if ((current.approvedStartDate && current.approvedStartDate !== current.startDate) || (current.approvedEndDate && current.approvedEndDate !== current.endDate)) {
        return { error: "الفترة الجديدة تتطلب اعتماد الإدارة وفاتورة جديدة" };
      }
      const [settled] = await tx.select({ id: adInvoicesTable.id }).from(adInvoicesTable)
        .where(and(eq(adInvoicesTable.adId, adId), eq(adInvoicesTable.status, "paid"))).limit(1);
      if (!settled) return { error: "يتطلب الإعلان اعتماد الإدارة وإصدار فاتورته أولاً" };
      const bookingResult = await bookAdSlotsForRange(tx, {
        adId: current.id,
        restaurantId: current.restaurantId,
        cityId: current.cityId,
        kind: current.kind,
        placement: current.placement,
        startDate: current.startDate,
        endDate: current.endDate,
        actorId: ownerActorId,
        preferredSlot: parsePreferredSlot(current.preferredSlot, current.placement),
      });
      if (bookingResult.error) return { error: bookingResult.error };
    } else if (updates.isActive === false || updates.status === "paused" || updates.status === "pending") {
      await cancelAdBookingsAndRebalance(tx, {
        adId: current.id,
        actorId: ownerActorId,
        reason: updates.status === "pending" ? "تعديل الإعلان وإعادته للمراجعة من المالك" : "إيقاف الإعلان من المالك",
      });
    }
    const [updated] = await tx.update(adsTable).set(updates).where(eq(adsTable.id, adId)).returning();
    if (updates.status === "pending") {
      const isRenewal = effectiveStatus === "ended";
      const notificationSubject = isRenewal
        ? `طلب إعادة تشغيل إعلان — ${branch.name}`
        : `طلب مراجعة تعديل إعلان — ${branch.name}`;
      const notificationBody = isRenewal
        ? `قدّمت المنشأة «${branch.name}» طلب إعادة تشغيل الإعلان «${updated.title}» للفترة من ${updated.startDate} إلى ${updated.endDate}.\n\nيرجى مراجعة الإعلانات المعلّقة لاتخاذ الإجراء المناسب.`
        : `عدّلت المنشأة «${branch.name}» الإعلان «${updated.title}» وأُعيد للمراجعة للفترة من ${updated.startDate} إلى ${updated.endDate}.\n\nيرجى مراجعة الإعلانات المعلّقة لاتخاذ الإجراء المناسب.`;
      // Keep the ad update and admin inbox alert atomic using legacy-compatible shared columns.
      await tx.execute(sql`
        INSERT INTO set_menu_owner_to_admin_messages (restaurant_id, subject, body, is_read)
        VALUES (${ad.restaurantId}, ${notificationSubject}, ${notificationBody}, false)
      `);
    }
    return { updated };
  });
  const updated = result.updated;
  if (!updated) { res.status(409).json({ error: result.error }); return; }
  await logAudit(req, "owner_update_ad", {
    targetType: "restaurant",
    targetId: ad.restaurantId,
    targetName: branch.name,
    details: effectiveStatus === "ended" ? `طلب إعادة تشغيل إعلان #${adId}` : `تعديل إعلان #${adId}`,
  }).catch((err) => req.log.warn({ err }, "Ad updated; audit failed"));
  res.json(UpdateAdResponse.parse(updated));
});

/* ── Delete an owner ad ── */

router.delete("/owner/ads/:adId", ownerSessionOnly, async (req, res): Promise<void> => {
  const delOwnerAdRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_ads_delete", delOwnerAdRlIp), 10, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const adId = parseInt(String(req.params.adId), 10);
  if (isNaN(adId)) { res.status(400).json({ error: "معرّف الإعلان غير صالح" }); return; }

  const [ad] = await db
    .select({ id: adsTable.id, status: adsTable.status, restaurantId: adsTable.restaurantId })
    .from(adsTable)
    .where(eq(adsTable.id, adId))
    .limit(1);

  if (!ad || ad.status === "deleted") { res.status(404).json({ error: "الإعلان غير موجود" }); return; }

  // Verify ownership via the ad's restaurant
  const [branch] = await db
    .select({ ownerAccountId: restaurantsTable.ownerAccountId })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, ad.restaurantId), isNull(restaurantsTable.deletedAt)))
    .limit(1);

  if (!branch || branch.ownerAccountId !== req.session.ownerAccountId) {
    res.status(403).json({ error: "لا تملك صلاحية إدارة هذا الإعلان" }); return;
  }

  // Soft deletion removes the ad from all public/owner views while retaining
  // financial history and foreign keys. Never rewrite paid invoices.
  const ownerDelActorId = `owner:${req.session.ownerAccountId ?? "unknown"}`;
  await db.transaction(async (tx) => {
    await cancelAdBookingsAndRebalance(tx, {
      adId,
      actorId: ownerDelActorId,
      reason: "حذف الإعلان من المالك",
    });
    await tx.update(adInvoicesTable).set({ status: "cancelled" })
      .where(and(eq(adInvoicesTable.adId, adId), eq(adInvoicesTable.status, "pending")));
    await tx.update(adsTable).set({ status: "deleted", isActive: false }).where(eq(adsTable.id, adId));
  });
  res.json({ ok: true });
});

/* ── Owner Ads list ── */

router.get("/owner/ads", ownerSessionOnly, async (req, res): Promise<void> => {
  const ownerAdsRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_ads_list", ownerAdsRlIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const filterBranchId = req.query.restaurantId ? parseInt(String(req.query.restaurantId), 10) : null;
  if (filterBranchId !== null && isNaN(filterBranchId)) {
    res.status(400).json({ error: "restaurantId غير صالح" }); return;
  }
  const filterStatus = typeof req.query.status === "string" && req.query.status.trim() ? req.query.status.trim() : null;
  const validAdStatuses = ["active", "paused", "pending", "ended", "all"];
  if (filterStatus && !validAdStatuses.includes(filterStatus)) {
    res.status(400).json({ error: "status غير صالح" }); return;
  }

  const branches = await db
    .select({ id: restaurantsTable.id })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.ownerAccountId, req.session.ownerAccountId!), isNull(restaurantsTable.deletedAt)));

  if (branches.length === 0) {
    res.setHeader("X-Total-Count", "0");
    res.json([]);
    return;
  }
  const branchIds = branches.map((b) => b.id);

  const rawLimit  = Number(req.query.limit  ?? 50);
  const rawOffset = Number(req.query.offset ?? 0);
  const adLimit  = Number.isFinite(rawLimit)  && rawLimit  > 0 ? Math.min(rawLimit, 200) : 50;
  const adOffset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;

  // Security: if caller provides a restaurantId, verify it belongs to this owner
  if (filterBranchId !== null && !branchIds.includes(filterBranchId)) {
    res.status(403).json({ error: "لا تملك صلاحية الاطلاع على هذا الفرع" }); return;
  }

  const isValidOwnerAdsDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
  const rawOwnerAdsDateFrom = typeof req.query.dateFrom === "string" ? req.query.dateFrom.trim() : "";
  const rawOwnerAdsDateTo   = typeof req.query.dateTo   === "string" ? req.query.dateTo.trim()   : "";
  if (rawOwnerAdsDateFrom && !isValidOwnerAdsDate(rawOwnerAdsDateFrom)) { res.status(400).json({ error: "dateFrom يجب أن يكون بصيغة YYYY-MM-DD" }); return; }
  if (rawOwnerAdsDateTo   && !isValidOwnerAdsDate(rawOwnerAdsDateTo))   { res.status(400).json({ error: "dateTo يجب أن يكون بصيغة YYYY-MM-DD" });   return; }

  const idsToQuery = filterBranchId !== null ? [filterBranchId] : branchIds;

  const today = businessDate();
  const filterStatusAll = filterStatus === "all";
  const ownerAdBaseConditions = [
    inArray(adsTable.restaurantId, idsToQuery),
    ne(adsTable.status, "deleted"),
    ...(filterStatus && !filterStatusAll ? [eq(ownerAdStatusSql(today), filterStatus)] : []),
  ];
  if (rawOwnerAdsDateFrom) ownerAdBaseConditions.push(sql`${adsTable.startDate}::date >= ${rawOwnerAdsDateFrom}::date`);
  if (rawOwnerAdsDateTo)   ownerAdBaseConditions.push(sql`${adsTable.startDate}::date <= ${rawOwnerAdsDateTo}::date`);

  const [ads, [{ total: adTotal }]] = await Promise.all([
    db
      .select({
        id: adsTable.id,
        restaurantId: adsTable.restaurantId,
        restaurantName: restaurantsTable.name,
        restaurantNameEn: restaurantsTable.nameEn,
        placement: adsTable.placement,
        preferredSlot: adsTable.preferredSlot,
        title: adsTable.title,
        titleEn: adsTable.titleEn,
        description: adsTable.description,
        descriptionEn: adsTable.descriptionEn,
        imageUrl: adsTable.imageUrl,
        mediaSlides: adsTable.mediaSlides,
        cityId: adsTable.cityId,
        cityNameAr: citiesTable.nameAr,
        kind: adsTable.kind,
        status: adsTable.status,
        isActive: adsTable.isActive,
        startDate: adsTable.startDate,
        endDate: adsTable.endDate,
        price: adsTable.price,
        currency: adsTable.currency,
        createdAt: adsTable.createdAt,
        invoiceStatus: adInvoicesTable.status,
        invoiceId: adInvoicesTable.id,
      })
      .from(adsTable)
      .innerJoin(restaurantsTable, eq(restaurantsTable.id, adsTable.restaurantId))
      .leftJoin(citiesTable, eq(citiesTable.id, adsTable.cityId))
      .leftJoin(adInvoicesTable, eq(adInvoicesTable.adId, adsTable.id))
      .where(and(...ownerAdBaseConditions))
      .orderBy(desc(adsTable.createdAt))
      .limit(adLimit)
      .offset(adOffset),
    db
      .select({ total: sql<number>`count(distinct ${adsTable.id})` })
      .from(adsTable)
      .leftJoin(adInvoicesTable, eq(adInvoicesTable.adId, adsTable.id))
      .where(and(...ownerAdBaseConditions)),
  ]);

  const ownerSlotSummaries = await getAdSlotSummaries(ads.map((a) => a.id), today);

  res.setHeader("X-Total-Count", String(adTotal));
  res.json(ads.map((a) => ({
    ...withOwnerAdStatus(a, today),
    invoiceStatus: a.invoiceStatus ?? null,
    invoiceId: a.invoiceId ?? null,
    slotSummary: ownerSlotSummaries[a.id] ?? null,
    startDate: (a.startDate as unknown) instanceof Date ? (a.startDate as unknown as Date).toISOString() : a.startDate,
    endDate:   (a.endDate   as unknown) instanceof Date ? (a.endDate   as unknown as Date).toISOString() : a.endDate,
    createdAt: (a.createdAt as unknown) instanceof Date ? (a.createdAt as unknown as Date).toISOString() : a.createdAt,
  })));
});

/* ── Messages ── */

// Preserve legacy receipt messages without showing them (or counting them)
// while a branch is still awaiting approval. Other correspondence stays visible.
const visibleOwnerInboxMessage = sql`(
  ${branchMessagesTable.subject} NOT IN (${"🎉 تم استلام طلب تسجيل منشأتك"}, ${"🎉 تم استلام طلب تسجيلك بنجاح"})
  OR EXISTS (
    SELECT 1 FROM set_menu_restaurants receipt_branch
    WHERE receipt_branch.id = ${branchMessagesTable.restaurantId}
      AND receipt_branch.approval_status = 'approved'
  )
)`;

router.get("/owner/messages", ownerSessionOnly, async (req, res): Promise<void> => {
  const msgRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_messages_list", msgRlIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const rawLimit  = Number(req.query.limit  ?? 50);
  const rawOffset = Number(req.query.offset ?? 0);
  const limit  = Number.isFinite(rawLimit)  && rawLimit  > 0 ? Math.min(rawLimit, 200) : 50;
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;

  // Include soft-deleted branches so messages (like deletion confirmations) remain visible
  const branches = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name })
    .from(restaurantsTable)
    .where(eq(restaurantsTable.ownerAccountId, req.session.ownerAccountId!));

  if (branches.length === 0) {
    res.setHeader("X-Total-Count", "0");
    res.json([]);
    return;
  }
  const branchIds = branches.map((b) => b.id);

  // Optional filter: narrow messages to a specific branch the owner owns
  const rawMsgBranchId = req.query.restaurantId ? String(req.query.restaurantId).trim() : null;
  const msgBranchIdFilter = rawMsgBranchId ? (/^\d+$/.test(rawMsgBranchId) ? parseInt(rawMsgBranchId, 10) : null) : null;
  if (rawMsgBranchId && (msgBranchIdFilter === null || msgBranchIdFilter <= 0 || !branchIds.includes(msgBranchIdFilter))) {
    res.status(400).json({ error: "restaurantId غير صالح أو لا ينتمي لحسابك" }); return;
  }
  const rawSearch = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const escapedSearch = rawSearch ? rawSearch.replace(/[%_\\]/g, "\\$&") : "";
  const filterIsRead = req.query.isRead === "true" ? true : req.query.isRead === "false" ? false : null;
  const msgBaseCondition = msgBranchIdFilter
    ? eq(branchMessagesTable.restaurantId, msgBranchIdFilter)
    : inArray(branchMessagesTable.restaurantId, branchIds);
  const extraConditions = [visibleOwnerInboxMessage];
  if (escapedSearch) extraConditions.push(sql`(${branchMessagesTable.subject} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${branchMessagesTable.body} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\')`);
  if (filterIsRead !== null) extraConditions.push(eq(branchMessagesTable.isRead, filterIsRead));
  const msgWhereClause = extraConditions.length > 0
    ? and(msgBaseCondition, ...extraConditions)
    : msgBaseCondition;

  const [messages, [{ total }]] = await Promise.all([
    db
      .select({
        id: branchMessagesTable.id,
        restaurantId: branchMessagesTable.restaurantId,
        restaurantName: restaurantsTable.name,
        subject: branchMessagesTable.subject,
        body: branchMessagesTable.body,
        isRead: branchMessagesTable.isRead,
        createdAt: branchMessagesTable.createdAt,
      })
      .from(branchMessagesTable)
      .innerJoin(restaurantsTable, eq(restaurantsTable.id, branchMessagesTable.restaurantId))
      .where(msgWhereClause)
      .orderBy(desc(branchMessagesTable.createdAt))
      .limit(limit)
      .offset(offset),
    db
      .select({ total: count() })
      .from(branchMessagesTable)
      .where(msgWhereClause),
  ]);

  res.setHeader("X-Total-Count", String(total));
  res.json(messages);
});

router.get("/owner/sent-messages", ownerSessionOnly, async (req, res): Promise<void> => {
  const sentMsgRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_sent_messages", sentMsgRlIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const rawLimit  = Number(req.query.limit  ?? 50);
  const rawOffset = Number(req.query.offset ?? 0);
  const limit  = Number.isFinite(rawLimit)  && rawLimit  > 0 ? Math.min(rawLimit, 200) : 50;
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;

  // Include soft-deleted branches so sent messages remain accessible
  const branches = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name })
    .from(restaurantsTable)
    .where(eq(restaurantsTable.ownerAccountId, req.session.ownerAccountId!));

  if (branches.length === 0) {
    res.setHeader("X-Total-Count", "0");
    res.json([]);
    return;
  }
  const branchIds = branches.map((b) => b.id);

  const rawSentSearch = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const escapedSentSearch = rawSentSearch ? rawSentSearch.replace(/[%_\\]/g, "\\$&") : "";
  const sentBaseCondition = inArray(ownerToAdminMessagesTable.restaurantId, branchIds);
  const sentWhereClause = escapedSentSearch
    ? and(sentBaseCondition, sql`(${ownerToAdminMessagesTable.subject} ILIKE ${"%" + escapedSentSearch + "%"} ESCAPE '\\' OR ${ownerToAdminMessagesTable.body} ILIKE ${"%" + escapedSentSearch + "%"} ESCAPE '\\')`)
    : sentBaseCondition;

  const [sent, [{ total }]] = await Promise.all([
    db
      .select({
        id: ownerToAdminMessagesTable.id,
        restaurantId: ownerToAdminMessagesTable.restaurantId,
        restaurantName: restaurantsTable.name,
        subject: ownerToAdminMessagesTable.subject,
        body: ownerToAdminMessagesTable.body,
        isRead: ownerToAdminMessagesTable.isRead,
        createdAt: ownerToAdminMessagesTable.createdAt,
      })
      .from(ownerToAdminMessagesTable)
      .innerJoin(restaurantsTable, eq(restaurantsTable.id, ownerToAdminMessagesTable.restaurantId))
      .where(sentWhereClause)
      .orderBy(desc(ownerToAdminMessagesTable.createdAt))
      .limit(limit)
      .offset(offset),
    db
      .select({ total: count() })
      .from(ownerToAdminMessagesTable)
      .where(sentWhereClause),
  ]);

  res.setHeader("X-Total-Count", String(total));
  res.json(sent.map((r) => ({ ...r, createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt })));
});

router.patch("/owner/messages/read-all", ownerSessionOnly, async (req, res): Promise<void> => {
  const rdAllRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_messages_read_all", rdAllRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const branches = await db
    .select({ id: restaurantsTable.id })
    .from(restaurantsTable)
    .where(eq(restaurantsTable.ownerAccountId, req.session.ownerAccountId!));

  if (branches.length === 0) { res.json({ updated: 0 }); return; }
  const branchIds = branches.map((b) => b.id);

  const optRestaurantId = req.query.restaurantId ? parseInt(String(req.query.restaurantId), 10) : null;
  const baseWhere = optRestaurantId && !isNaN(optRestaurantId) && branchIds.includes(optRestaurantId)
    ? and(eq(branchMessagesTable.restaurantId, optRestaurantId), eq(branchMessagesTable.isRead, false))
    : and(inArray(branchMessagesTable.restaurantId, branchIds), eq(branchMessagesTable.isRead, false));

  const updated = await db.execute(sql`
    UPDATE set_menu_branch_messages SET is_read=true WHERE ${baseWhere} RETURNING id
  `);

  res.json({ updated: updated.rows.length });
});

router.patch("/owner/messages/:messageId/read", ownerSessionOnly, async (req, res): Promise<void> => {
  const msgReadRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_message_read", msgReadRlIp), 60, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const messageId = parseInt(String(req.params.messageId), 10);
  if (isNaN(messageId)) { res.status(400).json({ error: "معرّف غير صالح" }); return; }

  const branches = await db
    .select({ id: restaurantsTable.id })
    .from(restaurantsTable)
    .where(eq(restaurantsTable.ownerAccountId, req.session.ownerAccountId!));

  if (branches.length === 0) { res.status(404).json({ error: "لا يوجد" }); return; }
  const branchIds = branches.map((b) => b.id);

  const receipt = await db.execute(sql`
    UPDATE set_menu_branch_messages SET is_read=true
    WHERE ${and(eq(branchMessagesTable.id, messageId), inArray(branchMessagesTable.restaurantId, branchIds))}
    RETURNING id, restaurant_id AS "restaurantId", subject, body, is_read AS "isRead", created_at AS "createdAt"
  `);
  const updated = receipt.rows[0] as {
    id: number; restaurantId: number; subject: string; body: string; isRead: boolean; createdAt: Date;
  } | undefined;

  if (!updated) { res.status(404).json({ error: "الرسالة غير موجودة" }); return; }

  const [r] = await db
    .select({ name: restaurantsTable.name })
    .from(restaurantsTable)
    .where(eq(restaurantsTable.id, updated.restaurantId))
    .limit(1);

  res.json({ ...updated, createdAt: new Date(updated.createdAt).toISOString(), restaurantName: r?.name ?? "" });
});

/* ── Invoices (subscription + ad combined) ── */

router.get("/owner/invoices", ownerSessionOnly, async (req, res): Promise<void> => {
  const invRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_invoices", invRlIp), 60, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const rawLimit  = parseInt(String(req.query.limit  ?? "50"), 10);
  const rawOffset = parseInt(String(req.query.offset ?? "0"),  10);
  const invLimit  = Number.isFinite(rawLimit)  && rawLimit  > 0 ? Math.min(rawLimit, 200) : 50;
  const invOffset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
  const typeFilter = typeof req.query.type === "string" && ["subscription", "ad"].includes(req.query.type.trim()) ? req.query.type.trim() : null;
  const statusFilterRaw = typeof req.query.status === "string" ? req.query.status.trim() : null;
  if (statusFilterRaw && !["pending", "paid", "cancelled", "overdue"].includes(statusFilterRaw)) {
    res.status(400).json({ error: "قيمة status غير صالحة. القيم المتاحة: pending, paid, cancelled, overdue" }); return;
  }
  const statusFilter = statusFilterRaw;
  const invoiceBranchId = req.query.branchId === undefined ? undefined : Number(req.query.branchId);
  if (invoiceBranchId !== undefined && (!Number.isInteger(invoiceBranchId) || invoiceBranchId < 1)) {
    res.status(400).json({ error: "معرّف الفرع غير صالح / Invalid branch ID" }); return;
  }

  // Include soft-deleted branches so historical invoices remain visible
  const branches = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name, nameEn: restaurantsTable.nameEn })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.ownerAccountId, req.session.ownerAccountId!),
      invoiceBranchId === undefined ? undefined : eq(restaurantsTable.id, invoiceBranchId)));

  if (invoiceBranchId !== undefined && !branches.length) {
    res.status(404).json({ error: "الفرع غير موجود / Branch not found" }); return;
  }

  if (branches.length === 0) {
    res.setHeader("X-Total-Count", "0");
    res.json([]);
    return;
  }
  const branchIds = branches.map((b) => b.id);
  const nameMap: Record<number, string> = Object.fromEntries(branches.map((b) => [b.id, b.name]));

  // Fetch both types concurrently; each is ordered and limited, then merged and paginated
  const fetchSub = typeFilter !== "ad";
  const fetchAd  = typeFilter !== "subscription";

  // Filter before merging so deep pagination and status filters never lose older invoices.
  const perTypeCap = invOffset + invLimit;
  const filterToday = businessDate();
  const subWhere = and(inArray(subscriptionInvoicesTable.restaurantId, branchIds), ne(subscriptionInvoicesTable.status, "deleted"),
    statusFilter === "overdue" ? and(eq(subscriptionInvoicesTable.status, "pending"), sql`${subscriptionInvoicesTable.dueDate} < ${filterToday}`)
      : statusFilter ? eq(subscriptionInvoicesTable.status, statusFilter) : undefined);
  const adWhere = and(inArray(adInvoicesTable.restaurantId, branchIds), ne(adInvoicesTable.status, "deleted"),
    statusFilter === "overdue" ? and(eq(adInvoicesTable.status, "pending"), sql`${adInvoicesTable.dueDate} < ${filterToday}`)
      : statusFilter ? eq(adInvoicesTable.status, statusFilter) : undefined);
  const [subInvoices, adInvs] = await Promise.all([
    fetchSub ? db.select().from(subscriptionInvoicesTable).where(subWhere).orderBy(desc(subscriptionInvoicesTable.createdAt), desc(subscriptionInvoicesTable.id)).limit(perTypeCap) : Promise.resolve([]),
    fetchAd ? db.select({
      id: adInvoicesTable.id, adId: adInvoicesTable.adId, restaurantId: adInvoicesTable.restaurantId,
      amount: adInvoicesTable.amount, currency: adInvoicesTable.currency, discount: adInvoicesTable.discount, status: adInvoicesTable.status, dueDate: adInvoicesTable.dueDate,
      paidAt: adInvoicesTable.paidAt, notes: adInvoicesTable.notes, createdAt: adInvoicesTable.createdAt,
      adTitle: adsTable.title, adTitleEn: adsTable.titleEn,
      adDescription: adsTable.description, adDescriptionEn: adsTable.descriptionEn,
    }).from(adInvoicesTable).innerJoin(adsTable, eq(adsTable.id, adInvoicesTable.adId)).where(adWhere)
      .orderBy(desc(adInvoicesTable.createdAt), desc(adInvoicesTable.id)).limit(perTypeCap) : Promise.resolve([]),
  ]);

  const todayStr = businessDate();
  const invoicePeriods = subInvoices.length ? await db.select().from(monthlyBillingInvoicesTable)
    .where(inArray(monthlyBillingInvoicesTable.invoiceId, subInvoices.map(i => i.id))) : [];
  const periodByInvoice = new Map(invoicePeriods.map(period => [period.invoiceId, period]));
  const combined = [
    ...subInvoices.map((i) => ({
      id: i.id,
      type: "subscription" as const,
      restaurantId: i.restaurantId,
      restaurantName: nameMap[i.restaurantId] ?? "",
      restaurantNameEn: branches.find((branch) => branch.id === i.restaurantId)?.nameEn ?? null,
      amount: invoiceAmount(i),
      discount: i.discount ?? undefined,
      status: i.status,
      dueDate: i.dueDate,
      paidAt: i.paidAt ?? null,
      notes: i.notes,
      notesAr: invoiceNote(i.notes, "ar"),
      notesEn: invoiceNote(i.notes, "en"),
      createdAt: i.createdAt,
      adId: null,
      adTitle: null,
      invoiceNumber: `SM-SUB-${String(i.id).padStart(6, "0")}`,
      issueDate: periodByInvoice.get(i.id)?.issueDate ?? businessDate(i.createdAt),
      periodStart: periodByInvoice.get(i.id)?.periodStart ?? null,
      periodEnd: periodByInvoice.get(i.id)?.periodEnd ?? null,
      usageDays: periodByInvoice.get(i.id)?.usageDays ?? null,
      dailyRateUsd: periodByInvoice.get(i.id)?.dailyRateUsd ?? null,
      dailyRate: periodByInvoice.get(i.id)?.dailyRate ?? periodByInvoice.get(i.id)?.dailyRateUsd ?? null,
      currency: i.currency, taxInclusive: i.taxInclusive,
    })),
    ...adInvs.map((i) => ({
      id: i.id,
      type: "ad" as const,
      restaurantId: i.restaurantId,
      restaurantName: nameMap[i.restaurantId] ?? "",
      restaurantNameEn: branches.find((branch) => branch.id === i.restaurantId)?.nameEn ?? null,
      amount: invoiceAmount(i),
      discount: i.discount ?? undefined,
      status: i.status,
      dueDate: i.dueDate,
      paidAt: i.paidAt ?? null,
      notes: i.notes,
      notesAr: invoiceNote(i.notes, "ar", i.adTitle),
      notesEn: invoiceNote(i.notes, "en", i.adTitle),
      createdAt: i.createdAt,
      adId: i.adId ?? null,
      adTitle: i.adTitle,
      adTitleEn: i.adTitleEn,
      adDescription: i.adDescription,
      adDescriptionEn: i.adDescriptionEn,
      invoiceNumber: `SM-AD-${String(i.id).padStart(6, "0")}`,
      issueDate: businessDate(i.createdAt),
      periodStart: null, periodEnd: null, usageDays: null, dailyRateUsd: null, currency: i.currency,
    })),
  ].sort((a, b) => Number(b.createdAt) - Number(a.createdAt) || b.id - a.id || a.type.localeCompare(b.type));

  // Apply status filter (including derived 'overdue' = pending past due date)
  const filtered = statusFilter
    ? statusFilter === "overdue"
      ? combined.filter((i) => i.status === "pending" && i.dueDate != null && String(i.dueDate).slice(0, 10) < todayStr)
      : combined.filter((i) => i.status === statusFilter)
    : combined;

  const [subCount, adCount] = await Promise.all([
    fetchSub ? db.select({ total: count() }).from(subscriptionInvoicesTable).where(subWhere) : Promise.resolve([{ total: 0 }]),
    fetchAd ? db.select({ total: count() }).from(adInvoicesTable).where(adWhere) : Promise.resolve([{ total: 0 }]),
  ]);
  res.setHeader("X-Total-Count", String(subCount[0].total + adCount[0].total));
  res.json(filtered.slice(invOffset, invOffset + invLimit));
});

/* ── Owner overview stats ── */

router.get("/owner/overview", ownerSessionOnly, async (req, res): Promise<void> => {
  const overviewRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("owner_overview", overviewRlIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const ownerId = req.session.ownerAccountId!;

  // All branches (including soft-deleted for historical invoice/message data)
  const allBranches = await db
    .select({ id: restaurantsTable.id, approvalStatus: restaurantsTable.approvalStatus, subscriptionStatus: restaurantsTable.subscriptionStatus, deletedAt: restaurantsTable.deletedAt })
    .from(restaurantsTable)
    .where(eq(restaurantsTable.ownerAccountId, ownerId));

  const allBranchIds = allBranches.map(b => b.id);
  const liveBranches = allBranches.filter(b => !b.deletedAt);
  const activeBranches = liveBranches.filter(b => b.approvalStatus === "approved" && b.subscriptionStatus === "active");

  if (allBranchIds.length === 0) {
    res.json({
      totalBranches: 0, activeBranches: 0, pendingBranches: 0,
      unreadMessages: 0, pendingInvoices: 0, totalSubscriptionRevenuePaid: 0,
    });
    return;
  }

  const [unreadMsgRow, pendingSubInvRow, pendingAdInvRow, revenueRow] = await Promise.all([
    db.select({ cnt: count() }).from(branchMessagesTable)
      .where(and(inArray(branchMessagesTable.restaurantId, allBranchIds), eq(branchMessagesTable.isRead, false), visibleOwnerInboxMessage)),
    db.select({ cnt: count() }).from(subscriptionInvoicesTable)
      .where(and(inArray(subscriptionInvoicesTable.restaurantId, allBranchIds), eq(subscriptionInvoicesTable.status, "pending"))),
    db.select({ cnt: count() }).from(adInvoicesTable)
      .where(and(inArray(adInvoicesTable.restaurantId, allBranchIds), eq(adInvoicesTable.status, "pending"))),
    db.select({ total: sql<string>`COALESCE(SUM(${effectiveInvoiceAmount(subscriptionInvoicesTable)}), 0)` }).from(subscriptionInvoicesTable)
      .where(and(inArray(subscriptionInvoicesTable.restaurantId, allBranchIds), eq(subscriptionInvoicesTable.status, "paid"))),
  ]);

  res.json({
    totalBranches: liveBranches.length,
    activeBranches: activeBranches.length,
    pendingBranches: liveBranches.filter(b => b.approvalStatus === "pending" || b.approvalStatus === "draft").length,
    unreadMessages: Number(unreadMsgRow[0]?.cnt ?? 0),
    pendingInvoices: Number(pendingSubInvRow[0]?.cnt ?? 0) + Number(pendingAdInvRow[0]?.cnt ?? 0),
    totalSubscriptionRevenuePaid: Number(revenueRow[0]?.total ?? 0),
  });
});

/* ── Messages (owner → admin) ── */

router.post("/owner/messages", ownerSessionOnly, async (req, res): Promise<void> => {
  // Rate limit: max 10 successful messages per hour per owner account
  const rlKey = `owner_msg:${req.session.ownerAccountId}`;
  if (isLocked(rlKey)) {
    res.status(429).json({ error: "لقد تجاوزت الحد المسموح به من الرسائل. يرجى المحاولة لاحقاً." });
    return;
  }

  const { restaurantId, subject, body: msgBody } = req.body as { restaurantId?: unknown; subject?: unknown; body?: unknown };
  if (!restaurantId || typeof restaurantId !== "number" || !Number.isInteger(restaurantId) || restaurantId <= 0) {
    res.status(400).json({ error: "معرّف المنشأة غير صالح" }); return;
  }
  if (!subject || typeof subject !== "string" || !subject.trim()) {
    res.status(400).json({ error: "الموضوع مطلوب" }); return;
  }
  if (subject.length > 200) {
    res.status(400).json({ error: "الموضوع لا يتجاوز 200 حرف" }); return;
  }
  if (!msgBody || typeof msgBody !== "string" || !msgBody.trim()) {
    res.status(400).json({ error: "نص الرسالة مطلوب" }); return;
  }
  if (msgBody.length > 2000) {
    res.status(400).json({ error: "الرسالة لا تتجاوز 2000 حرف" }); return;
  }
  const trimSubject = subject.trim();
  const trimBody    = msgBody.trim();

  const [branch] = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name, ownerId: restaurantsTable.ownerAccountId })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, restaurantId), eq(restaurantsTable.ownerAccountId, req.session.ownerAccountId!), isNull(restaurantsTable.deletedAt)))
    .limit(1);

  if (!branch) { res.status(403).json({ error: "المنشأة غير موجودة أو غير مصرح" }); return; }

  // Shared-column write works with legacy message tables without updated_at.
  const result = await db.execute(sql`
    INSERT INTO set_menu_owner_to_admin_messages (restaurant_id, subject, body, is_read)
    VALUES (${restaurantId}, ${trimSubject}, ${trimBody}, false)
    RETURNING id, restaurant_id AS "restaurantId", subject, body, is_read AS "isRead", created_at AS "createdAt"
  `);
  const msg = result.rows[0];
  recordFailure(rlKey);

  await logAudit(req, "owner_message_to_admin", {
    targetType: "restaurant",
    targetId: restaurantId,
    targetName: branch.name,
    details: `رسالة من المالك — الموضوع: ${trimSubject.slice(0, 60)}`,
  }).catch((err) => req.log.warn({ err }, "Message sent; audit failed"));

  res.status(201).json({ ...msg, restaurantName: branch.name });
});

export default router;
