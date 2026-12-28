import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";

const state = vi.hoisted(() => ({ ownerId: 0, generate: vi.fn() }));
vi.mock("@workspace/integrations-anthropic-ai", () => ({ anthropic: { messages: { create: state.generate } } }));
vi.mock("../middlewares/requireOwner", () => ({
  requireOwner: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock("../lib/ipRateLimiter", () => ({ allowRequest: () => true, ipKey: () => "test" }));
vi.mock("../lib/persistentRateLimiter", () => ({ allowPersistentRequest: async () => true }));
import aiRouter from "../routes/ai";

let server: Server;
let base: string;
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    Object.assign(req, { session: { ownerAccountId: state.ownerId || undefined }, log: { warn: vi.fn() } });
    next();
  });
  app.use(aiRouter);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No test server");
  base = `http://127.0.0.1:${address.port}`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

const suggest = () => fetch(`${base}/owner/ai/package-text`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ title: "فطور", titleEn: "", ingredients: "بيض", ingredientsEn: "" }),
});

describe("package text suggestion", () => {
  it("requires an owner before any billable call", async () => {
    state.ownerId = 0;
    expect((await suggest()).status).toBe(401);
    expect(state.generate).not.toHaveBeenCalled();
  });
  it("returns only the four bounded text fields", async () => {
    state.ownerId = 7;
    const reply = JSON.stringify({ title: "فطور", titleEn: "x".repeat(200), ingredients: "بيض", ingredientsEn: "Eggs", price: 1 });
    state.generate.mockResolvedValue({ content: [{ type: "text", text: "```json\n" + reply + "\n```" }] });
    const body = await (await suggest()).json() as Record<string, string>;
    expect(Object.keys(body)).toEqual(["title", "titleEn", "ingredients", "ingredientsEn"]);
    expect(body.titleEn).toHaveLength(100);
  });
  it("hides provider failures", async () => {
    state.ownerId = 7;
    state.generate.mockRejectedValue(new Error("secret provider detail"));
    const response = await suggest();
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("secret");
  });
});
