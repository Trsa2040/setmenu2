import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CurrencyPriceInput } from "./currency-price-input";

const { locale } = vi.hoisted(() => ({ locale: { language: "ar" } }));
vi.mock("@/lib/i18n", () => ({ useLanguage: () => locale }));
vi.mock("@/lib/currency", () => ({ CurrencySwitcher: () => null }));
vi.mock("@/lib/currency-context", () => ({
  useCurrency: () => ({
    country: { currencyCode: "USD", rateFromUsd: 1 },
    displayPrice: () => "WRONG_DISPLAY_CONVERSION",
  }),
}));

describe("SAR-only menu price field", () => {
  it.each(["ar", "en"])("ignores visitor USD selection in %s and retains Western digits", (language) => {
    locale.language = language;
    const html = renderToStaticMarkup(
      <CurrencyPriceInput value="37.5" currencyCode="SAR" fixedCurrencyCode="SAR" onValueChange={() => {}} />,
    );
    expect(html).toContain('value="37.5"');
    expect(html).toContain('dir="ltr"');
    expect(html).toContain('lang="en"');
    expect(html).toContain(">SAR</span>");
    expect(html).not.toContain("USD");
    expect(html).not.toContain("WRONG_DISPLAY_CONVERSION");
    expect(html).not.toMatch(/\sdisabled(?:=|\s|>)/);
    expect(html).not.toMatch(/[٠-٩۰-۹]/);
    expect(html).toContain("shrink-0");
    expect(html).toContain("whitespace-nowrap");
  });
});
