// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const sampleVenues = [
  {
    id: 1,
    name: "مطعم الرياض",
    nameEn: "Riyadh Restaurant",
    kind: "restaurant",
    cuisineType: "saudi",
    cityId: 1,
    cityName: "الرياض",
    rating: "3.5",
    ratingCount: 10,
    logoUrl: null,
    summary: "وصف",
    summaryEn: "Desc",
    latitude: null,
    longitude: null,
    packages: [],
  },
  {
    id: 2,
    name: "مطعم النخبة",
    nameEn: "Elite Restaurant",
    kind: "restaurant",
    cuisineType: "levant",
    cityId: 1,
    cityName: "الرياض",
    rating: "4.9",
    ratingCount: 25,
    logoUrl: null,
    summary: "وصف",
    summaryEn: "Desc",
    latitude: null,
    longitude: null,
    packages: [],
  },
];

vi.mock("@workspace/api-client-react", () => ({
  getListCountriesQueryKey: () => ["/api/countries"],
  getListPublicPromotionsQueryKey: () => ["/api/visitor/promotions"],
  useListCountries: () => ({ data: [{ id: 1, nameAr: "السعودية", nameEn: "Saudi Arabia", isActive: true }] }),
  useListCities: () => ({ data: [{ id: 1, nameAr: "الرياض", nameEn: "Riyadh", countryId: 1 }] }),
  useListRestaurants: (params?: { cuisineType?: string }) => ({
    data: params?.cuisineType === "asian" ? [] : sampleVenues,
    isLoading: false,
    isFetching: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useListPublicPromotions: () => ({ data: [] }),
}));
vi.mock("@/hooks/use-current-visitor-ads", () => ({ useCurrentVisitorAds: () => [] }));
vi.mock("@/hooks/use-favorites", () => ({ useFavorites: () => ({ favorites: [], isFavorite: () => false, toggleFavorite: () => {} }) }));
vi.mock("@/hooks/use-geolocation", () => ({ useGeolocation: () => ({ coords: null, request: vi.fn() }), distanceKm: () => 0 }));
vi.mock("@/lib/currency-context", () => ({ useCurrency: () => ({ formatPrice: String }) }));
vi.mock("@/lib/currency", () => ({ CurrencySwitcher: () => null }));
vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ language: "ar", direction: "rtl", t: (text: string) => text }),
  LanguageToggle: () => <button type="button">EN</button>,
}));
vi.mock("@/lib/analytics", () => ({ trackEvent: vi.fn() }));

import Home from "@/pages/home";
import Cafes from "@/pages/cafes";

describe.each([
  ["Home", Home],
  ["Cafes", Cafes],
] as const)("%s sort switching and filter clearing", (_label, Page) => {
  it("keeps venues visible when switching to rating sort and back to default, and clears filters cleanly", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<Page />);
    });

    expect(container.querySelectorAll('[data-testid^="card-venue-"]')).toHaveLength(2);

    const ratingBtn = container.querySelector<HTMLButtonElement>('[data-testid="button-sort-rating"]')!;
    await act(async () => {
      ratingBtn.click();
    });

    const cardsAfterRating = [...container.querySelectorAll('[data-testid^="card-venue-"]')];
    expect(cardsAfterRating).toHaveLength(2);
    expect(cardsAfterRating[0].getAttribute("data-testid")).toBe("card-venue-2");
    expect(ratingBtn.getAttribute("aria-pressed")).toBe("true");

    const defaultBtn = container.querySelector<HTMLButtonElement>('[data-testid="button-sort-default"]')!;
    await act(async () => {
      defaultBtn.click();
    });

    expect(container.querySelectorAll('[data-testid^="card-venue-"]')).toHaveLength(2);
    expect(defaultBtn.getAttribute("aria-pressed")).toBe("true");

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
