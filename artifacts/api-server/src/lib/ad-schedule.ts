import { adsTable } from "@workspace/db";
import { sql } from "drizzle-orm";

/** Ads use calendar days, not elapsed 24-hour periods or timestamp expiry. */
export function ownerAdStatusAt<T extends string>(ad: { status: T; endDate: string }, today: string): T | "ended" {
  return ad.status !== "deleted" && ad.endDate < today ? "ended" : ad.status;
}

/** Use the same effective status in WHERE so totals and pages agree with the response. */
export function ownerAdStatusSql(today: string) {
  return sql<string>`CASE WHEN ${adsTable.status} <> 'deleted' AND ${adsTable.endDate} < ${today}::date THEN 'ended' ELSE ${adsTable.status} END`;
}

export function withOwnerAdStatus<T extends { status: string; endDate: string; isActive: boolean }>(ad: T, today: string) {
  const status = ownerAdStatusAt(ad, today);
  return { ...ad, status, isActive: status === "active" && ad.isActive };
}
