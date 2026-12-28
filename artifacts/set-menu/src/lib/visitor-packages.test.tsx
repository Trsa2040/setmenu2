import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Ad, MealPackage } from "@workspace/api-client-react";

const fx = vi.hoisted(() => ({ language: "ar", restaurants: [] as unknown[], ads: [] as unknown[] }));
vi.mock("@workspace/api-client-react", () => ({
  getListCountriesQueryKey: () => ["/api/countries"],
  getListPublicPromotionsQueryKey: () => ["/api/visitor/promotions"],
  useListPublicPromotions: () => ({ data: undefined }),
  useListCountries: () => ({ data: [] }),
  useListCities: () => ({ data: [] }),
  useListRestaurants: () => ({ data: fx.restaurants, isLoading: false }),
  useGetRestaurant: () => ({ data: fx.restaurants[0], isLoading: false, isError: false }),
  getGetRestaurantQueryKey: (id: number) => ["/api/restaurants", id],
  useRecordRestaurantEvent: () => ({ mutate: () => {} }),
  useRateRestaurant: () => ({ mutate: () => {} }),
}));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({}) }));
vi.mock("@/components/visitor-auth", () => ({ useVisitorAuth: () => ({ requireVerification: () => {} }) }));
vi.mock("@/hooks/use-current-visitor-ads", () => ({ useCurrentVisitorAds: () => fx.ads }));
vi.mock("@/hooks/use-favorites", () => ({ useFavorites: () => ({ favorites: [9], clearFavorites: () => {}, isFavorite: () => true, toggleFavorite: () => {} }) }));
vi.mock("@/hooks/use-geolocation", () => ({ useGeolocation: () => ({}), distanceKm: () => 0 }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: () => {} }) }));
vi.mock("@/lib/currency-context", () => ({ useCurrency: () => ({ countries: [], formatPrice: (n: number, c?: string) => `${n} ${c ?? "DEF"}` }) }));
vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ language: fx.language, direction: fx.language === "ar" ? "rtl" : "ltr", t: (s: string) => s }),
}));
import { groupPackages, isPopulatedPackage, keyStep, packageText, swipeStep, visitorText } from "./visitor-packages";
import Home from "@/pages/home";
import { Router, Route } from "wouter";
import Favorites from "@/pages/favorites";
import RestaurantDetail from "@/pages/restaurant-detail";
import { PackageCardRow, VisitorAdCard } from "@/components/package-viewer";
const render = (Page: React.ComponentType = Home) => renderToStaticMarkup(<Router ssrPath="/"><Page /></Router>);

const pkg = (o: Partial<MealPackage>): MealPackage => ({ id: 1, restaurantId: 9, mealType: "lunch", title: "غداء", imageUrl: "/a.jpg", price: 12.5, shortDescription: "", isActive: true, ...o });

describe("package predicate", () => {
  it("rejects inactive, blank title, missing image and non-positive or invalid price", () => {
    expect(isPopulatedPackage(pkg({}))).toBe(true);
    expect(isPopulatedPackage(pkg({ title: " ", titleEn: "Lunch" }))).toBe(true);
    for (const bad of [{ isActive: false }, { title: " ", titleEn: " " }, { imageUrl: " " }, { price: 0 }, { price: NaN }, { price: -3 }]) {
      expect(isPopulatedPackage(pkg(bad))).toBe(false);
    }
  });
  it("keeps all packages of a category and drops empty categories", () => {
    const groups = groupPackages([pkg({ id: 1 }), pkg({ id: 2 }), pkg({ id: 3, mealType: "dinner", isActive: false })], ["breakfast", "lunch", "dinner"]);
    expect(groups).toHaveLength(1);
    expect(groups[0].packages.map((p) => p.id)).toEqual([1, 2]);
    expect(groupPackages([pkg({ mealType: "coffee" })], ["breakfast", "evening"]).map((g) => g.mealType)).toEqual(["coffee"]);
  });
  it("uses authored English and Latin digits", () => {
    const p = pkg({ title: "وجبة ١٢", titleEn: "Meal 12", shortDescription: "وصف ٣", shortDescriptionEn: "Desc 3", ingredients: "أرز، دجاج ٢", ingredientsEn: null });
    expect(packageText(p, "en")).toEqual({ title: "Meal 12", description: "Desc 3", components: "أرز، دجاج 2" });
    expect(packageText(p, "ar")).toEqual({ title: "وجبة 12", description: "وصف 3", components: "أرز، دجاج 2" });
  });
});

