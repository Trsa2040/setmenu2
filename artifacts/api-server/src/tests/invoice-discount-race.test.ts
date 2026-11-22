import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { adInvoicesTable, pool } from "@workspace/db";
import { expect, it } from "vitest";
import { calculateInvoiceDiscount, pendingInvoiceUpdate } from "../lib/invoice-discounts";

it("rechecks the confirmed amount after a concurrent discount releases its lock", async () => {
  // A private test schema lets two real connections contend on the same test
  // row. Neither connection can resolve this test invoice to a user table.
  const schema = `discount_race_${randomUUID().replaceAll("-", "")}`;
  const writer = await pool.connect();
  const settler = await pool.connect();
  let pendingSettlement: Promise<unknown> | undefined;
  try {
    await writer.query(`CREATE SCHEMA ${schema}`);
    await writer.query(`CREATE TABLE ${schema}.set_menu_ad_invoices
      (id integer PRIMARY KEY, amount integer NOT NULL, status text NOT NULL, discount jsonb)`);
    await Promise.all([writer.query(`SET search_path TO ${schema}`), settler.query(`SET search_path TO ${schema}`)]);
    await writer.query("INSERT INTO set_menu_ad_invoices VALUES (1, 100, 'pending', NULL)");
    const [{ pid }] = (await settler.query<{ pid: number }>("SELECT pg_backend_pid() AS pid")).rows;
    await writer.query("BEGIN");
    const writerDb = drizzle(writer);
    const setterDb = drizzle(settler);
    await writerDb.select({ id: adInvoicesTable.id }).from(adInvoicesTable)
      .where(and(eq(adInvoicesTable.id, 1), eq(adInvoicesTable.status, "pending"))).for("update");
    await writerDb.update(adInvoicesTable).set({ discount: calculateInvoiceDiscount(100, { method: "fixed", value: 5.5 }) })
      .where(eq(adInvoicesTable.id, 1));

    const competingPayment = setterDb.update(adInvoicesTable).set({ status: "paid" })
      .where(pendingInvoiceUpdate(adInvoicesTable, 1, "paid", 100)).returning({ id: adInvoicesTable.id }).execute();
    pendingSettlement = competingPayment;
    void competingPayment.catch(() => {});
    let waiting = false;
    for (let i = 0; i < 25 && !waiting; i++) {
      const result = await writer.query("SELECT pg_blocking_pids($1) @> ARRAY[pg_backend_pid()] AS waiting", [pid]);
      waiting = result.rows[0].waiting;
      if (!waiting) await setTimeout(15);
    }
    expect(waiting).toBe(true);
    await writer.query("COMMIT");
    expect(await competingPayment).toEqual([]);
    const settled = await setterDb.update(adInvoicesTable).set({ status: "paid" })
      .where(pendingInvoiceUpdate(adInvoicesTable, 1, "paid", 94.5)).returning({ id: adInvoicesTable.id });
    expect(settled).toEqual([{ id: 1 }]);
  } finally {
    try {
      await writer.query("ROLLBACK");
      await pendingSettlement?.catch(() => {});
      await writer.query(`DROP TABLE IF EXISTS ${schema}.set_menu_ad_invoices`);
      await writer.query(`DROP SCHEMA IF EXISTS ${schema}`);
    } finally {
      settler.release(true);
      writer.release(true);
    }
  }
}, 10000);
