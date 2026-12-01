import { db, visitorCurrencySettingsTable, countriesTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";

let ready: Promise<void> | undefined;
export async function visitorCurrencySettings() {
  if (!ready) ready = (async () => {
    await db.execute(sql`CREATE TABLE IF NOT EXISTS set_menu_visitor_currency_settings (
      id integer PRIMARY KEY, selector_visible boolean NOT NULL DEFAULT true, currencies jsonb NOT NULL
    )`);
    const countries = await db.select().from(countriesTable);
    const currencies = [...new Map(countries.map(c => [c.currencyCode, {
      code: c.currencyCode, nameAr: c.nameAr, nameEn: c.nameEn,
      rateFromUsd: Number(c.fallbackRateFromUsd), enabled: true,
    }])).values()];
    if (!currencies.some(c => c.code === "SAR")) currencies.push({
      code: "SAR", nameAr: "ريال سعودي", nameEn: "Saudi Riyal", rateFromUsd: 3.75, enabled: true,
    });
    await db.insert(visitorCurrencySettingsTable).values({ id: 1, currencies }).onConflictDoNothing();
  })().catch(error => { ready = undefined; throw error; });
  await ready;
  const [settings] = await db.select().from(visitorCurrencySettingsTable).where(eq(visitorCurrencySettingsTable.id, 1));
  if (!settings) throw new Error("Visitor currency settings unavailable");
  return settings;
}
