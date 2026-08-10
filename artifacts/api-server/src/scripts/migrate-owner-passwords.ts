/**
 * One-time migration: hash any plaintext passwords in set_menu_owner_accounts.
 * Safe to re-run — already-hashed rows are skipped.
 */
import bcrypt from "bcrypt";
import { eq } from "drizzle-orm";
import { db, ownerAccountsTable } from "@workspace/db";

const BCRYPT_RE = /^\$2[ab]\$/;

async function main() {
  const rows = await db
    .select({ id: ownerAccountsTable.id, passwordHash: ownerAccountsTable.passwordHash })
    .from(ownerAccountsTable);
  console.log(`Found ${rows.length} owner account(s).`);

  let migrated = 0;
  for (const row of rows) {
    if (BCRYPT_RE.test(row.passwordHash)) {
      console.log(`  id=${row.id} — already bcrypt, skipping`);
      continue;
    }
    const newHash = await bcrypt.hash(row.passwordHash, 12);
    await db
      .update(ownerAccountsTable)
      .set({ passwordHash: newHash })
      .where(eq(ownerAccountsTable.id, row.id));
    console.log(`  id=${row.id} — migrated to bcrypt`);
    migrated++;
  }
  console.log(`Done. Migrated ${migrated} row(s).`);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
