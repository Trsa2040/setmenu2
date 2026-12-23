import { and, eq, gte, lte, ne, sql } from "drizzle-orm";
import { adsTable, db } from "@workspace/db";

export const PRIORITY_LIMIT = 5;
export type AdPlacement = "page" | "map" | "priority";
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function ensureAdPlacementsSchema() {
  await db.execute(sql`ALTER TABLE set_menu_ads ADD COLUMN IF NOT EXISTS placement text NOT NULL DEFAULT 'page'`);
  await db.execute(sql`ALTER TABLE set_menu_ads ADD COLUMN IF NOT EXISTS approved_start_date date`);
  await db.execute(sql`ALTER TABLE set_menu_ads ADD COLUMN IF NOT EXISTS approved_end_date date`);
  await db.execute(sql`ALTER TABLE set_menu_ad_invoices ADD COLUMN IF NOT EXISTS placement text NOT NULL DEFAULT 'page'`);
  await db.execute(sql`ALTER TABLE set_menu_ad_invoices ADD COLUMN IF NOT EXISTS is_complimentary boolean NOT NULL DEFAULT false`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_ads_placement_schedule ON set_menu_ads (placement, city_id, kind, start_date, end_date) WHERE status = 'active'`);
}

/** Inclusive calendar intervals; disjoint reservations must not consume the same slot. */
export function exceedsPriorityCapacity(ranges: { startDate: string; endDate: string }[], start: string, end: string, limit = PRIORITY_LIMIT) {
  const nextDay = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const events = new Map<string, number>();
  for (const range of [...ranges, { startDate: start, endDate: end }]) {
    const from = range.startDate > start ? range.startDate : start;
    const to = range.endDate < end ? range.endDate : end;
    if (to < from) continue;
    events.set(from, (events.get(from) ?? 0) + 1);
    const after = nextDay(to);
    events.set(after, (events.get(after) ?? 0) - 1);
  }
  let active = 0;
  for (const [, delta] of [...events].sort(([a], [b]) => a.localeCompare(b))) {
    active += delta;
    if (active > limit) return true;
  }
  return false;
}

export async function priorityCapacityError(tx: Transaction, ad: {
  id?: number; restaurantId: number; cityId: number; kind: string; placement: string; startDate: string; endDate: string;
}) {
  if (ad.placement !== "priority") return null;
  // Serialize all reservation changes in the same city and section, including future dates.
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`priority:${ad.cityId}:${ad.kind}`}))`);
  const rows = await tx.select({ restaurantId: adsTable.restaurantId, startDate: adsTable.startDate, endDate: adsTable.endDate })
    .from(adsTable).where(and(
      eq(adsTable.placement, "priority"), eq(adsTable.cityId, ad.cityId), eq(adsTable.kind, ad.kind),
      eq(adsTable.status, "active"), eq(adsTable.isActive, true),
      lte(adsTable.startDate, ad.endDate), gte(adsTable.endDate, ad.startDate),
      ...(ad.id ? [ne(adsTable.id, ad.id)] : []),
    ));
  if (rows.some(row => row.restaurantId === ad.restaurantId)) return "يوجد ظهور أول نشط لهذه المنشأة خلال الفترة نفسها";
  return exceedsPriorityCapacity(rows, ad.startDate, ad.endDate)
    ? `اكتمل حد الظهور الأول (${PRIORITY_LIMIT} منشآت) لهذه المدينة والقسم خلال الفترة المحددة`
    : null;
}

export function priorityRankSql(day: string) {
  return sql`COALESCE((
    SELECT MIN(b.slot_order)
    FROM ad_daily_bookings b
    INNER JOIN ad_placement_configs c ON c.id = b.config_id
    INNER JOIN set_menu_ads priority_ad ON priority_ad.id = b.ad_id
    WHERE b.restaurant_id = set_menu_restaurants.id
      AND c.placement_type = 'FIRST_APPEARANCE'
      AND b.booking_date = ${day}::date
      AND b.status = 'CONFIRMED'
      AND b.slot_order IS NOT NULL
      AND priority_ad.city_id = set_menu_restaurants.city_id
      AND priority_ad.kind = set_menu_restaurants.kind
      AND priority_ad.placement = 'priority'
      AND priority_ad.status = 'active'
      AND priority_ad.is_active = true
      AND priority_ad.start_date <= ${day}::date
      AND priority_ad.end_date >= ${day}::date
  ), 9999) ASC`;
}
