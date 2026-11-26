// @vitest-environment jsdom
import React, { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Ad, MealPackage } from "@workspace/api-client-react";

const state = vi.hoisted(() => ({ language: "ar" }));
vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ language: state.language, direction: state.language === "ar" ? "rtl" : "ltr", t: (text: string) => text }),
}));
vi.mock("@/lib/currency-context", () => ({ useCurrency: () => ({ formatPrice: (n: number, c: string) => `${n} ${c}` }) }));
import { PackageCardRow, PackageViewer, VisitorAdCard, type PackageGroupSelection } from "./package-viewer";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const packages: MealPackage[] = [1, 2].map((id) => ({
  id, restaurantId: 9, mealType: "breakfast", title: `وجبة ${id}`, titleEn: `Meal ${id}`,
  imageUrl: `/package-${id}.webp`, price: 25, currencyCode: "SAR",
  shortDescription: "وصف كامل داخل الصورة", isActive: true,
}));
function Harness() {
  const [selection, setSelection] = useState<PackageGroupSelection | null>(null);
  return <>
    <PackageCardRow packages={packages} mealType="breakfast" onOpen={(index) => setSelection({ packages, index, venueId: 9, venueName: "Venue must not open", mealType: "breakfast" })} />
    <PackageViewer selection={selection} onClose={() => setSelection(null)} />
  </>;
}

let root: Root;
let host: HTMLDivElement;
beforeEach(() => { host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host); });
afterEach(async () => {
  await act(async () => { root.unmount(); await new Promise((resolve) => setTimeout(resolve, 20)); });
  host.remove();
});
const element = <T extends Element = HTMLElement>(selector: string) => {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Missing ${selector}`);
  return found;
};
const flush = async (action: () => void) => act(async () => { action(); await new Promise((resolve) => setTimeout(resolve, 30)); });
const swipe = (target: Element, dx: number) => {
  const start = new Event("touchstart", { bubbles: true });
  Object.defineProperty(start, "touches", { value: [{ clientX: 150, clientY: 50 }] });
  target.dispatchEvent(start);
  const end = new Event("touchend", { bubbles: true });
  Object.defineProperty(end, "changedTouches", { value: [{ clientX: 150 + dx, clientY: 52 }] });
  target.dispatchEvent(end);
};

describe("image-only zoom interactions", () => {
  it.each(["ar", "en"])("opens, swipes, navigates by keyboard, closes and restores focus in %s", async (language) => {
    state.language = language;
    await flush(() => root.render(<Harness />));
    const source = element<HTMLButtonElement>('[data-testid="card-package-1"]');
    const location = window.location.href;
    await flush(() => element<HTMLImageElement>('[data-testid="card-package-1"] img').click());
    const dialog = element<HTMLElement>('[role="dialog"]');
    expect(dialog.querySelector("a")).toBeNull();
    expect(dialog.textContent).not.toContain("Venue must not open");
    expect(dialog.className).toContain("bg-transparent");
    expect(dialog.className).not.toContain("bg-black");
    expect(element('[data-testid="zoom-image-details"]').textContent).toContain("25 SAR");
    expect(element('[data-testid="zoom-image-details"]').textContent).toContain("وصف كامل داخل الصورة");
    expect(element<HTMLImageElement>('[data-testid="img-package-full-1"]').className).toContain("object-contain");
    expect(dialog.contains(document.activeElement)).toBe(true);
    await flush(() => swipe(element('[data-testid="img-package-full-1"]'), language === "ar" ? 90 : -90));
    expect(element('[data-testid="img-package-full-2"]')).toBeTruthy();
    await flush(() => dialog.dispatchEvent(new KeyboardEvent("keydown", { key: language === "ar" ? "ArrowRight" : "ArrowLeft", bubbles: true })));
    expect(element('[data-testid="img-package-full-1"]')).toBeTruthy();
    await flush(() => element<HTMLButtonElement>('[data-testid="button-package-next"]').click());
    expect(element('[data-testid="img-package-full-2"]')).toBeTruthy();
    await flush(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(source);
    expect(window.location.href).toBe(location);
  });
  it("enlarges an advertisement without navigating or showing the advertising charge", async () => {
    state.language = "en";
    const ad: Ad = { id: 8, restaurantId: 9, cityId: 1, kind: "restaurant", title: "عرض", titleEn: "Offer", description: "تفاصيل", imageUrl: "/ad.webp", price: 500, currency: "SAR", startDate: "2026-11-01", endDate: "2026-11-30", status: "active", isActive: true };
    await flush(() => root.render(<VisitorAdCard ad={ad} />));
    const source = element<HTMLButtonElement>('[data-testid="card-ad-8"]');
    expect(source.textContent).not.toContain("500");
    expect(source.closest("a")).toBeNull();
    const location = window.location.href;
    await flush(() => element<HTMLImageElement>('[data-testid="card-ad-8"] img').click());
    expect(element<HTMLImageElement>('[data-testid="img-package-full-8"]').getAttribute("src")).toBe("/ad.webp");
    expect(element('[role="dialog"]').querySelector("a")).toBeNull();
    expect(element('[data-testid="zoom-image-details"]').textContent).not.toContain("500");
    await flush(() => element<HTMLButtonElement>('[data-testid="button-close-package-viewer"]').click());
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(source);
    expect(window.location.href).toBe(location);
  });
});
