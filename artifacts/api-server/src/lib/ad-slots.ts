import { and, asc, eq, gte, inArray, lte, ne, sql } from "drizzle-orm";
import {
  adDailyBookingsTable,
  adPlacementConfigsTable,
  adSlotAuditLogsTable,
  adsTable,
  db,
} from "@workspace/db";
import { addDays, businessDate } from "./billing-calendar";

export type AdPlacementSlotType = "FIRST_APPEARANCE" | "PAGE";
export type AdBookingStatus = "CONFIRMED" | "WAITLISTED" | "CANCELLED";
export type DayState = "AVAILABLE" | "LIMITED" | "FULL";

export interface DayAvailability {
  date: string;
  maxSlots: number;
  bookedCount: number;
  availableCount: number;
  openSlots: number[];
  waitlistCount: number;
  state: DayState;
}

export interface AvailabilityResponse {
  placementType: AdPlacementSlotType;
  placementKey: string;
  canBookFullRange: boolean;
  days: DayAvailability[];
  suggestedSlots: number[];
}

export interface AdSlotSummary {
  todaySlot: number | null;
  nextSlot: number | null;
  confirmedDays: number;
  waitlistedDays: number;
  bookingStatus: "CONFIRMED" | "WAITLISTED" | "MIXED" | null;
}

export const DEFAULT_MAX_SLOTS = 3;
const MAX_BOOKING_RANGE_DAYS = 366;

type DbExecutor = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

export function placementToSlotType(placement: string): AdPlacementSlotType | null {
  if (placement === "priority" || placement === "FIRST_APPEARANCE") return "FIRST_APPEARANCE";
  if (placement === "page" || placement === "PAGE") return "PAGE";
  return null;
}

export function buildPlacementKey(cityId: number, kind: string): string {
  return `city:${cityId}:kind:${kind}`;
}

export function enumerateDates(startDate: string, endDate: string): string[] {
  const start = startDate.slice(0, 10);
  const end = endDate.slice(0, 10);
  if (end < start) return [];
  const dates: string[] = [];
  let cursor = start;
  for (let i = 0; i < MAX_BOOKING_RANGE_DAYS && cursor <= end; i++) {
    dates.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return dates;
}

export async function ensureAdSlotsSchema(): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS ad_placement_configs (
      id serial PRIMARY KEY,
      placement_type text NOT NULL CHECK (placement_type IN ('FIRST_APPEARANCE', 'PAGE')),
      placement_key varchar(100) NOT NULL,
      max_slots integer NOT NULL DEFAULT 3 CHECK (max_slots > 0),
      created_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT uq_ad_placement_configs_type_key UNIQUE (placement_type, placement_key)
    )
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS ad_daily_bookings (
      id serial PRIMARY KEY,
      config_id integer NOT NULL REFERENCES ad_placement_configs(id),
      ad_id integer NOT NULL REFERENCES set_menu_ads(id) ON DELETE CASCADE,
      restaurant_id integer NOT NULL REFERENCES set_menu_restaurants(id),
      booking_date date NOT NULL,
      slot_order integer,
      status text NOT NULL CHECK (status IN ('CONFIRMED', 'WAITLISTED', 'CANCELLED')),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT uq_active_slot UNIQUE (config_id, booking_date, slot_order) DEFERRABLE INITIALLY DEFERRED
    )
  `);

  await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_ad_daily_bookings_config_date_status ON ad_daily_bookings (config_id, booking_date, status)`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_ad_daily_bookings_ad_id ON ad_daily_bookings (ad_id)`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_ad_daily_bookings_restaurant_date ON ad_daily_bookings (restaurant_id, booking_date)`);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS ad_slot_audit_logs (
      id serial PRIMARY KEY,
      config_id integer NOT NULL REFERENCES ad_placement_configs(id),
      booking_date date NOT NULL,
      actor_id text NOT NULL,
      action varchar(40) NOT NULL,
      reason text,
      diff_json jsonb NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `);

  await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_ad_slot_audit_logs_config_date ON ad_slot_audit_logs (config_id, booking_date)`);

  await backfillActiveAdBookings();
}

