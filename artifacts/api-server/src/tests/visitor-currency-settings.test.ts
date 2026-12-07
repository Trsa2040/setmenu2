import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";

const fixture = vi.hoisted(() => ({
  settings: { id: 1, selectorVisible: true, currencies: [
    { code: "SAR", nameAr: "ريال سعودي", nameEn: "Saudi Riyal", rateFromUsd: 3.75, enabled: true },
    { code: "USD", nameAr: "دولار", nameEn: "Dollar", rateFromUsd: 1, enabled: false },
  ] },
  saved: null as any,
}));
vi.mock("../lib/visitor-currency-settings", () => ({
  visitorCurrencySettings: async () => fixture.settings,
}));
vi.mock("../lib/adminAuditLog", () => ({ logAudit: vi.fn() }));
vi.mock("@workspace/db", async importOriginal => {
  const original = await importOriginal<any>();
  return {
    ...original,
    db: {
      insert: () => ({ values: () => ({ onConflictDoUpdate: async () => {} }) }),
      select: () => ({ from: () => ({ orderBy: async () => [] }) }),
      update: () => ({ set: (data: any) => ({ where: async () => { fixture.saved = data; } }) }),
    },
  };
});
import router from "../routes/currency";
let server: Server, base: string;
beforeAll(async () => {
  const realFetch = fetch;
  vi.stubGlobal("fetch", (url: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) =>
    String(url).startsWith("https://open.er-api.com/")
      ? Promise.resolve(Response.json({ result: "success", rates: { SAR: 3.75, USD: 1 } }))
      : realFetch(url, init));
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    (req as any).session = {};
    const role = req.headers["x-test-role"];
    if (role) {
      (req as any).session.adminAccountId = 1;
      res.locals.currentAdmin = { id: 1, role, name: "Test", isActive: true };
    }
    next();
  });
  app.use(router);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as any).port}`;
});
afterAll(() => { server.close(); vi.unstubAllGlobals(); });
describe("Super Admin visitor currency settings", () => {
  it("publishes visibility separately from country visibility and retains hidden source rates", async () => {
    const response = await fetch(`${base}/visitor/currency-options`);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      selectorVisible: true,
      defaultCurrencyCode: "SAR",
      availableCurrencyCodes: ["SAR"],
      countries: [
        expect.objectContaining({ currencyCode: "SAR" }),
        expect.objectContaining({ currencyCode: "USD" }),
      ],
    });
  });
  it.each([undefined, "finance_manager", "verifier"])("denies edits by %s", async role => {
    const response = await fetch(`${base}/admin/visitor-currencies`, {
      method: "PATCH", headers: { "Content-Type": "application/json", ...(role ? { "x-test-role": role } : {}) },
      body: JSON.stringify(fixture.settings),
    });
    expect(response.status).toBe(role ? 403 : 401);
  });
  it("saves visibility and an added currency for Super Admin", async () => {
    const currencies = [...fixture.settings.currencies, { code: "EUR", nameAr: "يورو", nameEn: "Euro", rateFromUsd: 0.9, enabled: true }];
    const response = await fetch(`${base}/admin/visitor-currencies`, {
      method: "PATCH", headers: { "Content-Type": "application/json", "x-test-role": "super_admin" },
      body: JSON.stringify({ selectorVisible: false, currencies }),
    });
    expect(response.status).toBe(200);
    expect(fixture.saved).toEqual({ selectorVisible: false, currencies });
  });
  it.each([
    [{ code: "SAR", nameAr: "ريال", nameEn: "Riyal", rateFromUsd: -1, enabled: true }],
    [fixture.settings.currencies[0], fixture.settings.currencies[0]],
    [fixture.settings.currencies[1]],
    [fixture.settings.currencies[0]],
  ])("rejects invalid, duplicate, or removed source currencies", async (...currencies) => {
    const response = await fetch(`${base}/admin/visitor-currencies`, {
      method: "PATCH", headers: { "Content-Type": "application/json", "x-test-role": "super_admin" },
      body: JSON.stringify({ selectorVisible: true, currencies }),
    });
    expect(response.status).toBe(400);
  });
});
