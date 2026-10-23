import { describe, expect, it } from "vitest";
import { normalizeDigits, parseDays, sanitizeDaysInput } from "./billing-format";

describe("Billing days never use locale-shaped numeric inputs", () => {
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
