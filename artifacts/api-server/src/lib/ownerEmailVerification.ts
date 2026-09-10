import { createHash, randomBytes } from "node:crypto";
import { ReplitConnectors } from "@replit/connectors-sdk";
import { db, ownerAccountsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const RESEND_WINDOW_MS = 15 * 60 * 1000;
const MAX_RESENDS_PER_WINDOW = 5;

export class EmailVerificationDeliveryError extends Error {
  constructor() {
    super("Could not deliver verification email");
  }
}

export class EmailVerificationRateLimitError extends Error {
  constructor() {
    super("Email verification resend limit reached");
  }
}

function getSender(): string {
  const configuredSender = process.env["SET_MENU_EMAIL_FROM"]?.trim();
  if (configuredSender) return configuredSender;
  throw new EmailVerificationDeliveryError();
}

function getConfiguredProductionBaseUrl(): URL {
  const configuredBaseUrl = process.env["SET_MENU_PUBLIC_URL"]?.trim();
  if (!configuredBaseUrl) throw new EmailVerificationDeliveryError();
  try {
    const baseUrl = new URL(configuredBaseUrl);
    if (
      baseUrl.protocol === "https:"
      && !baseUrl.username
      && !baseUrl.password
      && baseUrl.pathname === "/"
      && !baseUrl.search
      && !baseUrl.hash
    ) return baseUrl;
  } catch {
    // Fail closed rather than sending a bearer token to an unknown origin.
  }
  throw new EmailVerificationDeliveryError();
}

function getEmailVerificationBaseUrl(): URL {
  if (process.env["NODE_ENV"] !== "production") {
    const devDomain = process.env["REPLIT_DEV_DOMAIN"]?.trim();
    if (devDomain && /^[a-z0-9.-]+$/i.test(devDomain)) {
      const developmentBaseUrl = new URL(`https://${devDomain}`);
      developmentBaseUrl.pathname = "/set-menu/";
      return developmentBaseUrl;
    }
  }
  return getConfiguredProductionBaseUrl();
}

export function validateEmailVerificationConfiguration(): void {
  getSender();
  getEmailVerificationBaseUrl();
}

export function hashEmailVerificationToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function createEmailVerificationToken() {
  const token = randomBytes(32).toString("base64url");
  return {
    token,
    tokenHash: hashEmailVerificationToken(token),
    expiresAt: new Date(Date.now() + TOKEN_TTL_MS),
  };
}

export function getVerificationUrl(token: string, email: string): string {
  const url = new URL("vendor/verify-email", getEmailVerificationBaseUrl());
  url.searchParams.set("token", token);
  url.searchParams.set("email", email);
  return url.toString();
}

function getResendState(owner: {
  emailVerificationSentAt: Date | null;
  emailVerificationResendCount: number;
  emailVerificationResendWindowStartedAt: Date | null;
}, now: Date): { nextCount: number; windowStartedAt: Date } {
  if (
    owner.emailVerificationSentAt
    && now.getTime() - owner.emailVerificationSentAt.getTime() < RESEND_COOLDOWN_MS
  ) {
    throw new EmailVerificationRateLimitError();
  }

  const hasActiveWindow = owner.emailVerificationResendWindowStartedAt
    && now.getTime() - owner.emailVerificationResendWindowStartedAt.getTime() < RESEND_WINDOW_MS;
  const nextCount = hasActiveWindow ? owner.emailVerificationResendCount + 1 : 1;
  if (nextCount > MAX_RESENDS_PER_WINDOW) throw new EmailVerificationRateLimitError();
  return {
    nextCount,
    windowStartedAt: hasActiveWindow ? owner.emailVerificationResendWindowStartedAt! : now,
  };
}

async function reserveEmailVerificationToken(
  ownerId: number,
  tokenHash: string,
  expiresAt: Date,
  isResend: boolean,
): Promise<void> {
  const issuedAt = new Date();
  if (!isResend) {
    await db
      .update(ownerAccountsTable)
      .set({
        emailVerificationTokenHash: tokenHash,
        emailVerificationExpiresAt: expiresAt,
        emailVerificationSentAt: issuedAt,
      })
      .where(eq(ownerAccountsTable.id, ownerId));
    return;
  }

  await db.transaction(async (tx) => {
    const [owner] = await tx
      .select({
        id: ownerAccountsTable.id,
        emailVerificationSentAt: ownerAccountsTable.emailVerificationSentAt,
        emailVerificationResendCount: ownerAccountsTable.emailVerificationResendCount,
        emailVerificationResendWindowStartedAt: ownerAccountsTable.emailVerificationResendWindowStartedAt,
      })
      .from(ownerAccountsTable)
      .where(eq(ownerAccountsTable.id, ownerId))
      .limit(1)
      .for("update");
    if (!owner) throw new EmailVerificationDeliveryError();

    const { nextCount, windowStartedAt } = getResendState(owner, issuedAt);
    await tx
      .update(ownerAccountsTable)
      .set({
        emailVerificationTokenHash: tokenHash,
        emailVerificationExpiresAt: expiresAt,
        emailVerificationSentAt: issuedAt,
        emailVerificationResendCount: nextCount,
        emailVerificationResendWindowStartedAt: windowStartedAt,
      })
      .where(eq(ownerAccountsTable.id, ownerId));
  });
}

async function sendVerificationEmail(email: string, verificationUrl: string, sender: string): Promise<void> {
  const response = await new ReplitConnectors().proxy("resend", "/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      from: sender,
      to: [email],
      subject: "تأكيد بريدك الإلكتروني في سيت منيو",
      text: `مرحبًا، أكّد بريدك الإلكتروني لإكمال تفعيل حسابك في سيت منيو: ${verificationUrl}\n\nينتهي الرابط خلال 24 ساعة. إذا لم تنشئ هذا الحساب، يمكنك تجاهل الرسالة.`,
      html: `<div dir="rtl" style="font-family:Arial,sans-serif;line-height:1.8;color:#1f2937">
        <h2>تأكيد بريدك الإلكتروني</h2>
        <p>مرحبًا، أكّد بريدك الإلكتروني لإكمال تفعيل حسابك في سيت منيو.</p>
        <p><a href="${verificationUrl}" style="display:inline-block;background:#2563eb;color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:700">تأكيد البريد الإلكتروني</a></p>
        <p>ينتهي الرابط خلال 24 ساعة. إذا لم تنشئ هذا الحساب، يمكنك تجاهل هذه الرسالة.</p>
      </div>`,
    }),
  });

  if (!response.ok) throw new EmailVerificationDeliveryError();
}

export async function issueAndSendOwnerEmailVerification(
  owner: { id: number; email: string },
  options: { isResend?: boolean } = {},
): Promise<void> {
  // Validate the sender and canonical target before replacing a valid token.
  const sender = getSender();
  const { token, tokenHash, expiresAt } = createEmailVerificationToken();
  const verificationUrl = getVerificationUrl(token, owner.email);
  await reserveEmailVerificationToken(owner.id, tokenHash, expiresAt, options.isResend === true);
  await sendVerificationEmail(owner.email, verificationUrl, sender);
}