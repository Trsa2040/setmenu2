import { beforeEach, describe, expect, it, vi } from "vitest";

const { connectorFetch, database, transactionContext } = vi.hoisted(() => {
  const connectorFetch = vi.fn();
  const database = { transaction: vi.fn() };
  const transactionContext = {
    select: vi.fn(),
    update: vi.fn(),
  };
  return { connectorFetch, database, transactionContext };
});

vi.mock("@replit/connectors-sdk", () => ({
  ReplitConnectors: class {
    createProxyFetch() {
      return connectorFetch;
    }

    getProxyUrl() {
      return "https://connector.test/api/v2/proxy";
    }
  },
}));

vi.mock("@workspace/db", () => ({
  db: database,
  ownerAccountsTable: {
    id: "id",
    emailVerificationSentAt: "emailVerificationSentAt",
    emailVerificationResendCount: "emailVerificationResendCount",
    emailVerificationResendWindowStartedAt: "emailVerificationResendWindowStartedAt",
  },
}));

vi.mock("drizzle-orm", () => ({
  eq: (...args: unknown[]) => args,
}));

import {
  EmailVerificationDeliveryError,
  EmailVerificationRateLimitError,
  getVerificationUrl,
  hashEmailVerificationToken,
  issueAndSendOwnerEmailVerification,
} from "../lib/ownerEmailVerification";

const owner = { id: 41, email: "owner@example.test" };
const initialOwnerState = () => ({
  id: owner.id,
  emailVerificationTokenHash: "previous-token-hash",
  emailVerificationExpiresAt: new Date(Date.now() + 60 * 60_000),
  emailVerificationSentAt: new Date(Date.now() - 2 * 60_000),
  emailVerificationResendCount: 2,
  emailVerificationResendWindowStartedAt: new Date(Date.now() - 5 * 60_000),
});

let ownerState = initialOwnerState();
let transactionQueue = Promise.resolve();

