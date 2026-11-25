import { describe, expect, it } from "vitest";
import { convertPriceInput, currencyPrecision, formatCurrencyPrice, parsePriceInput } from "./price-currency";

describe("Native-currency owner prices", () => {
  it("keeps entered SAR amounts exactly as entered, without conversion to USD", () => {
    expect(parsePriceInput("100")).toBe("100");
    expect(parsePriceInput("١٢٥٫٥٠")).toBe("125.5");
    expect(parsePriceInput("۰٫۳۰۷")).toBe("0.307");
    expect(parsePriceInput("37.50")).toBe("37.5");
  });
  it("converts existing amounts for display only, using their stored source currency", () => {
    expect(convertPriceInput("100", 3.75, 1, "USD")).toBe("26.67");
    expect(convertPriceInput("100", 3.75, 3.75, "SAR")).toBe("100");
    expect(convertPriceInput("10", 1, 3.75, "SAR")).toBe("37.5");
    expect(convertPriceInput("100", 3.75, 0.307, "KWD")).toBe("8.187");
  });
  it("supports the precision defined by the selected currency", () => {
    expect(currencyPrecision("KWD")).toBe(3);
    expect(currencyPrecision("SAR")).toBe(2);
    expect(currencyPrecision("JPY")).toBe(0);
  });
  it("preserves empty, unfinished and zero drafts, and rejects malformed values", () => {
    expect(parsePriceInput("")).toBe("");
    expect(parsePriceInput(".")).toBe("");
    expect(parsePriceInput("0")).toBe("0");
    expect(parsePriceInput("12.")).toBe("12");
    for (const bad of ["-1", "NaN", "1.2.3", "Infinity", "1e4"]) {
      expect(parsePriceInput(bad)).toBeNull();
    }
    for (const rate of [0, -1, NaN, Infinity]) {
      expect(convertPriceInput("10", rate, 3.75, "SAR")).toBe("");
      expect(convertPriceInput("10", 1, rate, "SAR")).toBe("");
    }
  });
  it.each(["ar", "en"])("renders Western digits for %s and does not treat stored SAR as USD", (language) => {
    const price = formatCurrencyPrice(100, 3.75 / 3.75, "SAR", language);
    expect(price).toContain("100");
    expect(price).not.toContain("375");
    expect(price).not.toMatch(/[٠-٩۰-۹]/);
    expect(formatCurrencyPrice(100, 1 / 3.75, "USD", language)).toContain("26.67");
    for (const code of ["SAR", "USD", "CAD", "AUD"]) {
      const formatted = formatCurrencyPrice(100, 1, code, language);
      expect(formatted).toContain(code);
      expect(formatted).not.toContain("$");
      expect(formatted).not.toMatch(/[٠-٩۰-۹]/);
    }
  });
});
