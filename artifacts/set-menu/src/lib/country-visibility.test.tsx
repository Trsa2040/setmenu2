// @vitest-environment jsdom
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
  getListPublicPromotionsQueryKey: () => ["/api/visitor/promotions"],
  useListCountries: () => ({ data: fixtures.countries }),
  useListCities: () => ({ data: [] }),
  useListRestaurants: () => ({ data: [], isLoading: false }),
  useListPublicPromotions: () => ({ data: [] }),
}));
vi.mock("@/hooks/use-current-visitor-ads", () => ({ useCurrentVisitorAds: () => [] }));
vi.mock("@/hooks/use-favorites", () => ({ useFavorites: () => ({ isFavorite: () => false, toggleFavorite: () => {} }) }));
vi.mock("@/hooks/use-geolocation", () => ({ useGeolocation: () => ({}), distanceKm: () => 0 }));
vi.mock("@/lib/currency-context", () => ({ useCurrency: () => ({ formatPrice: String }) }));
vi.mock("@/lib/currency", () => ({
  CurrencySwitcher: ({ compact, className }: { compact?: boolean; className?: string }) => (
    <div data-testid="currency-switcher" data-compact={String(!!compact)} className={className}>SAR</div>
  ),
}));
vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ language: fixtures.language, direction: fixtures.language === "ar" ? "rtl" : "ltr", t: (text: string) => text }),
  LanguageToggle: ({ compact, className }: { compact?: boolean; className?: string }) => (
    <button data-testid="language-toggle" data-compact={String(!!compact)} className={className}>EN</button>
  ),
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

describe("compact mobile visitor layouts", () => {
  it.each(["ar", "en"])("keeps both pages' header and filter layouts consistent in %s", (language) => {
    fixtures.language = language;
    fixtures.countries = [visible];
    const headerClasses: string[] = [];
    for (const Page of [Home, Cafes]) {
      const host = document.createElement("div");
      host.innerHTML = renderToStaticMarkup(<Page />);
      const bar = host.querySelector<HTMLElement>('[data-testid="visitor-mobile-top-bar"]')!;
      headerClasses.push(bar.className);
      const headerRow = bar.querySelector('[data-testid="visitor-mobile-header-row"]')!;
      expect(bar.classList.contains("top-0")).toBe(true);
      const searchInput = headerRow.querySelector("input");
      expect(searchInput).not.toBeNull();
      expect(searchInput?.classList.contains("h-9")).toBe(true);
      expect(bar.querySelector('[data-testid="button-city-select-mobile"]')).toBeNull();
      const controlsRow = host.querySelector<HTMLElement>('[data-testid="visitor-mobile-controls-row"]')!;
      expect(controlsRow).not.toBeNull();
      const controlsGrid = controlsRow.firstElementChild as HTMLElement;
      expect(controlsGrid.classList.contains("auto-cols-fr")).toBe(true);
      expect(controlsRow.querySelector('[data-testid="button-city-select-mobile"]')).not.toBeNull();
      expect(controlsRow.querySelector('[data-testid="language-toggle"]')).not.toBeNull();
      expect(controlsRow.querySelector('[data-testid="currency-switcher"]')).not.toBeNull();
      const row = host.querySelector<HTMLElement>('[data-testid="visitor-filter-sort-row"]')!;
      expect(row.classList.contains("flex")).toBe(true);
      expect(row.classList.contains("flex-wrap")).toBe(false);
      expect(row.children).toHaveLength(2);
      expect(row.children[0].querySelector('[data-testid="button-category-select"]')).not.toBeNull();
      expect(row.children[1].querySelectorAll('[data-testid^="button-sort-"]')).toHaveLength(3);
      expect(row.querySelector('[data-testid="button-sort-default"]')?.getAttribute("aria-pressed")).toBe("true");
      const heading = [...host.querySelectorAll("h2")].find((element) => element.textContent?.startsWith("تصفية"));
      expect(heading).toBeUndefined();
      expect(row.classList.contains("md:block")).toBe(false);
      expect(row.classList.contains("justify-between")).toBe(true);
    }
    expect(new Set(headerClasses).size).toBe(1);
  });
});
