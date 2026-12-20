import type { MealPackage, PublicPromotion, RestaurantCard } from "@workspace/api-client-react";
import { isPopulatedPackage } from "@/lib/visitor-packages";
import { adDay } from "@/lib/ad-schedule";

export type LatLng = { lat: number; lng: number };
export type MappedVenue = RestaurantCard & { position: LatLng };

const NUM = /^\s*-?\d{1,3}(?:\.\d+)?\s*$/;

/** Only real stored coordinates qualify. Blank, 0/0, out of range and malformed values are rejected. */
export function venueCoordinates(v: Pick<RestaurantCard, "latitude" | "longitude">): LatLng | null {
  const la = typeof v.latitude === "number" ? String(v.latitude) : v.latitude;
  const lo = typeof v.longitude === "number" ? String(v.longitude) : v.longitude;
  if (typeof la !== "string" || typeof lo !== "string" || !NUM.test(la) || !NUM.test(lo)) return null;
  const lat = Number(la), lng = Number(lo);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  if (lat === 0 && lng === 0) return null;
  return { lat, lng };
}

export function mappableVenues(list: RestaurantCard[]): MappedVenue[] {
  const out: MappedVenue[] = [];
  for (const v of list) {
    const position = venueCoordinates(v);
    if (position) out.push({ ...v, position });
  }
  return out;
}

export function activePackage(v: Pick<RestaurantCard, "packages">): MealPackage | null {
  return (v.packages ?? []).find(isPopulatedPackage) ?? null;
}

export type KindFilter = "all" | "restaurant" | "cafe";
export type MapFilters = { cityId: number | null; kind: KindFilter; cuisine: string | null };

export function cuisineKey(v: Pick<RestaurantCard, "cuisineType">): string | null {
  const c = v.cuisineType?.trim();
  return c ? c : null;
}

export function filterVenues<T extends RestaurantCard>(list: T[], f: MapFilters): T[] {
  return list.filter((v) =>
    (f.cityId == null || v.cityId === f.cityId)
    && (f.kind === "all" || v.kind === f.kind)
    && (f.cuisine == null || cuisineKey(v) === f.cuisine));
}

export function haversineKm(a: LatLng, b: LatLng): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function sortByDistance<T extends MappedVenue>(list: T[], from: LatLng): (T & { distanceKm: number })[] {
  return list.map((v) => ({ ...v, distanceKm: haversineKm(from, v.position) }))
    .sort((a, b) => a.distanceKm - b.distanceKm || a.id - b.id);
}

/** Inclusive on both ends, compared as Asia/Riyadh business days. */
export function isPromotionActiveOn(p: Pick<PublicPromotion, "startDate" | "endDate">, today: string): boolean {
  const s = adDay(p.startDate ?? ""), e = adDay(p.endDate ?? "");
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  return iso.test(s) && iso.test(e) && s <= today && e >= today;
}

export function mapPromotedIds(promos: PublicPromotion[], today: string): Set<number> {
  return new Set(promos.filter((p) => p.placement === "map" && isPromotionActiveOn(p, today)).map((p) => p.restaurantId));
}

export type Bounds = { south: number; west: number; north: number; east: number };
export function venueBounds(list: { position: LatLng }[]): Bounds | null {
  if (!list.length) return null;
  let south = 90, north = -90, west = 180, east = -180;
  for (const { position: p } of list) {
    south = Math.min(south, p.lat); north = Math.max(north, p.lat);
    west = Math.min(west, p.lng); east = Math.max(east, p.lng);
  }
  return { south, west, north, east };
}
