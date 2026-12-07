import { describe, expect, it } from "vitest";
import type { PublicPromotion, RestaurantCard } from "@workspace/api-client-react";
import { filterVenues, isPromotionActiveOn, mapPromotedIds, mappableVenues, sortByDistance, venueBounds, venueCoordinates } from "./map-filters";

const v = (o: Partial<RestaurantCard>): RestaurantCard => ({
  id: 1, cityId: 1, cityNameAr: "الرياض", kind: "restaurant", name: "x", logoUrl: "", summary: "", phone: "",
  googleMapsUrl: "", rating: "4.2", ratingCount: 3, packages: [], latitude: "24.7", longitude: "46.6", ...o,
});

describe("map coordinate eligibility", () => {
  it("rejects missing, blank, malformed, 0/0 and out-of-range values", () => {
    expect(venueCoordinates({ latitude: null, longitude: "46" })).toBeNull();
    expect(venueCoordinates({ latitude: "", longitude: "" })).toBeNull();
    expect(venueCoordinates({ latitude: "abc", longitude: "46" })).toBeNull();
    expect(venueCoordinates({ latitude: "0", longitude: "0" })).toBeNull();
    expect(venueCoordinates({ latitude: "95", longitude: "46" })).toBeNull();
    expect(venueCoordinates({ latitude: "24.71", longitude: "46.67" })).toEqual({ lat: 24.71, lng: 46.67 });
  });
  it("never fabricates positions for unmapped venues", () => {
    expect(mappableVenues([v({ id: 1 }), v({ id: 2, latitude: null })]).map((x) => x.id)).toEqual([1]);
    expect(venueBounds([])).toBeNull();
  });
});

describe("map filters", () => {
  const list = [v({ id: 1, kind: "cafe", cityId: 2, cuisineType: "Coffee" }), v({ id: 2, cityId: 1, cuisineType: "Najdi" })];
  it("filters by city, kind and cuisine", () => {
    expect(filterVenues(list, { cityId: 2, kind: "all", cuisine: null }).map((x) => x.id)).toEqual([1]);
    expect(filterVenues(list, { cityId: null, kind: "restaurant", cuisine: null }).map((x) => x.id)).toEqual([2]);
    expect(filterVenues(list, { cityId: null, kind: "all", cuisine: "Coffee" }).map((x) => x.id)).toEqual([1]);
  });
  it("sorts nearest first", () => {
    const m = mappableVenues([v({ id: 1, latitude: "21.5", longitude: "39.2" }), v({ id: 2 })]);
    expect(sortByDistance(m, { lat: 24.7, lng: 46.6 }).map((x) => x.id)).toEqual([2, 1]);
  });
});

describe("map promotions", () => {
  const p = (o: Partial<PublicPromotion>): PublicPromotion => ({ restaurantId: 7, cityId: 1, kind: "restaurant", placement: "map", startDate: "2026-01-01", endDate: "2026-01-10T00:00:00.000Z", ...o });
  it("is inclusive and expires after the last Riyadh day", () => {
    expect(isPromotionActiveOn(p({}), "2026-01-10")).toBe(true);
    expect(isPromotionActiveOn(p({}), "2026-01-11")).toBe(false);
    expect(isPromotionActiveOn(p({}), "2025-12-31")).toBe(false);
  });
  it("only counts map placement", () => {
    expect([...mapPromotedIds([p({}), p({ restaurantId: 8, placement: "page" })], "2026-01-05")]).toEqual([7]);
  });
});
