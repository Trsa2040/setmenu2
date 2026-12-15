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
import { VisitorLayout, DashboardLayout } from "./layout";

it("shares the existing orange brand palette on every visitor route without a venue override", () => {
  for (const location of ["/", "/cafes", "/restaurant/357", "/favorites", "/contact"]) {
    state.location = location;
    const html = renderToStaticMarkup(<VisitorLayout>Visitor page</VisitorLayout>);
    expect(html).toContain('data-testid="visitor-layout"');
    expect(html).not.toMatch(/\[--(?:primary|ring|accent):/);
    expect(html).toContain('data-testid="brand-logo"');
    expect(html).toContain('alt="سيت منيو - Set Menu"');
  }
});

describe.each(["ar", "en"])("visitor preference placement in %s", (language) => {
  it.each(["/", "/cafes"])("shows one mobile and one desktop control pair on %s", (location) => {
    state.location = location;
    state.language = language;
    const html = renderToStaticMarkup(<VisitorLayout>Listing</VisitorLayout>);
    for (const id of ["language-toggle", "currency-switcher"]) {
      expect(html.match(new RegExp(`data-testid="${id}"`, "g"))).toHaveLength(2);
      expect(html).toContain(`data-testid="${id}" data-compact="true"`);
      expect(html).toContain(`data-testid="${id}" data-compact="false"`);
    }
    expect(html).toContain(language === "ar" ? "left-16" : "right-16");
    expect(html).toContain(language === "ar" ? "left-3" : "right-3");
    expect(html).toContain("w-full grid h-16 grid-cols-[1fr_auto_1fr] items-center px-4 lg:px-6");
    expect(html).toContain('data-testid="link-visitor-map"');
  });
  it.each(["/restaurant/151", "/favorites", "/contact"])("keeps preference controls off %s", (location) => {
    state.location = location;
    state.language = language;
    const html = renderToStaticMarkup(<VisitorLayout>Other visitor page</VisitorLayout>);
    expect(html).not.toContain('data-testid="language-toggle"');
    expect(html).not.toContain('data-testid="currency-switcher"');
    expect(html).toContain("w-full grid h-16 grid-cols-[1fr_auto_1fr] items-center px-4 lg:px-6");
    if (location === "/contact") {
      expect(html).not.toContain('data-testid="link-visitor-map"');
    }
  });
});

describe.each(["ar", "en"])("brand logo stays pinned on the right in %s", (language) => {
  it.each(["/", "/cafes", "/favorites", "/contact", "/map"])("keeps VisitorLayout header RTL on %s", (location) => {
    state.location = location;
    state.language = language;
    const html = renderToStaticMarkup(<VisitorLayout>Visitor</VisitorLayout>);
    expect(html).toContain('style="direction:rtl"');
    expect(html).toContain('data-testid="brand-logo"');
  });

  it.each(["/vendor", "/vendor/login", "/vendor/register", "/admin"])("keeps DashboardLayout header RTL on %s", (location) => {
    state.location = location;
    state.language = language;
    const html = renderToStaticMarkup(<DashboardLayout>Dashboard</DashboardLayout>);
    expect(html).toContain('style="direction:rtl"');
    expect(html).toContain('data-testid="brand-logo"');
    expect(html).toContain('alt="سيت منيو - Set Menu"');
  });
});
