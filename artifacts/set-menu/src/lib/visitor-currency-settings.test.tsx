// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  language: "ar", data: undefined as any,
}));
vi.mock("@workspace/api-client-react", () => ({
  getGetVisitorCurrencyOptionsQueryKey: () => ["currencies"],
  useGetVisitorCurrencyOptions: () => ({ data: fixture.data }),
}));
vi.mock("@/lib/i18n", () => ({ useLanguage: () => ({ language: fixture.language }) }));
import { CurrencyProvider, CurrencySwitcher } from "./currency";
import { useCurrency } from "./currency-context";

function Price() {
  const { formatPrice } = useCurrency();
  return <output>{formatPrice(10, "USD")}</output>;
}
let host: HTMLDivElement, root: Root;
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("set-menu-currency-country", "US");
  fixture.language = "ar";
  fixture.data = {
    selectorVisible: true, availableCurrencyCodes: ["SAR", "USD", "EUR"], detectedCountryCode: "US",
    countries: [
      { id: 1, isoCode: "SA", currencyCode: "SAR", nameAr: "ريال سعودي", nameEn: "Saudi Riyal", rateFromUsd: 3.75, flagEmoji: "", currencySymbol: "SAR" },
      { id: 2, isoCode: "US", currencyCode: "USD", nameAr: "دولار", nameEn: "US Dollar", rateFromUsd: 1, flagEmoji: "", currencySymbol: "USD" },
      { id: -3, isoCode: "02", currencyCode: "EUR", nameAr: "يورو", nameEn: "Euro", rateFromUsd: 0.9, flagEmoji: "", currencySymbol: "EUR" },
    ],
  };
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });
async function render() {
  await act(async () => root.render(<CurrencyProvider><CurrencySwitcher compact /><CurrencySwitcher /><Price /></CurrencyProvider>));
}
describe("Visitor currency controls", () => {
  it.each(["ar", "en"])("hides both selectors and overrides saved USD with SAR in %s", async language => {
    fixture.language = language;
    fixture.data.selectorVisible = false;
    await render();
    expect(host.querySelectorAll("summary")).toHaveLength(0);
    expect(host.querySelector("output")?.textContent).toContain("SAR");
    expect(host.querySelector("output")?.textContent).toContain("37.5");
    expect(host.textContent).not.toMatch(/[٠-٩]/);
    expect(localStorage.getItem("set-menu-currency-country")).toBe("US");
  });
  it("updates an already open visitor view after settings change", async () => {
    await render();
    expect(host.querySelectorAll("summary")).toHaveLength(2);
    expect(host.querySelector("output")?.textContent).toContain("USD");
    fixture.data = { ...fixture.data, selectorVisible: false };
    await render();
    expect(host.querySelector("summary")).toBeNull();
    expect(host.querySelector("output")?.textContent).toContain("SAR");
  });
  it("shows added currencies and switches prices without changing source amounts", async () => {
    await render();
    const button = host.querySelector<HTMLButtonElement>('[data-testid="button-visitor-currency-EUR"]')!;
    await act(async () => button.click());
    expect(host.querySelector("output")?.textContent).toContain("EUR");
    expect(host.querySelector("output")?.textContent).toContain("9");
  });
  it("excludes hidden currencies while retaining their conversion rates", async () => {
    fixture.data.availableCurrencyCodes = ["SAR"];
    await render();
    expect(host.querySelector('[data-testid="button-visitor-currency-USD"]')).toBeNull();
    expect(host.querySelector("output")?.textContent).toContain("37.5");
  });
  it("hides empty selectors when all options are disabled", async () => {
    fixture.data.availableCurrencyCodes = [];
    await render();
    expect(host.querySelector("summary")).toBeNull();
    expect(host.querySelector("output")?.textContent).toContain("SAR");
  });
});
