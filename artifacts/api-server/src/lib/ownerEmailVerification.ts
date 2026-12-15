import { createHash, randomBytes } from "node:crypto";
import { ReplitConnectors } from "@replit/connectors-sdk";
import { wrapBrandedEmail } from "./email-brand";
import { db, ownerAccountsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const RESEND_WINDOW_MS = 15 * 60 * 1000;
const MAX_RESENDS_PER_WINDOW = 5;
const EMAIL_DELIVERY_TIMEOUT_MS = 10_000;

export type EmailVerificationDeliveryFailureKind =
  | "configuration"
  | "provider"
  | "timeout"
  | "network"
  | "internal";

export class EmailVerificationDeliveryError extends Error {
  constructor(
    readonly kind: EmailVerificationDeliveryFailureKind = "internal",
    readonly providerStatus?: number,
    readonly providerCode?: string,
  ) {
    super("Could not deliver verification email");
  }
}

export class EmailVerificationRateLimitError extends Error {
  constructor(readonly retryAfterSeconds: number) {
    super("Email verification resend limit reached");
  }
}

function getSender(): string {
  const configuredSender = process.env["SET_MENU_EMAIL_FROM"]?.trim()
    || process.env["FROM_EMAIL"]?.trim();
  if (configuredSender) return configuredSender;
  throw new EmailVerificationDeliveryError("configuration");
}

function getConfiguredProductionBaseUrl(): URL {
  const configuredBaseUrl = process.env["SET_MENU_PUBLIC_URL"]?.trim();
  if (!configuredBaseUrl) throw new EmailVerificationDeliveryError("configuration");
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
  throw new EmailVerificationDeliveryError("configuration");
}

function getEmailVerificationBaseUrl(): URL {
  if (process.env["NODE_ENV"] !== "production") {
    const devDomain = process.env["REPLIT_DEV_DOMAIN"]?.trim();
    if (devDomain && /^[a-z0-9.-]+$/i.test(devDomain)) {
      const developmentBaseUrl = new URL(`https://${devDomain}`);
      // The Set Menu artifact is mounted at "/". A directory name is not a URL prefix.
      developmentBaseUrl.pathname = "/";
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
  if (owner.emailVerificationSentAt) {
    const cooldownRemainingMs = owner.emailVerificationSentAt.getTime() + RESEND_COOLDOWN_MS - now.getTime();
    if (cooldownRemainingMs > 0) {
      throw new EmailVerificationRateLimitError(Math.max(1, Math.ceil(cooldownRemainingMs / 1000)));
    }
  }

  const hasActiveWindow = owner.emailVerificationResendWindowStartedAt
    && now.getTime() - owner.emailVerificationResendWindowStartedAt.getTime() < RESEND_WINDOW_MS;
  const nextCount = hasActiveWindow ? owner.emailVerificationResendCount + 1 : 1;
  if (nextCount > MAX_RESENDS_PER_WINDOW) {
    const windowEndsAt = owner.emailVerificationResendWindowStartedAt!.getTime() + RESEND_WINDOW_MS;
    throw new EmailVerificationRateLimitError(Math.max(1, Math.ceil((windowEndsAt - now.getTime()) / 1000)));
  }
  return {
    nextCount,
    windowStartedAt: hasActiveWindow ? owner.emailVerificationResendWindowStartedAt! : now,
  };
}

function getProviderErrorCode(body: unknown): string | undefined {
  if (!body || typeof body !== "object") return undefined;
  const record = body as Record<string, unknown>;
  for (const candidate of [record.code, record.name, record.type]) {
    if (typeof candidate === "string" && /^[a-z0-9_.-]{1,64}$/i.test(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

async function getProviderFailure(response: Response): Promise<EmailVerificationDeliveryError> {
  let providerCode: string | undefined;
  try {
    providerCode = getProviderErrorCode(await response.json());
  } catch {
    // The provider response body is diagnostic-only; never expose or retain it.
  }
  const configurationFailure = response.status >= 400
    && response.status < 500
    && response.status !== 408
    && response.status !== 429;
  return new EmailVerificationDeliveryError(
    configurationFailure ? "configuration" : "provider",
    response.status,
    providerCode,
  );
}

async function sendVerificationEmail(email: string, verificationUrl: string, sender: string): Promise<void> {
  const connectors = new ReplitConnectors();
  const proxyFetch = connectors.createProxyFetch("resend");
  const abortController = new AbortController();
  let timedOut = false;
  let timeout: ReturnType<typeof setTimeout> | undefined;

  const request = async (): Promise<void> => {
    const response = await proxyFetch(`${connectors.getProxyUrl()}/emails`, {
      method: "POST",
      signal: abortController.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        from: sender,
        to: [email],
        subject: "تأكيد بريدك الإلكتروني في سيت منيو | Verify your Set Menu email",
        text: `مرحبًا، أكّد بريدك الإلكتروني لإكمال تفعيل حسابك في سيت منيو: ${verificationUrl}\n\nينتهي الرابط خلال 24 ساعة. إذا لم تنشئ هذا الحساب، يمكنك تجاهل الرسالة.\n\n---\n\nHello, please verify your email address to activate your Set Menu account: ${verificationUrl}\n\nThis link expires in 24 hours. If you did not create this account, you can safely ignore this message.`,
        html: wrapBrandedEmail({
          heading: "تأكيد بريدك الإلكتروني · Verify your email",
          bodyHtml: `<p style="margin:0 0 16px">مرحبًا، أكّد بريدك الإلكتروني لإكمال تفعيل حسابك في سيت منيو.</p>
          <p style="margin:22px 0;text-align:center"><a href="${verificationUrl}" style="display:inline-block;background:#F59E2D;color:#ffffff;padding:12px 28px;border-radius:10px;text-decoration:none;font-weight:800;font-size:15px">تأكيد البريد الإلكتروني · Verify Email</a></p>
          <p style="margin:0 0 20px;font-size:13px;color:#6b5d4f">ينتهي الرابط خلال 24 ساعة. إذا لم تنشئ هذا الحساب، يمكنك تجاهل الرسالة.</p>
          <div dir="ltr" style="border-top:1px solid #f1e7d8;padding-top:18px;text-align:left;color:#2b2118">
            <p style="margin:0 0 12px">Hello, please verify your email address to complete activating your Set Menu account.</p>
            <p style="margin:0;font-size:13px;color:#6b5d4f">This link expires in 24 hours. If you did not create this account, you can safely ignore this message.</p>
          </div>`,
        }),
      }),
    });

    if (!response.ok) throw await getProviderFailure(response);
  };

  try {
    await Promise.race([
      request(),
      new Promise<never>((_resolve, reject) => {
        timeout = setTimeout(() => {
          timedOut = true;
          abortController.abort();
          reject(new EmailVerificationDeliveryError("timeout"));
        }, EMAIL_DELIVERY_TIMEOUT_MS);
      }),
    ]);
  } catch (error) {
    if (error instanceof EmailVerificationDeliveryError) throw error;
    if (timedOut || abortController.signal.aborted) {
      throw new EmailVerificationDeliveryError("timeout");
    }
    throw new EmailVerificationDeliveryError("network");
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

export async function issueAndSendOwnerEmailVerification(
  owner: { id: number; email: string },
  options: { isResend?: boolean } = {},
): Promise<void> {
  // Validate the sender and canonical target before opening a transaction or replacing a token.
  const sender = getSender();
  const { token, tokenHash, expiresAt } = createEmailVerificationToken();
  const verificationUrl = getVerificationUrl(token, owner.email);
  const isResend = options.isResend === true;

  // Hold the account row lock while delivery is pending. Only commit the token and quota
  // after Resend accepts the message; a failed send rolls back with the prior token intact.
  await db.transaction(async (tx) => {
    const [currentOwner] = await tx
      .select({
        id: ownerAccountsTable.id,
        emailVerificationSentAt: ownerAccountsTable.emailVerificationSentAt,
        emailVerificationResendCount: ownerAccountsTable.emailVerificationResendCount,
        emailVerificationResendWindowStartedAt: ownerAccountsTable.emailVerificationResendWindowStartedAt,
      })
      .from(ownerAccountsTable)
      .where(eq(ownerAccountsTable.id, owner.id))
      .limit(1)
      .for("update");
    if (!currentOwner) throw new EmailVerificationDeliveryError("internal");

    const issuedAt = new Date();
    const resendState = isResend ? getResendState(currentOwner, issuedAt) : undefined;
    await sendVerificationEmail(owner.email, verificationUrl, sender);

    const update = {
      emailVerificationTokenHash: tokenHash,
      emailVerificationExpiresAt: expiresAt,
      emailVerificationSentAt: issuedAt,
      ...(resendState ? {
        emailVerificationResendCount: resendState.nextCount,
        emailVerificationResendWindowStartedAt: resendState.windowStartedAt,
      } : {}),
    };
    await tx
      .update(ownerAccountsTable)
      .set(update)
      .where(eq(ownerAccountsTable.id, owner.id));
  });
}
