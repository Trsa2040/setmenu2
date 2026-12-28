// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fixtures = vi.hoisted(() => ({
  language: "ar",
  countries: [{ id: 1, nameAr: "بلد الاختبار", nameEn: "Test country", flagEmoji: "", isActive: true }],
  lastCountryId: undefined as number | undefined,
  requestCache: undefined as string | undefined,
  refreshInterval: undefined as unknown,
  empty: [] as never[],
}));
vi.mock("@workspace/api-client-react", async () => {
  const { useQuery } = await import("@tanstack/react-query");
  return {
    getListCountriesQueryKey: () => ["/api/countries"],
    getListPublicPromotionsQueryKey: () => ["/api/visitor/promotions"],
    useListCountries: (options: { query: Record<string, unknown>; request?: { cache?: string } }) => {
      fixtures.requestCache = options.request?.cache;
      fixtures.refreshInterval = options.query.refetchInterval;
      return useQuery({ ...options.query, queryKey: ["/api/countries"], queryFn: async () => structuredClone(fixtures.countries) });
    },
    useListCities: () => ({ data: fixtures.empty }),
    useListPublicPromotions: () => ({ data: fixtures.empty }),
    useListRestaurants: (params?: { countryId?: number }) => {
      fixtures.lastCountryId = params?.countryId;
      return { data: fixtures.empty, isLoading: false };
    },
  };
});
vi.mock("@/hooks/use-current-visitor-ads", () => ({ useCurrentVisitorAds: () => fixtures.empty }));
vi.mock("@/hooks/use-favorites", () => ({ useFavorites: () => ({ isFavorite: () => false, toggleFavorite: () => {} }) }));
vi.mock("@/hooks/use-geolocation", () => ({ useGeolocation: () => ({}), distanceKm: () => 0 }));
vi.mock("@/lib/currency", () => ({ CurrencySwitcher: () => null }));
vi.mock("@/lib/currency-context", () => ({ useCurrency: () => ({ formatPrice: String }) }));
vi.mock("@/lib/i18n", () => ({
  LanguageToggle: () => null,
  useLanguage: () => ({ language: fixtures.language, direction: fixtures.language === "ar" ? "rtl" : "ltr", t: (text: string) => text }),
}));
import Home from "@/pages/home";
import Cafes from "@/pages/cafes";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let host: HTMLDivElement;
let root: Root;
let client: QueryClient;
beforeEach(() => {
  fixtures.countries = [{ id: 1, nameAr: "بلد الاختبار", nameEn: "Test country", flagEmoji: "", isActive: true }];
  fixtures.lastCountryId = undefined;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(["/api/countries"], structuredClone(fixtures.countries));
});
afterEach(async () => {
  await act(async () => root.unmount());
  client.clear();
  host.remove();
});
const settle = async (action: () => void | Promise<void>) => {
  await act(async () => { await action(); await new Promise((resolve) => setTimeout(resolve, 30)); });
};
const mobile = () => host.querySelector<HTMLButtonElement>('[data-testid="button-country-select-mobile"]');

// On phones the country control lives inside the header menu.
const menuButton = () => host.querySelector<HTMLButtonElement>('[data-testid="button-mobile-visitor-menu"]')!;
const openMenu = () => settle(() => { if (menuButton().getAttribute("aria-expanded") !== "true") menuButton().click(); });
describe.each([["restaurants", Home], ["cafes", Cafes]] as const)("%s live country visibility", (_name, Page) => {
  it.each(["ar", "en"])("removes the whole control and open menu after hide, and restores it after show in %s", async (language) => {
    fixtures.language = language;
    await settle(() => root.render(<QueryClientProvider client={client}><Page /></QueryClientProvider>));
    await openMenu();
    expect(mobile()).not.toBeNull();
    expect(fixtures.requestCache).toBe("no-store");
    expect(fixtures.refreshInterval).toBe(30_000);
    await settle(() => mobile()!.click());
    const countryName = language === "en" ? "Test country" : "بلد الاختبار";
    const option = [...host.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.trim() === countryName);
    expect(option).toBeDefined();
    await settle(() => option!.click());
    expect(fixtures.lastCountryId).toBe(1);
    await openMenu();
    await settle(() => mobile()!.click());
    fixtures.countries = fixtures.countries.map((country) => ({ ...country, isActive: false }));
    await settle(() => client.invalidateQueries({ queryKey: ["/api/countries"] }));
    expect(mobile()).toBeNull();
    expect(host.querySelector('[data-testid="country-select-desktop"]')).toBeNull();
    expect(host.textContent).not.toContain(countryName);
    expect(fixtures.lastCountryId).toBeUndefined();
    expect(host.textContent).toContain(language === "en" ? "Cities" : "مدن");
    fixtures.countries = fixtures.countries.map((country) => ({ ...country, isActive: true }));
    await settle(() => client.invalidateQueries({ queryKey: ["/api/countries"] }));
    await openMenu();
    expect(mobile()).not.toBeNull();
    expect(host.querySelector('[data-testid="button-country-select-desktop"]')).not.toBeNull();
  });
});
