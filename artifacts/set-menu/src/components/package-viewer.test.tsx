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
    const badge = element<HTMLElement>('[data-testid="badge-package-count-1"]');
    expect(badge.textContent).toBe(language === "en" ? "2 packages" : "2 باقات");
    expect(badge.getAttribute("dir")).toBe(language === "en" ? "ltr" : "rtl");
    expect(badge.querySelector("bdi")?.getAttribute("dir")).toBe("ltr");
    expect(badge.className).toContain("bg-black/50");
    expect(badge.className).toContain("px-2 py-1");
    expect(document.querySelectorAll('[data-testid^="card-package-"]')).toHaveLength(1);
    expect(document.querySelectorAll('[data-testid="package-stack-back"]')).toHaveLength(1);
    expect(source.getAttribute("aria-label")).toContain(badge.textContent);
    const cardText = element('[data-testid="package-image-overlay-1"]');
    expect(cardText.querySelector("p")?.className).toContain("text-sm");
    expect(cardText.className).toContain("flex-col");
    expect(cardText.className).toContain("bottom-0");
    expect(cardText.className).toContain("pb-3");
    const details = element('[data-testid="package-card-details-1"]');
    expect(details.className).not.toContain("overflow-y-auto");
    expect(details.className).toContain("min-h-0");
    expect(details.contains(cardText.lastElementChild)).toBe(false);
    expect(cardText.lastElementChild?.className).toContain("shrink-0");
    expect(cardText.querySelector("p")?.textContent).toBe(language === "en" ? "Meal 1" : "وجبة 1");
    expect(cardText.textContent).not.toContain("فطور");
    expect(cardText.textContent).not.toContain("Breakfast");
    expect(cardText.lastElementChild?.getAttribute("data-testid")).toBe("text-package-card-price-1");
    expect(cardText.lastElementChild?.textContent).toBe("25 SAR");
    expect(cardText.lastElementChild?.className).toContain(language === "en" ? "text-right" : "text-left");
    expect(cardText.lastElementChild?.getAttribute("dir")).toBe("ltr");
    expect(cardText.querySelector("p")?.className).not.toMatch(/translate-y-/);
    expect(cardText.querySelectorAll("p")[1]?.className).not.toMatch(/translate-y-/);
    expect(cardText.lastElementChild?.className).not.toMatch(/translate-y-/);
    const location = window.location.href;
    await flush(() => element<HTMLImageElement>('[data-testid="card-package-1"] img').click());
    const dialog = element<HTMLElement>('[role="dialog"]');
    expect(dialog.querySelector("a")).toBeNull();
    expect(dialog.textContent).not.toContain("Venue must not open");
    expect(dialog.className).toContain("bg-transparent");
    expect(dialog.className).not.toContain("bg-black");
    const counter = element('[data-testid="text-package-counter"]');
    expect(counter.className).toContain(language === "ar" ? "right-4" : "left-4");
    expect(counter.className).not.toContain("start-4");
    expect(counter.getAttribute("dir")).toBe("ltr");
    expect(element('[data-testid="zoom-image-details"]').textContent).toContain("25 SAR");
    expect(element('[data-testid="zoom-image-details"]').textContent).toContain("وصف كامل داخل الصورة");
    expect(element('[data-testid="zoom-image-details"] p').className).toContain("text-2xl");
    expect(element('[data-testid="zoom-image-details"] p').className).not.toContain("text-sm");
    expect(element<HTMLImageElement>('[data-testid="img-package-full-1"]').className).toContain("object-contain");
    expect(element('[data-testid="package-viewer-frame"]').getAttribute("style")).toContain("100dvh - 24px");
    expect(element('[data-testid="zoom-image-details"]').getAttribute("tabindex")).toBe("0");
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
  it("does not show a multiple-package indicator for a single active package", async () => {
    await flush(() => root.render(<PackageCardRow packages={[packages[0]]} mealType="breakfast" onOpen={() => {}} />));
    expect(document.querySelector('[data-testid^="badge-package-count-"]')).toBeNull();
    expect(document.querySelector('[data-testid="package-stack-back"]')).toBeNull();
    await flush(() => root.render(<PackageCardRow packages={[packages[0], { ...packages[1], isActive: false }]} mealType="breakfast" onOpen={() => {}} />));
    expect(document.querySelector('[data-testid^="badge-package-count-"]')).toBeNull();
  });
  it.each(["ar", "en"])("limits compact details to one two-line summary while retaining full zoom text in %s", async (language) => {
    state.language = language;
    const longText = "مكونات الباقة الطازجة وصف تفصيلي طويل ".repeat(20);
    const pkg = { ...packages[0], shortDescription: longText, ingredients: "أرز وخضار", ingredientsEn: "Rice and vegetables" };
    await flush(() => root.render(<PackageCardRow packages={[pkg]} mealType="breakfast" onOpen={() => {}} responsive />));
    const summary = element('[data-testid="package-card-summary-1"]');
    expect(summary.className).toContain("line-clamp-2");
    expect(summary.textContent).toContain(longText.trim());
    expect(summary.textContent).toContain(language === "en" ? "Rice and vegetables" : "أرز وخضار");
    expect(element('[data-testid="package-card-details-1"]').querySelectorAll("p")).toHaveLength(2);
    expect(document.querySelector('[data-testid="package-card-scrim-1"]')).toBeNull();
    expect(element('[data-testid="card-package-1"]').textContent).toContain("25 SAR");
    await flush(() => element('[data-testid="card-package-1"] img').dispatchEvent(new Event("load")));
    expect(element('[data-testid="package-card-scrim-1"]').getAttribute("style")).toContain("linear-gradient");
    expect(element('[data-testid="package-stack-breakfast"]').className).toContain("md:w-full");
    expect(element('[data-testid="card-package-1"]').getAttribute("style")).toContain("width: 100%");
    await flush(() => root.render(<PackageViewer selection={{ packages: [pkg], index: 0, venueId: 9, venueName: "", mealType: "breakfast" }} onClose={() => {}} />));
    const details = element('[data-testid="zoom-image-details"]');
    expect(details.textContent).toContain(longText.trim());
    expect(details.textContent).toContain(language === "en" ? "Rice and vegetables" : "أرز وخضار");
    expect(details.innerHTML).not.toContain("line-clamp");
  });
  it.each(["breakfast", "lunch", "dinner"])("stacks every package of the %s category behind its first card", async (mealType) => {
    const options = [...packages, { ...packages[0], id: 3 }].map((pkg) => ({ ...pkg, mealType: mealType as MealPackage["mealType"] }));
    await flush(() => root.render(<PackageCardRow packages={options} mealType={mealType} onOpen={() => {}} />));
    expect(document.querySelectorAll('[data-testid^="card-package-"]')).toHaveLength(1);
    expect(document.querySelectorAll('[data-testid="package-stack-back"]')).toHaveLength(2);
    expect(element('[data-testid="badge-package-count-1"] bdi').textContent).toBe("3");
  });
  it("counts only active populated packages in the same category", async () => {
    state.language = "en";
    const options = [...packages, { ...packages[0], id: 3, isActive: false }, { ...packages[0], id: 4, imageUrl: "" }, { ...packages[0], id: 5, mealType: "lunch" as const }];
    await flush(() => root.render(<PackageCardRow packages={options} mealType="breakfast" onOpen={() => {}} />));
    expect(element('[data-testid="badge-package-count-1"]').textContent).toBe("2 packages");
  });
  it.each(["ar", "en"])("keeps advertisement photos static without navigation or zoom in %s", async (language) => {
    state.language = language;
    const ad: Ad = { id: 8, restaurantId: 9, cityId: 1, kind: "restaurant", title: "عرض", titleEn: "Offer", description: "تفاصيل", imageUrl: "/ad.webp", price: 500, currency: "SAR", startDate: "2026-11-01", endDate: "2026-11-30", status: "active", isActive: true };
    await flush(() => root.render(<VisitorAdCard ad={ad} />));
    const source = element<HTMLElement>('[data-testid="card-ad-8"]');
    expect(source.textContent).not.toContain("500");
    expect(element('[data-testid="text-ad-title-8"]').className).toContain("text-base");
    expect(element('[data-testid="text-ad-description-8"]').className).toContain("text-sm");
    expect(source.closest("a")).toBeNull();
    expect(source.tagName).toBe("ARTICLE");
    expect(source.querySelector("button")).toBeNull();
    expect(element<HTMLImageElement>('[data-testid="card-ad-8"] img').className).not.toContain("hover:scale");
    const location = window.location.href;
    await flush(() => element<HTMLImageElement>('[data-testid="card-ad-8"] img').click());
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.querySelector('[data-testid="img-package-full-8"]')).toBeNull();
    expect(window.location.href).toBe(location);
  });
});
