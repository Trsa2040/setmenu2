import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pool } from "@workspace/db";
import { expect, it } from "vitest";

it("tags implicit historical currencies as USD and defaults new rows to SAR without repricing on reruns", async () => {
  const schema = `currency_history_${randomUUID().replaceAll("-", "")}`;
  const client = await pool.connect();
  const ddl = (await readFile(new URL("../../assets/billing-schema.sql", import.meta.url), "utf8"))
    .split("-- Null preserves legacy publication")[0];
  const tables = ["set_menu_ads", "set_menu_ad_invoices", "set_menu_agreements"];
  try {
    await client.query(`CREATE SCHEMA ${schema}`);
    await client.query(`SET search_path TO ${schema}`);
    for (const table of tables) {
      await client.query(`CREATE TABLE ${table} (id integer PRIMARY KEY, amount integer NOT NULL)`);
      await client.query(`INSERT INTO ${table} VALUES (1, 125)`);
    }
    await client.query(ddl);
    for (const table of tables) {
      await client.query(`INSERT INTO ${table} (id, amount) VALUES (2, 90)`);
      await client.query(`INSERT INTO ${table} (id, amount, currency) VALUES (3, 75, 'USD')`);
    }
    await client.query(ddl);
    for (const table of tables) {
      expect((await client.query(`SELECT id, amount, currency FROM ${table} ORDER BY id`)).rows).toEqual([
        { id: 1, amount: 125, currency: "USD" },
        { id: 2, amount: 90, currency: "SAR" },
        { id: 3, amount: 75, currency: "USD" },
      ]);
    }
  } finally {
    await client.query("RESET search_path");
    await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    client.release();
  }
});
