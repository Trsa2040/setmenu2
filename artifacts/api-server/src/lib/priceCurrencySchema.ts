import { sql } from "drizzle-orm";
import { db } from "@workspace/db";

/** Preserve legacy values verbatim as USD; allow fractional prices without rounding. */
export async function ensurePriceCurrencySchema(): Promise<void> {
  await db.execute(sql`
    DO $$
    BEGIN
      ALTER TABLE set_menu_meal_packages ADD COLUMN IF NOT EXISTS currency_code text NOT NULL DEFAULT 'USD';
      ALTER TABLE set_menu_menu_items ADD COLUMN IF NOT EXISTS currency_code text NOT NULL DEFAULT 'USD';
      ALTER TABLE set_menu_meal_packages ALTER COLUMN currency_code SET DEFAULT 'SAR';
      ALTER TABLE set_menu_menu_items ALTER COLUMN currency_code SET DEFAULT 'SAR';
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema()
        AND table_name = 'set_menu_meal_packages' AND column_name = 'price' AND data_type = 'integer') THEN
        ALTER TABLE set_menu_meal_packages ALTER COLUMN price TYPE numeric(12,3) USING price::numeric;
      END IF;
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema()
        AND table_name = 'set_menu_menu_items' AND column_name = 'price' AND data_type = 'integer') THEN
        ALTER TABLE set_menu_menu_items ALTER COLUMN price TYPE numeric(12,3) USING price::numeric;
      END IF;
    END $$;
  `);
}