async function backfillActiveAdBookings(): Promise<void> {
  const today = businessDate();
  const activeAds = await db
    .select({
      id: adsTable.id,
      restaurantId: adsTable.restaurantId,
      cityId: adsTable.cityId,
      kind: adsTable.kind,
      placement: adsTable.placement,
      startDate: adsTable.startDate,
      endDate: adsTable.endDate,
    })
    .from(adsTable)
    .where(and(
      sql`${adsTable.placement} IN ('priority', 'page')`,
      eq(adsTable.status, "active"),
      eq(adsTable.isActive, true),
      gte(adsTable.endDate, today),
      sql`NOT EXISTS (
        SELECT 1 FROM ad_daily_bookings b
        WHERE b.ad_id = ${adsTable.id} AND b.status IN ('CONFIRMED', 'WAITLISTED')
      )`,
    ))
    .orderBy(asc(adsTable.createdAt), asc(adsTable.id));

  for (const ad of activeAds) {
    const fromDay = ad.startDate > today ? ad.startDate : today;
    await db.transaction(async (tx) => {
      await bookAdSlotsForRange(tx, {
        adId: ad.id,
        restaurantId: ad.restaurantId,
        cityId: ad.cityId,
        kind: ad.kind,
        placement: ad.placement,
        startDate: fromDay,
        endDate: ad.endDate,
        actorId: "system:backfill",
      });
    });
  }
}

export async function ensurePlacementConfig(
  executor: DbExecutor,
  placementType: AdPlacementSlotType,
  placementKey: string,
  defaultMaxSlots = DEFAULT_MAX_SLOTS,
): Promise<{ id: number; placementType: AdPlacementSlotType; placementKey: string; maxSlots: number }> {
  await executor
    .insert(adPlacementConfigsTable)
    .values({
      placementType,
      placementKey,
      maxSlots: defaultMaxSlots,
    })
    .onConflictDoNothing();

  const [row] = await executor
    .select()
    .from(adPlacementConfigsTable)
    .where(and(
      eq(adPlacementConfigsTable.placementType, placementType),
      eq(adPlacementConfigsTable.placementKey, placementKey),
    ))
    .limit(1);

  return {
    id: row.id,
    placementType: row.placementType as AdPlacementSlotType,
    placementKey: row.placementKey,
    maxSlots: row.maxSlots,
  };
}

export async function bookAdSlotsForRange(
  tx: DbExecutor,
  input: {
    adId: number;
    restaurantId: number;
    cityId: number;
    kind: string;
    placement: string;
    startDate: string;
    endDate: string;
    actorId: string;
  },
): Promise<
  | { error: string; booked?: undefined }
  | {
      error?: undefined;
      booked: boolean;
      confirmedDays: number;
      waitlistedDays: number;
      firstSlotOrder: number | null;
    }
