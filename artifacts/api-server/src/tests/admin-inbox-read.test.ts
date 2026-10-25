import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { pool } from "@workspace/db";

const state = vi.hoisted(() => ({
  database: null as NodePgDatabase<Record<string, unknown>> | null,
  audit: vi.fn(),
}));

vi.mock("@workspace/db", async (original) => {
  const actual = await original<typeof import("@workspace/db")>();
  return {
    ...actual,
    db: new Proxy({}, {
      get: (_target, key) => {
        if (!state.database) throw new Error("Isolated test database not ready");
        const value = Reflect.get(state.database, key);
        return typeof value === "function" ? value.bind(state.database) : value;
      },
    }),
  };
});
vi.mock("../middlewares/requireAdmin", () => ({
  requireAdmin: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock("../lib/adminAuditLog", () => ({
  logAudit: state.audit,
}));

import router from "../routes/admin";

async function connectTestDatabase() {
  return pool.connect();
}
let connection: Awaited<ReturnType<typeof connectTestDatabase>>;
let server: Server;
let base: string;
beforeAll(async () => {
  connection = await connectTestDatabase();
  await connection.query("BEGIN");
  // Session-local shadow tables: no customer rows are ever read or marked.
  // Deliberately omit updated_at to exercise the older supported schema.
  await connection.query(`CREATE TEMP TABLE set_menu_owner_to_admin_messages (
    id integer PRIMARY KEY, restaurant_id integer NOT NULL, subject text NOT NULL,
    body text NOT NULL, is_read boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
  ) ON COMMIT DROP`);
  await connection.query("CREATE TEMP TABLE set_menu_restaurants (id integer PRIMARY KEY, name text) ON COMMIT DROP");
  await connection.query("INSERT INTO set_menu_restaurants VALUES (10, 'Isolated QA')");
  await connection.query(`INSERT INTO set_menu_owner_to_admin_messages (id, restaurant_id, subject, body)
    VALUES (1, 10, 'First', 'Body'), (2, 10, 'Second', 'Body'), (3, 10, 'Third', 'Body')`);
  state.database = drizzle(connection);
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    Object.assign(req, { log: { error: vi.fn() } });
    next();
  });
  app.use("/api", router);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No test listener");
  base = `http://127.0.0.1:${address.port}`;
});

describe("Admin read receipts on the legacy message schema", () => {
  it("persists one read and returns an idempotent repeat without updated_at", async () => {
    const first = await fetch(`${base}/api/admin/messages/inbox/1/read`, { method: "PATCH" });
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ id: 1, isRead: true, restaurantName: "Isolated QA" });
    const repeat = await fetch(`${base}/api/admin/messages/inbox/1/read`, { method: "PATCH" });
    expect(repeat.status).toBe(200);
    expect(await repeat.json()).toMatchObject({ id: 1, isRead: true });
  });
  it("does not falsely fail a committed read when audit logging fails", async () => {
    state.audit.mockRejectedValueOnce(new Error("Audit unavailable"));
    const response = await fetch(`${base}/api/admin/messages/inbox/2/read`, { method: "PATCH" });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ id: 2, isRead: true });
  });
  it("marks all remaining rows and survives a secondary audit failure", async () => {
    state.audit.mockRejectedValueOnce(new Error("Audit unavailable"));
    const response = await fetch(`${base}/api/admin/messages/inbox/read-all`, { method: "PATCH" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, markedCount: 1 });
    const rows = await connection.query("SELECT count(*)::int AS unread FROM set_menu_owner_to_admin_messages WHERE NOT is_read");
    expect(rows.rows[0].unread).toBe(0);
    const repeat = await fetch(`${base}/api/admin/messages/inbox/read-all`, { method: "PATCH" });
    expect(await repeat.json()).toEqual({ ok: true, markedCount: 0 });
  });
  it("reports a missing message instead of claiming success", async () => {
    const response = await fetch(`${base}/api/admin/messages/inbox/999/read`, { method: "PATCH" });
    expect(response.status).toBe(404);
  });
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  if (connection) {
    await connection.query("ROLLBACK");
    connection.release();
  }
});
