import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomInt, randomUUID } from "node:crypto";
import type { Server } from "node:http";
import express from "express";
import session from "express-session";
import pinoHttp from "pino-http";
import pino from "pino";
import bcrypt from "bcrypt";
import {
  agreementsTable, citiesTable, db, mealPackagesTable, ownerAccountsTable,
  restaurantAnalyticsTable, restaurantsTable,
} from "@workspace/db";
import { eq, inArray } from "drizzle-orm";

const { deliverVerification, writeAudit } = vi.hoisted(() => ({
  deliverVerification: vi.fn(),
  writeAudit: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../lib/adminAuditLog", () => ({ logAudit: writeAudit }));
vi.mock("../lib/ownerEmailVerification", async (original) => ({
  ...await original<typeof import("../lib/ownerEmailVerification")>(),
  issueAndSendOwnerEmailVerification: deliverVerification,
}));
// Rate limiting has separate coverage; isolate credential semantics across environments.
vi.mock("../lib/ipRateLimiter", async (original) => ({
  ...await original<typeof import("../lib/ipRateLimiter")>(),
  allowRequest: vi.fn(() => true),
}));

import ownerRouter from "../routes/owner";
import authRouter from "../routes/auth";
import { EmailVerificationDeliveryError, hashEmailVerificationToken } from "../lib/ownerEmailVerification";

const originalEnvironment = process.env.NODE_ENV;
const createdOwnerIds: number[] = [];
let server: Server;
let base: string;

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use(pinoHttp({ logger: pino({ enabled: false }) }));
  app.use(session({ secret: "credential-consistency-test-only", resave: false, saveUninitialized: false }));
  app.use("/api", ownerRouter);
  app.use("/api", authRouter);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Test server did not start");
  base = `http://127.0.0.1:${address.port}`;
});

const post = (path: string, data: unknown) => fetch(`${base}/api${path}`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(data),
});

async function registerFixture(email: string, password: string) {
  const suffix = randomUUID().slice(0, 8);
  const [city] = await db.select().from(citiesTable).where(eq(citiesTable.isActive, true)).limit(1);
  expect(city).toBeTruthy();
  const agreementResponse = await fetch(`${base}/api/owner/registration-agreement`);
  const agreement = await agreementResponse.json() as { version: string };
  const response = await post("/owner/register", {
    companyName: `Verification Delivery Test ${suffix}`,
    establishmentName: `Verification Delivery Establishment ${suffix}`,
    cityId: city.id,
    kind: "restaurant",
    logoUrl: `/api/storage/objects/uploads/${randomUUID()}`,
    commercialRegFileUrl: `/api/storage/objects/uploads/${randomUUID()}`,
    commercialRegNumber: String(randomInt(1000000000, 9999999999)),
    phone: `05${randomInt(10000000, 99999999)}`,
    email,
    password,
    agreementAccepted: true,
    agreementVersion: agreement.version,
  });
  const [owner] = await db.select().from(ownerAccountsTable).where(eq(ownerAccountsTable.email, email));
  if (owner && !createdOwnerIds.includes(owner.id)) createdOwnerIds.push(owner.id);
  return { response, owner };
}