> {
  const placementType = placementToSlotType(input.placement);
  if (!placementType) {
    return { booked: false, confirmedDays: 0, waitlistedDays: 0, firstSlotOrder: null };
  }

  const dates = enumerateDates(input.startDate, input.endDate);
  if (dates.length === 0) {
    return { error: "فترة الإعلان غير صالحة" };
  }

  const placementKey = buildPlacementKey(input.cityId, input.kind);
  const config = await ensurePlacementConfig(tx, placementType, placementKey, DEFAULT_MAX_SLOTS);

  // Serialize concurrent bookings on the same placement scope.
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`ad_slot_cfg:${config.id}`}))`);

  // Cancel any existing bookings for this same adId before re-booking.
  const existingForAd = await tx
    .select({ id: adDailyBookingsTable.id })
    .from(adDailyBookingsTable)
    .where(and(
      eq(adDailyBookingsTable.adId, input.adId),
      inArray(adDailyBookingsTable.status, ["CONFIRMED", "WAITLISTED"]),
    ))
    .limit(1);
  if (existingForAd.length > 0) {
    await cancelAdBookingsAndRebalance(tx, {
      adId: input.adId,
      actorId: input.actorId,
      reason: "إعادة جدولة حجوزات الإعلان",
    });
  }

  // Prevent the same venue from holding two ads in the same placement scope on overlapping dates.
  const [sameVenueOverlap] = await tx
    .select({ id: adDailyBookingsTable.id })
    .from(adDailyBookingsTable)
    .where(and(
      eq(adDailyBookingsTable.configId, config.id),
      eq(adDailyBookingsTable.restaurantId, input.restaurantId),
      ne(adDailyBookingsTable.adId, input.adId),
      inArray(adDailyBookingsTable.status, ["CONFIRMED", "WAITLISTED"]),
      gte(adDailyBookingsTable.bookingDate, dates[0]),
      lte(adDailyBookingsTable.bookingDate, dates[dates.length - 1]),
    ))
    .limit(1);

  if (sameVenueOverlap) {
    const label = placementType === "FIRST_APPEARANCE" ? "ظهور أول" : "إعلان صفحة";
    return { error: `يوجد ${label} نشط أو في قائمة الانتظار لهذه المنشأة خلال الفترة نفسها` };
  }

  let confirmedDays = 0;
  let waitlistedDays = 0;
  let firstSlotOrder: number | null = null;

  for (const bookingDate of dates) {
    const dayRows = await tx
      .select()
      .from(adDailyBookingsTable)
      .where(and(
        eq(adDailyBookingsTable.configId, config.id),
        eq(adDailyBookingsTable.bookingDate, bookingDate),
        inArray(adDailyBookingsTable.status, ["CONFIRMED", "WAITLISTED"]),
      ))
      .for("update");

    const usedSlots = new Set<number>(
      dayRows
        .filter((b) => b.status === "CONFIRMED" && b.slotOrder !== null)
        .map((b) => b.slotOrder as number),
    );

    let assignedSlot: number | null = null;
    for (let slot = 1; slot <= config.maxSlots; slot++) {
      if (!usedSlots.has(slot)) {
        assignedSlot = slot;
        break;
      }
    }

    const status: AdBookingStatus = assignedSlot !== null ? "CONFIRMED" : "WAITLISTED";
    if (status === "CONFIRMED") {
      confirmedDays++;
      if (firstSlotOrder === null) firstSlotOrder = assignedSlot;
    } else {
      waitlistedDays++;
    }

    await tx.insert(adDailyBookingsTable).values({
      configId: config.id,
      adId: input.adId,
      restaurantId: input.restaurantId,
      bookingDate,
      slotOrder: assignedSlot,
      status,
    });

    await tx.insert(adSlotAuditLogsTable).values({
      configId: config.id,
      bookingDate,
      actorId: input.actorId,
      action: "AUTO_ASSIGN",
      reason: null,
      diffJson: {
        adId: input.adId,
        restaurantId: input.restaurantId,
        assignedSlot,
        status,
      },
    });
  }

  return {
    booked: true,
    confirmedDays,
    waitlistedDays,
    firstSlotOrder,
  };
}

export async function cancelAdBookingsAndRebalance(
  tx: DbExecutor,
  input: { adId: number; actorId: string; reason: string },
): Promise<{ cancelledCount: number; promotedAdIds: number[] }> {
  const targets = await tx
    .select()
    .from(adDailyBookingsTable)
    .where(and(
      eq(adDailyBookingsTable.adId, input.adId),
      inArray(adDailyBookingsTable.status, ["CONFIRMED", "WAITLISTED"]),
    ));

  if (targets.length === 0) {
    return { cancelledCount: 0, promotedAdIds: [] };
  }

  const promotedByAd = new Map<number, { restaurantId: number; dates: string[] }>();

  // Group by (configId, bookingDate)
  const dayKeys = new Map<string, { configId: number; bookingDate: string; targetIds: Set<number> }>();
  for (const row of targets) {
    const key = `${row.configId}:${row.bookingDate}`;
    let entry = dayKeys.get(key);
    if (!entry) {
      entry = { configId: row.configId, bookingDate: row.bookingDate, targetIds: new Set<number>() };
      dayKeys.set(key, entry);
    }
    entry.targetIds.add(row.id);
  }

  // Lock configs in deterministic order to prevent deadlocks
  const uniqueConfigIds = [...new Set(targets.map((t) => t.configId))].sort((a, b) => a - b);
  const configMap = new Map<number, { id: number; maxSlots: number }>();
  for (const configId of uniqueConfigIds) {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`ad_slot_cfg:${configId}`}))`);
    const [cfg] = await tx
      .select({ id: adPlacementConfigsTable.id, maxSlots: adPlacementConfigsTable.maxSlots })
      .from(adPlacementConfigsTable)
      .where(eq(adPlacementConfigsTable.id, configId))
      .limit(1);
    if (cfg) configMap.set(configId, cfg);
  }

  for (const { configId, bookingDate, targetIds } of dayKeys.values()) {
    const config = configMap.get(configId);
    if (!config) continue;

    const bookings = await tx
      .select()
      .from(adDailyBookingsTable)
      .where(and(
        eq(adDailyBookingsTable.configId, configId),
        eq(adDailyBookingsTable.bookingDate, bookingDate),
        inArray(adDailyBookingsTable.status, ["CONFIRMED", "WAITLISTED"]),
      ))
      .for("update");

    // Mark target rows as CANCELLED with slot_order = null
    for (const id of targetIds) {
      await tx
        .update(adDailyBookingsTable)
        .set({ status: "CANCELLED", slotOrder: null, updatedAt: new Date() })
        .where(eq(adDailyBookingsTable.id, id));
    }

    const confirmed = bookings
      .filter((b) => !targetIds.has(b.id) && b.status === "CONFIRMED")
      .sort((a, b) => (a.slotOrder ?? 999) - (b.slotOrder ?? 999) || a.id - b.id);

    const waitlist = bookings
      .filter((b) => !targetIds.has(b.id) && b.status === "WAITLISTED")
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id - b.id);

    const promotedThisDay: Array<{ bookingId: number; adId: number; restaurantId: number }> = [];
    while (confirmed.length < config.maxSlots && waitlist.length > 0) {
      const next = waitlist.shift()!;
      next.status = "CONFIRMED";
      confirmed.push(next);
      promotedThisDay.push({ bookingId: next.id, adId: next.adId, restaurantId: next.restaurantId });
      const info = promotedByAd.get(next.adId) ?? { restaurantId: next.restaurantId, dates: [] };
      info.dates.push(bookingDate);
      promotedByAd.set(next.adId, info);
    }

    // Contiguous renumbering 1..N (deferred unique constraint handles in-tx swaps safely)
    for (let idx = 0; idx < confirmed.length; idx++) {
      const item = confirmed[idx];
      const newSlot = idx + 1;
      await tx
        .update(adDailyBookingsTable)
        .set({ status: "CONFIRMED", slotOrder: newSlot, updatedAt: new Date() })
        .where(eq(adDailyBookingsTable.id, item.id));
    }

    for (const promoted of promotedThisDay) {
      const finalSlot = confirmed.findIndex((c) => c.id === promoted.bookingId) + 1;
      await tx.insert(adSlotAuditLogsTable).values({
        configId,
        bookingDate,
        actorId: input.actorId,
        action: "PROMOTE_FROM_WAITLIST",
        reason: input.reason,
        diffJson: {
          promotedBookingId: promoted.bookingId,
          promotedAdId: promoted.adId,
          restaurantId: promoted.restaurantId,
          assignedSlot: finalSlot,
        },
      });
    }

    await tx.insert(adSlotAuditLogsTable).values({
      configId,
      bookingDate,
      actorId: input.actorId,
      action: "CANCEL",
      reason: input.reason,
      diffJson: {
        cancelledAdId: input.adId,
        cancelledBookingIds: [...targetIds],
        activeCount: confirmed.length,
        promotedCount: promotedThisDay.length,
      },
    });
  }

  // Notify each venue whose waitlisted ad was promoted
  for (const [promotedAdId, info] of promotedByAd.entries()) {
    const sortedDates = [...info.dates].sort();
    const rangeLabel = sortedDates.length === 1
      ? sortedDates[0]
      : `${sortedDates[0]} → ${sortedDates[sortedDates.length - 1]} (${sortedDates.length} أيام)`;
    const subject = "تمت ترقية إعلانك من قائمة الانتظار | Your ad was promoted from the waitlist";
    const body = `أصبح لديك خانة مؤكدة لإعلانك (#${promotedAdId}) للفترة: ${rangeLabel} بعد شغور خانة.\n\n---\n\nYour advertisement (#${promotedAdId}) has been promoted from the waitlist to a confirmed slot for: ${rangeLabel}.`;
    await tx.execute(sql`
      INSERT INTO set_menu_branch_messages (restaurant_id, subject, body, is_read)
      VALUES (${info.restaurantId}, ${subject}, ${body}, false)
    `);
  }

  return {
    cancelledCount: targets.length,
    promotedAdIds: [...promotedByAd.keys()],
  };
}