describe("authored visitor text", () => {
  it("uses the other authored language only when the selected field is blank", () => {
    expect(visitorText("وصف ١٢", "English 12", "en")).toBe("English 12");
    expect(visitorText("وصف ١٢", " ", "en")).toBe("وصف 12");
    expect(visitorText(" ", "English ۱۲", "ar")).toBe("English 12");
  });
});

describe("navigation helpers", () => {
  it("maps swipes and arrows by direction", () => {
    expect(swipeStep(-80, 5, "ltr")).toBe(1);
    expect(swipeStep(80, 5, "rtl")).toBe(1);
    expect(swipeStep(20, 0, "ltr")).toBe(0);
    expect(swipeStep(60, 120, "ltr")).toBe(0);
    expect(keyStep("ArrowLeft", "rtl")).toBe(1);
    expect(keyStep("ArrowRight", "ltr")).toBe(1);
  });
});

describe("listing rendering", () => {
  const venue = { id: 9, name: "مطعم", rating: "4.2", ratingCount: 3, kind: "restaurant",
    packages: [pkg({ id: 1, title: "أولى", ingredients: "مكون طويل جدا" }), pkg({ id: 2, title: "ثانية" }), pkg({ id: 3, mealType: "dinner", isActive: false })] };
  it.each([
    ["ar", "restaurant"], ["en", "restaurant"], ["ar", "cafe"], ["en", "cafe"],
  ])("uses the shared orange accent in %s %s details with accessible icon-only email", (language, kind) => {
    fx.language = language;
    fx.restaurants = [{ ...venue, kind, email: "contact@example.test", phone: "0500000000", googleMapsUrl: "https://maps.google.com", menuItems: [{ id: 1, name: "طبق", price: 10 }], venueGallery: [{ url: "/original.jpg" }] }];
    fx.ads = [{ id: 5, title: "عرض", imageUrl: "", description: "تفاصيل" }];
    vi.stubGlobal("sessionStorage", { getItem: () => null });
    try {
      const html = renderToStaticMarkup(<Router ssrPath="/restaurant/9"><Route path="/restaurant/:id"><RestaurantDetail /></Route></Router>);
      const email = html.match(/<a[^>]*data-testid="link-venue-email"[^>]*>[\s\S]*?<\/a>/)?.[0];
      expect(email).toContain('href="mailto:contact@example.test"');
      expect(email).toContain(language === "en" ? 'aria-label="Email venue"' : 'aria-label="مراسلة المنشأة بالبريد الإلكتروني"');
      expect(email).toContain("<svg");
      expect(email).not.toContain("<span");
      expect(email).not.toContain(">contact@example.test<");
      expect(html).toContain('data-testid="venue-contact-actions"');
      expect(html).toContain('data-testid="button-detail-call"');
      expect(html).toContain('data-testid="button-detail-location"');
      expect(html).toContain(`dir="${language === "en" ? "ltr" : "rtl"}"`);
      expect(html).toContain("bg-primary/10 text-primary");
      expect(html).toContain("focus-visible:ring-primary");
      expect(html).not.toMatch(/(?:bg|text|fill|border|from|to)-(?:amber|orange|emerald|red|green|indigo|rose)-/);
      expect(html).toContain('src="/original.jpg"');
      expect(html).not.toContain("grayscale");
      expect(html).toContain('data-testid="card-package-1"');
      expect(html).toContain('data-testid="card-package-2"');
      expect(html).not.toContain('data-testid="package-stack-back"');
    } finally { vi.unstubAllGlobals(); }
  });
  it("favorites stacks packages behind one category button outside venue links without placeholders", () => {
    fx.language = "ar"; fx.restaurants = [venue]; fx.ads = [];
    const html = render(Favorites);
    expect(html).toContain('data-testid="card-package-1"');
    expect(html).not.toContain('data-testid="card-package-2"');
    expect(html).toContain('data-testid="package-stack-back"');
    expect(html).toContain('data-testid="badge-package-count-1"');
    expect(html).not.toContain('data-testid="card-package-3"');
    expect(html).not.toContain("غير متاح");
    expect(html).toContain("مكون طويل جدا");
    expect(html).not.toMatch(/<a[^>]*>(?:(?!<\/a>).)*card-package/s);
    expect(html).not.toMatch(/<a[^>]*>(?:(?!<\/a>).)*<button/s);
  });
  it("renders a venue with a populated offer package without losing its category or viewer launch button", () => {
    fx.language = "ar";
    fx.restaurants = [{ ...venue, summary: "وصف المنشأة", menuItems: [], packages: [pkg({ id: 7, mealType: "offer", title: "عرض غداء" })] }];
    fx.ads = [];
    vi.stubGlobal("sessionStorage", { getItem: () => null });
    try {
      const html = renderToStaticMarkup(<Router ssrPath="/restaurant/9"><Route path="/restaurant/:id"><RestaurantDetail /></Route></Router>);
      expect(html).toContain("عروض خاصة");
      expect(html).toContain("عرض غداء");
      expect(html).toContain('data-testid="card-package-7"');
    } finally { vi.unstubAllGlobals(); }
  });
  it("shows ad text inside the image and never presents the advertising cost as an offer price", () => {
    fx.language = "en"; fx.restaurants = [];
    fx.ads = [
      { id: 5, restaurantId: 9, imageUrl: "/ad.jpg", title: "عرض", titleEn: "Offer 2", description: "و", descriptionEn: "Full description", price: 500, currency: "AED" },
      { id: 6, restaurantId: 9, imageUrl: "/ad.jpg", title: "عرض", description: "", price: 0 },
    ];
    const html = render();
    expect(html).toContain("Offer 2");
    expect(html).toContain("Full description");
    expect(html.replace(/<[^>]+>/g, "")).not.toContain("500");
    expect(html).not.toContain('data-testid="text-ad-price-5"');
    expect(html).not.toContain('data-testid="text-ad-price-6"');
    expect(html).toContain('data-testid="ad-image-overlay-5"');
  });
  it("preserves package photo framing with a smooth scrim and two-line compact summary", () => {
    fx.language = "ar";
    const packages = [pkg({ ingredients: "النص الكامل للمكونات", shortDescription: "وصف مفصل" })];
    const listing = renderToStaticMarkup(<PackageCardRow packages={packages} mealType="lunch" onOpen={() => {}} />);
    const detail = renderToStaticMarkup(<PackageCardRow packages={packages} mealType="lunch" labelMode="title" onOpen={() => {}} />);
    for (const html of [listing, detail]) {
      expect(html).toContain("width:200px;aspect-ratio:3/4");
      expect(html).toContain("object-cover");
      expect(html).toContain("النص الكامل للمكونات");
      expect(html).toContain("وصف مفصل");
      expect(html).toContain('data-testid="package-image-overlay-1"');
      expect(html).toContain("line-clamp-2");
      expect(html).toContain('data-testid="package-card-summary-1"');
      expect(html).toContain('data-visitor-image-state="loading"');
      expect(html).not.toContain('data-testid="package-card-scrim-1"');
    }
    expect(detail).toContain("rounded-[1.5rem] shadow-lg");
  });
  it("keeps venue ad photos at their original height instead of adopting listing aspect ratios", () => {
    const ad: Ad = { id: 5, restaurantId: 9, cityId: 1, kind: "restaurant", imageUrl: "/ad.jpg", title: "عرض", description: "الوصف كامل", price: 0, startDate: "2026-11-01", endDate: "2026-11-30", status: "active", isActive: true };
    const html = renderToStaticMarkup(<Router ssrPath="/"><VisitorAdCard ad={ad} venueDetail /></Router>);
    expect(html).toContain("h-40");
    expect(html).not.toContain("aspect-[16/7]");
    expect(html).toContain("object-cover");
    expect(html).toContain("الوصف كامل");
  });
});
