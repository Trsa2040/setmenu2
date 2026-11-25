import { describe, expect, it } from "vitest";
import { moneyTotals, normalizeDigits, parseDays, sanitizeDaysInput, usd } from "./billing-format";

describe("Billing days never use locale-shaped numeric inputs", () => {
  it("formats the stored currency with Western digits, without converting the amount", () => {
    expect(usd(37.5, "SAR").replace(/\s/g, " ")).toBe("SAR 37.50");
    expect(usd(10, "USD").replace(/\s/g, " ")).toBe("USD 10.00");
    expect(usd(112.5, "SAR")).not.toMatch(/[٠-٩۰-۹]/);
  });
  it("keeps mixed-currency totals separate instead of adding or relabelling them", () => {
    expect(moneyTotals([
      { currency: "USD", amount: 125 }, { currency: "SAR", amount: 100 }, { currency: "SAR", amount: -5.5 },
    ]).replace(/\s/g, " ")).toBe("USD 125.00 · SAR 94.50");
    expect(moneyTotals([])).toBe("—");
  });
  it("normalizes Arabic and Persian digits to Western digits", () => {
    expect(normalizeDigits("٣٠")).toBe("30");
    expect(normalizeDigits("۱۲")).toBe("12");
    expect(sanitizeDaysInput("٣٦٥")).toBe("365");
  });
  it("has no default30 and rejects blank/out-of-range durations", () => {
    expect(parseDays("")).toBeNull();
    expect(parseDays("0")).toBeNull();
    expect(parseDays("366")).toBeNull();
    expect(parseDays("٣٠")).toBe(30);
    expect(parseDays("1")).toBe(1);
  });
});
