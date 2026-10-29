import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

/** Additive and idempotent: never replace cities or delete historical data. */
export async function ensureLocalizationSchema(): Promise<void> {
  await db.execute(sql`ALTER TABLE set_menu_restaurants ADD COLUMN IF NOT EXISTS city_en text`);
  await db.execute(sql`ALTER TABLE set_menu_ads ADD COLUMN IF NOT EXISTS title_en text`);
  await db.execute(sql`ALTER TABLE set_menu_ads ADD COLUMN IF NOT EXISTS description_en text`);
}
