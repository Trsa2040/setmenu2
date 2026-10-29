import { describe, expect, it } from "vitest";
import { currencyPrecision, formatCurrencyPrice, priceInputFromUsd, priceInputToUsd } from "./price-currency";

describe("Currency-controlled owner prices (canonical USD)", () => {
  it("shows and saves a SAR price without treating SAR as USD", () => {
    expect(priceInputFromUsd("10", 3.75, "SAR")).toBe("37.5");
    expect(priceInputToUsd("37.50", 3.75)).toBe("10");
    expect(priceInputToUsd("١٢٥٫٥٠", 3.75)).not.toBe("125.5");
    expect(Number(priceInputToUsd("١٢٥٫٥٠", 3.75))).toBeCloseTo(125.5 / 3.75, 11);
  });
  it("converts currency switches from canonical value, not the previous display", () => {
    const usd = priceInputToUsd("75", 3.75)!;
    expect(priceInputFromUsd(usd, 1, "USD")).toBe("20");
    expect(priceInputFromUsd(usd, 0.307, "KWD")).toBe("6.14");
    expect(priceInputFromUsd(usd, 3.75, "SAR")).toBe("75");
    // Display conversion alone never changes the persisted price or its precision.
    expect(usd).toBe("20");
    expect(priceInputFromUsd("10.123456789", 3.75, "SAR")).toBe("37.96");
  });
  it("supports currency-defined decimal precision", () => {
    expect(currencyPrecision("KWD")).toBe(3);
    expect(currencyPrecision("SAR")).toBe(2);
    expect(currencyPrecision("JPY")).toBe(0);
    expect(priceInputFromUsd("1", 0.307, "KWD")).toBe("0.307");
    expect(priceInputToUsd("0.307", 0.307)).toBe("1");
  });
  it("preserves empty and zero drafts and rejects malformed/negative values", () => {
    expect(priceInputToUsd("", 3.75)).toBe("");
    expect(priceInputToUsd(".", 3.75)).toBe("");
    expect(priceInputToUsd("0", 3.75)).toBe("0");
    expect(priceInputToUsd("12.", 3.75)).toBe("3.2");
    for (const bad of ["-1", "NaN", "1.2.3", "Infinity", "1e4"]) {
      expect(priceInputToUsd(bad, 3.75)).toBeNull();
    }
    for (const rate of [0, -1, NaN, Infinity]) {
      expect(priceInputToUsd("10", rate)).toBeNull();
      expect(priceInputFromUsd("10", rate, "SAR")).toBe("");
      expect(formatCurrencyPrice(10, rate, "SAR", "ar")).toBe("—");
    }
  });
  it.each(["ar", "en"])("formats cards in %s with Western digits and the selected currency", (language) => {
    const sar = formatCurrencyPrice(10, 3.75, "SAR", language);
    expect(sar).toContain("37.5");
    expect(sar).not.toMatch(/[٠-٩۰-۹]/);
    expect(formatCurrencyPrice(10, 1, "USD", language)).toContain("$");
  });
  it("does not accumulate double conversion on repeated reload/edit cycles", () => {
    let usd = "10";
    for (let count = 0; count < 20; count++) {
      usd = priceInputToUsd(priceInputFromUsd(usd, 3.75, "SAR"), 3.75)!;
    }
    expect(usd).toBe("10");
  });
});