describe.each(["development", "production"])("owner credentials in %s", (environment) => {
  it.each(["configuration", "timeout"] as const)("reports the committed account separately from %s email failure and recovers on resend", async (kind) => {
    process.env.NODE_ENV = environment;
    deliverVerification.mockReset();
    deliverVerification.mockRejectedValueOnce(new EmailVerificationDeliveryError(kind));
    // Simulate failure of a secondary side effect after the account is committed.
    writeAudit.mockRejectedValueOnce(new Error("test audit unavailable"));
    const email = `delivery-${randomUUID()}@test.invalid`;
    const password = "Delivery!9";
    const { response, owner } = await registerFixture(email, password);
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      id: owner.id, email, verificationSent: false,
      verificationDeliveryCode: kind === "configuration"
        ? "EMAIL_VERIFICATION_CONFIGURATION"
        : "EMAIL_VERIFICATION_DELIVERY_FAILED",
    });
    expect(owner.emailVerifiedAt).toBeNull();
    expect(owner.requiresEmailVerification).toBe(true);
    const branches = await db.select().from(restaurantsTable).where(eq(restaurantsTable.ownerAccountId, owner.id));
    expect(branches).toHaveLength(1);
    expect(branches[0].approvalStatus).toBe("pending");
    const agreements = await db.select().from(agreementsTable).where(eq(agreementsTable.ownerAccountId, owner.id));
    expect(agreements).toHaveLength(1);
    deliverVerification.mockResolvedValue(undefined);
    const resend = await post("/auth/resend-email-verification", { email, password });
    expect(resend.status).toBe(200);
    expect(await resend.json()).toMatchObject({ verified: false });
    const duplicate = await registerFixture(email, password);
    expect(duplicate.response.status).toBe(409);
  });

  it("preserves registration passwords through login, resend, verification and reload-safe status checks", async () => {
    process.env.NODE_ENV = environment;
    deliverVerification.mockReset();
    deliverVerification.mockResolvedValue(undefined);
    const suffix = randomUUID().slice(0, 8);
    const email = `credential-${suffix}@test.invalid`;
    // Deliberate leading/trailing whitespace and mixed script expose unwanted normalization.
    const password = "  Exact!9عربي  ";
    const [city] = await db.select().from(citiesTable).where(eq(citiesTable.isActive, true)).limit(1);
    expect(city).toBeTruthy();
    const agreementResponse = await fetch(`${base}/api/owner/registration-agreement`);
    expect(agreementResponse.status).toBe(200);
    const agreement = await agreementResponse.json() as { version: string };
    const registrationResponse = await post("/owner/register", {
      companyName: `Credential Test ${suffix}`,
      establishmentName: `Credential Test Establishment ${suffix}`,
      cityId: city.id,
      kind: "restaurant",
      logoUrl: `/api/storage/objects/uploads/${randomUUID()}`,
      commercialRegFileUrl: `/api/storage/objects/uploads/${randomUUID()}`,
      commercialRegNumber: String(randomInt(1000000000, 9999999999)),
      phone: `05${randomInt(10000000, 99999999)}`,
      email: email.toUpperCase(),
      password,
      agreementAccepted: true,
      agreementVersion: agreement.version,
    });
    const [owner] = await db.select().from(ownerAccountsTable).where(eq(ownerAccountsTable.email, email));
    if (owner) createdOwnerIds.push(owner.id);
    const registrationBody = await registrationResponse.json();
    expect(registrationResponse.status, JSON.stringify(registrationBody)).toBe(201);
    expect(registrationBody).toMatchObject({ id: owner.id, email, verificationSent: true });
    expect(await bcrypt.compare(password, owner.passwordHash)).toBe(true);
    expect(await bcrypt.compare(password.trim(), owner.passwordHash)).toBe(false);

    const login = await post("/auth/login", { email: email.toUpperCase(), password });
    expect(login.status).toBe(403);
    expect(await login.json()).toMatchObject({ code: "EMAIL_NOT_VERIFIED" });

    deliverVerification.mockClear();
    const resend = await post("/auth/resend-email-verification", { email: email.toUpperCase(), password });
    expect(resend.status).toBe(200);
    expect(deliverVerification).toHaveBeenCalledTimes(1);
    expect(deliverVerification).toHaveBeenCalledWith(expect.objectContaining({ id: owner.id }), { isResend: true });

    deliverVerification.mockClear();
    const incorrectPassword = await post("/auth/resend-email-verification", { email, password: password.trim() });
    expect(incorrectPassword.status).toBe(401);
    const credentialError = await incorrectPassword.json();
    expect(credentialError).toMatchObject({ code: "INVALID_CREDENTIALS" });
    const missingAccount = await post("/auth/resend-email-verification", { email: `missing-${email}`, password });
    expect(missingAccount.status).toBe(401);
    expect(await missingAccount.json()).toEqual(credentialError);
    expect(deliverVerification).not.toHaveBeenCalled();

    deliverVerification.mockRejectedValueOnce(new EmailVerificationDeliveryError("configuration"));
    const deliveryFailure = await post("/auth/resend-email-verification", { email, password });
    expect(deliveryFailure.status).toBe(503);
    expect(await deliveryFailure.json()).toMatchObject({ code: "EMAIL_VERIFICATION_CONFIGURATION" });

    const token = randomUUID();
    await db.update(ownerAccountsTable).set({
      emailVerificationTokenHash: hashEmailVerificationToken(token),
      emailVerificationExpiresAt: new Date(Date.now() + 60_000),
    }).where(eq(ownerAccountsTable.id, owner.id));
    const confirmation = await post("/auth/verify-email", { token });
    expect(confirmation.status).toBe(200);
    expect(await confirmation.json()).toMatchObject({ verified: true });
    deliverVerification.mockClear();
    const verified = await post("/auth/resend-email-verification", { email, password });
    expect(verified.status).toBe(200);
    expect(await verified.json()).toMatchObject({ verified: true });
    expect(deliverVerification).not.toHaveBeenCalled();
  });
});

afterAll(async () => {
  if (originalEnvironment === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalEnvironment;
  try {
    for (const ownerId of createdOwnerIds) {
      const branches = await db.select({ id: restaurantsTable.id }).from(restaurantsTable).where(eq(restaurantsTable.ownerAccountId, ownerId));
      const branchIds = branches.map((branch) => branch.id);
      await db.delete(agreementsTable).where(eq(agreementsTable.ownerAccountId, ownerId));
      if (branchIds.length) {
        await db.delete(mealPackagesTable).where(inArray(mealPackagesTable.restaurantId, branchIds));
        await db.delete(restaurantAnalyticsTable).where(inArray(restaurantAnalyticsTable.restaurantId, branchIds));
        await db.delete(restaurantsTable).where(inArray(restaurantsTable.id, branchIds));
      }
      await db.delete(ownerAccountsTable).where(eq(ownerAccountsTable.id, ownerId));
    }
  } finally {
    await new Promise<void>((resolve, reject) => server?.close((error) => error ? reject(error) : resolve()));
  }
});