export async function getFiveDayAvailability(input: {
  placement: string;
  cityId: number;
  kind: string;
  fromDate?: string;
}): Promise<AvailabilityResponse | null> {
  const placementType = placementToSlotType(input.placement);
  if (!placementType) return null;

  const placementKey = buildPlacementKey(input.cityId, input.kind);
  const startDay = input.fromDate && /^\d{4}-\d{2}-\d{2}$/.test(input.fromDate)
    ? input.fromDate
    : businessDate();
  const dates = Array.from({ length: 5 }, (_, idx) => addDays(startDay, idx));

  const [config] = await db
    .select()
    .from(adPlacementConfigsTable)
    .where(and(
      eq(adPlacementConfigsTable.placementType, placementType),
      eq(adPlacementConfigsTable.placementKey, placementKey),
    ))
    .limit(1);

  const maxSlots = config?.maxSlots ?? DEFAULT_MAX_SLOTS;

  const bookings = config
    ? await db
        .select({
          bookingDate: adDailyBookingsTable.bookingDate,
          slotOrder: adDailyBookingsTable.slotOrder,
          status: adDailyBookingsTable.status,
        })
        .from(adDailyBookingsTable)
        .where(and(
          eq(adDailyBookingsTable.configId, config.id),
          gte(adDailyBookingsTable.bookingDate, dates[0]),
          lte(adDailyBookingsTable.bookingDate, dates[dates.length - 1]),
          inArray(adDailyBookingsTable.status, ["CONFIRMED", "WAITLISTED"]),
        ))
    : [];

  const byDate = new Map<string, Array<{ slotOrder: number | null; status: string }>>();
  for (const b of bookings) {
    const dayKey = String(b.bookingDate).slice(0, 10);
    const list = byDate.get(dayKey) ?? [];
    list.push(b);
    byDate.set(dayKey, list);
  }

  const days: DayAvailability[] = dates.map((date) => {
    const rows = byDate.get(date) ?? [];
    const usedSlots = new Set<number>(
      rows
        .filter((r) => r.status === "CONFIRMED" && r.slotOrder !== null)
        .map((r) => r.slotOrder as number),
    );
    const openSlots: number[] = [];
    for (let slot = 1; slot <= maxSlots; slot++) {
      if (!usedSlots.has(slot)) openSlots.push(slot);
    }
    const bookedCount = usedSlots.size;
    const availableCount = openSlots.length;
    const waitlistCount = rows.filter((r) => r.status === "WAITLISTED").length;
    const state: DayState =
      availableCount === maxSlots
        ? "AVAILABLE"
        : availableCount > 0
          ? "LIMITED"
          : "FULL";
    return {
      date,
      maxSlots,
      bookedCount,
      availableCount,
      openSlots,
      waitlistCount,
      state,
    };
  });

  const canBookFullRange = days.every((d) => d.availableCount > 0);
  const suggestedSlots = [...new Set(
    days
      .map((d) => d.openSlots[0])
      .filter((slot): slot is number => typeof slot === "number"),
  )].sort((a, b) => a - b);

  return {
    placementType,
    placementKey,
    canBookFullRange,
    days,
    suggestedSlots,
  };
}

