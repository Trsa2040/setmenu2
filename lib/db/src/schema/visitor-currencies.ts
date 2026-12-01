import { boolean, integer, jsonb, pgTable } from "drizzle-orm/pg-core";

export const visitorCurrencySettingsTable = pgTable("set_menu_visitor_currency_settings", {
  id: integer("id").primaryKey(),
  selectorVisible: boolean("selector_visible").notNull().default(true),
  currencies: jsonb("currencies").notNull().$type<{
    code: string; nameAr: string; nameEn: string; rateFromUsd: number; enabled: boolean;
  }[]>(),
});