function successfulProviderResponse(): Response {
  return new Response(JSON.stringify({ id: "email-test-id" }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  ownerState = initialOwnerState();
  transactionQueue = Promise.resolve();
  connectorFetch.mockReset();
  connectorFetch.mockResolvedValue(successfulProviderResponse());
  transactionContext.select.mockReset();
  transactionContext.update.mockReset();

  transactionContext.select.mockImplementation(() => ({
    from: () => ({
      where: () => ({
        limit: () => ({
          for: async (lock: string) => {
            expect(lock).toBe("update");
            return [{ ...ownerState }];
          },
        }),
      }),
    }),
  }));
  transactionContext.update.mockImplementation(() => ({
    set: (values: Record<string, unknown>) => ({
      where: async () => {
        ownerState = { ...ownerState, ...values } as typeof ownerState;
      },
    }),
  }));
  database.transaction.mockImplementation(async (callback: (tx: typeof transactionContext) => Promise<unknown>) => {
    const previousTransaction = transactionQueue;
    let releaseTransaction!: () => void;
    transactionQueue = new Promise<void>((resolve) => {
      releaseTransaction = resolve;
    });
    await previousTransaction;
    const savedState = { ...ownerState };
    try {
      return await callback(transactionContext);
    } catch (error) {
      ownerState = savedState;
      throw error;
    } finally {
      releaseTransaction();
    }
  });

  process.env["NODE_ENV"] = "production";
  process.env["SET_MENU_EMAIL_FROM"] = "Set Menu <verified@example.test>";
  delete process.env["FROM_EMAIL"];
  process.env["SET_MENU_PUBLIC_URL"] = "https://public.example.test/";
  process.env["REPLIT_DEV_DOMAIN"] = "attacker.example.test";
});

describe("owner email verification delivery", () => {
  it("commits the new token and resend quota only after the provider accepts the email", async () => {
    const oldTokenHash = ownerState.emailVerificationTokenHash;

    await issueAndSendOwnerEmailVerification(owner, { isResend: true });

    expect(ownerState.emailVerificationTokenHash).not.toBe(oldTokenHash);
    expect(ownerState.emailVerificationResendCount).toBe(3);
    expect(ownerState.emailVerificationSentAt!.getTime()).toBeGreaterThan(Date.now() - 2_000);
    expect(transactionContext.update).toHaveBeenCalledTimes(1);
    const [requestUrl, requestOptions] = connectorFetch.mock.calls[0] as [string, RequestInit];
    expect(requestUrl).toBe("https://connector.test/api/v2/proxy/emails");
    expect(requestOptions.method).toBe("POST");
    expect(requestOptions.signal).toBeInstanceOf(AbortSignal);
    const payload = JSON.parse(String(requestOptions.body)) as {
      from: string;
      text: string;
    };
    expect(payload.from).toBe("Set Menu <verified@example.test>");
    expect(payload.text).toContain("https://public.example.test/vendor/verify-email?");
    expect(payload.text).not.toContain("attacker.example.test");
  });

  it("retains a valid old token and leaves resend quota untouched on provider rejection", async () => {
    const originalState = { ...ownerState };
    connectorFetch.mockResolvedValue(new Response(JSON.stringify({
      name: "validation_error",
      message: "Sensitive provider response text must not be surfaced",
    }), { status: 422 }));

    await expect(issueAndSendOwnerEmailVerification(owner, { isResend: true }))
      .rejects.toMatchObject({
        kind: "configuration",
        providerStatus: 422,
        providerCode: "validation_error",
      });

    expect(ownerState).toEqual(originalState);
    expect(transactionContext.update).not.toHaveBeenCalled();
  });

  it("aborts timed-out delivery and rolls back the prior token and resend quota", async () => {
    vi.useFakeTimers();
    const originalState = { ...ownerState };
    let requestSignal: AbortSignal | null | undefined;
    let signalRequestStarted!: () => void;
    const requestStarted = new Promise<void>((resolve) => {
      signalRequestStarted = resolve;
    });
    connectorFetch.mockImplementation((_url: string, options: RequestInit) => {
      requestSignal = options.signal;
      signalRequestStarted();
      return new Promise<Response>(() => {});
    });

    try {
      const pending = issueAndSendOwnerEmailVerification(owner, { isResend: true });
      const result = pending.then(() => undefined, (error: unknown) => error);
      await requestStarted;
      await vi.advanceTimersByTimeAsync(10_000);

      const error = await result;
      expect(error).toBeInstanceOf(EmailVerificationDeliveryError);
      expect(error).toMatchObject({ kind: "timeout" });
      expect(requestSignal?.aborted).toBe(true);
      expect(ownerState).toEqual(originalState);
      expect(transactionContext.update).not.toHaveBeenCalled();
      expect(connectorFetch).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("returns cooldown retry feedback without calling the provider", async () => {
    ownerState.emailVerificationSentAt = new Date(Date.now() - 30_000);

    await expect(issueAndSendOwnerEmailVerification(owner, { isResend: true }))
      .rejects.toBeInstanceOf(EmailVerificationRateLimitError);

    try {
      await issueAndSendOwnerEmailVerification(owner, { isResend: true });
    } catch (error) {
      expect(error).toBeInstanceOf(EmailVerificationRateLimitError);
      expect((error as EmailVerificationRateLimitError).retryAfterSeconds).toBeGreaterThan(0);
      expect((error as EmailVerificationRateLimitError).retryAfterSeconds).toBeLessThanOrEqual(30);
    }
    expect(connectorFetch).not.toHaveBeenCalled();
    expect(transactionContext.update).not.toHaveBeenCalled();
  });

  it("serializes concurrent resends so only one is delivered and charged", async () => {
    let signalRequestStarted!: () => void;
    const requestStarted = new Promise<void>((resolve) => {
      signalRequestStarted = resolve;
    });
    let finishProviderRequest!: (response: Response) => void;
    const providerResponse = new Promise<Response>((resolve) => {
      finishProviderRequest = resolve;
    });
    connectorFetch.mockImplementation(() => {
      signalRequestStarted();
      return providerResponse;
    });

    const firstRequest = issueAndSendOwnerEmailVerification(owner, { isResend: true });
    await requestStarted;
    const secondRequest = issueAndSendOwnerEmailVerification(owner, { isResend: true });
    finishProviderRequest(successfulProviderResponse());

    await firstRequest;
    await expect(secondRequest).rejects.toBeInstanceOf(EmailVerificationRateLimitError);

    expect(connectorFetch).toHaveBeenCalledTimes(1);
    expect(ownerState.emailVerificationResendCount).toBe(3);
  });

  it("uses the explicitly configured production URL instead of any request or development host", () => {
    const url = new URL(getVerificationUrl("secure-token", "owner+tag@example.test"));

    expect(url.origin).toBe("https://public.example.test");
    expect(url.pathname).toBe("/vendor/verify-email");
    expect(url.searchParams.get("token")).toBe("secure-token");
    expect(url.searchParams.get("email")).toBe("owner+tag@example.test");
    expect(url.origin).not.toBe("https://attacker.example.test");
  });

  it("preserves the development preview URL convention and supports FROM_EMAIL as an alias", async () => {
    process.env["NODE_ENV"] = "development";
    process.env["REPLIT_DEV_DOMAIN"] = "set-menu-dev.example.test";
    process.env["SET_MENU_EMAIL_FROM"] = "";
    process.env["FROM_EMAIL"] = "fallback@example.test";

    const url = new URL(getVerificationUrl("secure-token", owner.email));
    expect(url.origin).toBe("https://set-menu-dev.example.test");
    expect(url.pathname).toBe("/set-menu/vendor/verify-email");

    await issueAndSendOwnerEmailVerification(owner);
    const requestOptions = connectorFetch.mock.calls[0]?.[1] as RequestInit;
    const payload = JSON.parse(String(requestOptions.body)) as { from: string };
    expect(payload.from).toBe("fallback@example.test");
    expect(hashEmailVerificationToken("secure-token")).toMatch(/^[a-f0-9]{64}$/);
  });
});