export async function getAdSlotSummaries(
  adIds: number[],
  today = businessDate(),
): Promise<Record<number, AdSlotSummary>> {
  if (adIds.length === 0) return {};

  const rows = await db
    .select({
      adId: adDailyBookingsTable.adId,
      bookingDate: adDailyBookingsTable.bookingDate,
      slotOrder: adDailyBookingsTable.slotOrder,
      status: adDailyBookingsTable.status,
    })
    .from(adDailyBookingsTable)
    .where(and(
      inArray(adDailyBookingsTable.adId, adIds),
      inArray(adDailyBookingsTable.status, ["CONFIRMED", "WAITLISTED"]),
      gte(adDailyBookingsTable.bookingDate, today),
    ))
    .orderBy(asc(adDailyBookingsTable.bookingDate));

  const map: Record<number, AdSlotSummary> = {};
  for (const row of rows) {
    let summary = map[row.adId];
    if (!summary) {
      summary = {
        todaySlot: null,
        nextSlot: null,
        confirmedDays: 0,
        waitlistedDays: 0,
        bookingStatus: null,
      };
      map[row.adId] = summary;
    }
    const dateStr = String(row.bookingDate).slice(0, 10);
    if (row.status === "CONFIRMED" && row.slotOrder !== null) {
      summary.confirmedDays++;
      if (dateStr === today) summary.todaySlot = row.slotOrder;
      if (summary.nextSlot === null) summary.nextSlot = row.slotOrder;
    } else if (row.status === "WAITLISTED") {
      summary.waitlistedDays++;
    }
  }

  for (const summary of Object.values(map)) {
    if (summary.confirmedDays > 0 && summary.waitlistedDays > 0) {
      summary.bookingStatus = "MIXED";
    } else if (summary.confirmedDays > 0) {
      summary.bookingStatus = "CONFIRMED";
    } else if (summary.waitlistedDays > 0) {
      summary.bookingStatus = "WAITLISTED";
    }
  }

  return map;
}
