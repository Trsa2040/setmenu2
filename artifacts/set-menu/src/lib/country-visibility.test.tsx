import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { countryFilterState } from "./country-visibility";

const fixtures = vi.hoisted(() => ({
  language: "ar",
  countries: undefined as undefined | { id: number; nameAr: string; nameEn: string; isActive: boolean }[],
}));
vi.mock("@workspace/api-client-react", () => ({
  getListCountriesQueryKey: () => ["/api/countries"],
  useListCountries: () => ({ data: fixtures.countries }),
  useListCities: () => ({ data: [] }),
  useListRestaurants: () => ({ data: [], isLoading: false }),
}));
vi.mock("@/hooks/use-current-visitor-ads", () => ({ useCurrentVisitorAds: () => [] }));
vi.mock("@/hooks/use-favorites", () => ({ useFavorites: () => ({ isFavorite: () => false, toggleFavorite: () => {} }) }));
vi.mock("@/hooks/use-geolocation", () => ({ useGeolocation: () => ({}), distanceKm: () => 0 }));
vi.mock("@/lib/currency-context", () => ({ useCurrency: () => ({ formatPrice: String }) }));
vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ language: fixtures.language, direction: fixtures.language === "ar" ? "rtl" : "ltr", t: (text: string) => text }),
}));
import Home from "@/pages/home";
import Cafes from "@/pages/cafes";

const visible = { id: 1, nameAr: "السعودية", nameEn: "Saudi Arabia", isActive: true };
const hidden = { id: 2, nameAr: "الكويت", nameEn: "Kuwait", isActive: false };

describe("country filter state", () => {
  it("has no visible controls during loading, for empty results or all hidden countries", () => {
    for (const countries of [undefined, [], [hidden]]) {
      expect(countryFilterState(countries, undefined, undefined).showCountries).toBe(false);
    }
  });
  it("offers only visible countries", () => {
    expect(countryFilterState([visible, hidden], 1, 3).visibleCountries).toEqual([visible]);
  });
  it("clears country and dependent city immediately when the selected country is hidden or removed", () => {
    for (const countries of [[hidden], [], [{ ...visible, isActive: false }]]) {
      expect(countryFilterState(countries, 1, 3)).toMatchObject({ countryId: undefined, cityId: undefined, invalidCountry: true });
    }
  });
  it("preserves valid country/city filters and city-only searches", () => {
    expect(countryFilterState([visible], 1, 3)).toMatchObject({ countryId: 1, cityId: 3, invalidCountry: false });
    expect(countryFilterState([], undefined, 3).cityId).toBe(3);
  });
  it("does not discard a selection before the first countries response", () => {
    expect(countryFilterState(undefined, 1, 3).invalidCountry).toBe(false);
  });
  it("supports hiding all and showing one again without changing source records", () => {
    const countries = [visible, hidden];
    expect(countryFilterState(countries.map((c) => ({ ...c, isActive: false })), 1, 3).showCountries).toBe(false);
    expect(countryFilterState(countries, undefined, undefined).showCountries).toBe(true);
    expect(countries).toEqual([visible, hidden]);
  });
});

describe.each([["restaurants", Home], ["cafes", Cafes]] as const)("%s country selector rendering", (_name, Page) => {
  for (const language of ["ar", "en"]) {
    it(`removes the complete mobile/desktop controls and wrapper in ${language} when empty, hidden or loading`, () => {
      fixtures.language = language;
      for (const countries of [undefined, [], [hidden]]) {
        fixtures.countries = countries;
        const html = renderToStaticMarkup(<Page />);
        expect(html).not.toContain('data-testid="button-country-select-');
        expect(html).not.toContain('data-testid="country-select-desktop"');
        expect(html).not.toContain(language === "en" ? ">Countries<" : ">دول<");
        expect(html).toContain(language === "en" ? "Cities" : "مدن");
      }
    });
    it(`restores both controls when a country is visible in ${language}`, () => {
      fixtures.language = language;
      fixtures.countries = [visible, hidden];
      const html = renderToStaticMarkup(<Page />);
      expect(html).toContain('data-testid="button-country-select-mobile"');
      expect(html).toContain('data-testid="button-country-select-desktop"');
      expect(html).toContain(language === "en" ? "Countries" : "دول");
    });
  }
});
