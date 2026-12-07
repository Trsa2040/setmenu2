import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ location: "/", language: "ar", favorites: [] as number[] }));
vi.mock("wouter", () => ({
  useLocation: () => [state.location],
  Link: ({ children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <a {...props}>{children}</a>,
}));
vi.mock("@/hooks/use-favorites", () => ({ useFavorites: () => ({ favorites: state.favorites }) }));
vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ language: state.language, direction: state.language === "ar" ? "rtl" : "ltr", t: (text: string) => text }),
  LanguageToggle: ({ compact, className }: { compact?: boolean; className?: string }) => <button data-testid="language-toggle" data-compact={String(!!compact)} className={className}>Language</button>,
}));
vi.mock("@/lib/currency", () => ({
  CurrencySwitcher: ({ compact, className }: { compact?: boolean; className?: string }) => <button data-testid="currency-switcher" data-compact={String(!!compact)} className={className}>SAR</button>,
}));
import { VisitorLayout } from "./layout";

it("shares the existing orange brand palette on every visitor route without a venue override", () => {
  for (const location of ["/", "/cafes", "/restaurant/357", "/favorites", "/contact"]) {
    state.location = location;
    const html = renderToStaticMarkup(<VisitorLayout>Visitor page</VisitorLayout>);
    expect(html).toContain('data-testid="visitor-layout"');
    expect(html).not.toMatch(/\[--(?:primary|ring|accent):/);
    expect(html).toContain("bg-primary text-primary-foreground");
  }
});

describe.each(["ar", "en"])("visitor preference placement in %s", (language) => {
  it.each(["/", "/cafes", "/favorites", "/contact"])("keeps one shared preference pair in the same responsive header on %s", (location) => {
    state.location = location;
    state.language = language;
    const html = renderToStaticMarkup(<VisitorLayout>Listing</VisitorLayout>);
    for (const id of ["language-toggle", "currency-switcher"]) {
      expect(html.match(new RegExp(`data-testid="${id}"`, "g"))).toHaveLength(1);
      expect(html).toContain(`data-testid="${id}" data-compact="true"`);
    }
    expect(html).toContain(`dir="${language === "ar" ? "rtl" : "ltr"}"`);
    expect(html).toContain('data-testid="visitor-header-inner"');
    expect(html).toContain("max-w-7xl mx-auto grid h-16 grid-cols-[auto_minmax(0,1fr)_auto]");
    expect(html).toContain("items-center gap-2 px-4 lg:gap-6 lg:px-6");
    expect(html).toContain("col-start-3 flex w-28 shrink-0");
    expect(html).not.toContain("fixed top-4");
    expect(html).toContain('aria-current="page"');
  });
  it.each(["/restaurant/151"])("keeps preference controls off venue details at %s", (location) => {
    state.location = location;
    state.language = language;
    const html = renderToStaticMarkup(<VisitorLayout>Other visitor page</VisitorLayout>);
    expect(html).not.toContain('data-testid="language-toggle"');
    expect(html).not.toContain('data-testid="currency-switcher"');
  });
  it("keeps desktop tab geometry stable across active tabs and favorite counts", () => {
    state.language = language;
    const geometries: string[] = [];
    for (const location of ["/", "/cafes", "/favorites", "/contact"]) {
      for (const favorites of [[], [1], Array.from({ length: 100 }, (_, i) => i)]) {
        state.location = location;
        state.favorites = favorites;
        const html = renderToStaticMarkup(<VisitorLayout>Content</VisitorLayout>);
        const nav = html.match(/<nav[\s\S]*?<\/nav>/)?.[0] ?? "";
        const classes = [...nav.matchAll(/<a[^>]*class="([^"]+)"/g)].map(match =>
          match[1].replace(/text-primary|text-muted-foreground hover:text-foreground hover:bg-gray-100/g, "").trim());
        expect(classes).toHaveLength(4);
        expect(classes.every(value => value.includes("h-10") && value.includes("border border-transparent") && value.includes("font-bold"))).toBe(true);
        geometries.push(JSON.stringify(classes));
        if (favorites.length) {
          expect(nav).toContain("absolute -top-1 -end-1");
          expect(nav).toContain(favorites.length > 99 ? "99+" : "1");
        }
      }
    }
    expect(new Set(geometries).size).toBe(1);
    state.favorites = [];
  });
  it.each(["/", "/cafes", "/favorites", "/contact"])("keeps mobile active tabs borderless with an accessible focus ring on %s", (location) => {
    state.language = language;
    state.location = location;
    const html = renderToStaticMarkup(<VisitorLayout>Content</VisitorLayout>);
    const mobileNav = html.match(/<nav[^>]*data-testid="visitor-mobile-nav"[\s\S]*?<\/nav>/)?.[0] ?? "";
    expect(mobileNav).toBeTruthy();
    const tabs = [...mobileNav.matchAll(/<a[^>]*class="([^"]+)"[^>]*>/g)];
    expect(tabs).toHaveLength(4);
    for (const [, classes] of tabs) {
      expect(classes).toContain("border-0");
      expect(classes).toContain("outline-none");
      expect(classes).toContain("[-webkit-tap-highlight-color:transparent]");
      expect(classes).toContain("focus-visible:ring-primary/70");
      expect(classes).toContain("focus-visible:ring-inset");
    }
    expect(mobileNav.match(/aria-current="page"/g)).toHaveLength(1);
    expect(mobileNav.match(/bg-primary\/10/g)).toHaveLength(1);
  });
});
