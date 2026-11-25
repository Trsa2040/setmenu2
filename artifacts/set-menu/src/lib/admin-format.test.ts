import { describe, expect, it } from "vitest";
import { adminDate, adminDateTime, adminNumber } from "./admin-format";

describe("Central administration Western digits", () => {
  it("formats counts, percentages, and currency without Arabic-Indic digits", () => {
    expect(adminNumber(1234567)).toBe("1,234,567");
    expect(adminNumber(0.25, { style: "percent" })).toBe("25%");
    expect(adminNumber(10, { style: "currency", currency: "USD" }).replace(/\s/g, " ")).toBe("USD 10.00");
    expect(adminNumber("invalid")).toBe("—");
  });
  it("keeps Gregorian years and Western digits with Arabic date labels", () => {
    const text = adminDate("2026-10-24", { month: "long" });
    expect(text).toContain("2026");
    expect(text).toContain("24");
    expect(text).not.toMatch(/[٠-٩۰-۹]/);
  });
  it("formats timestamps in Riyadh without changing their stored values", () => {
    const input = "2026-10-23T22:15:00Z";
    const text = adminDateTime(input);
    expect(text).toContain("24");
    expect(text).toContain("01:15:00");
    expect(text).not.toMatch(/[٠-٩۰-۹]/);
    expect(input).toBe("2026-10-23T22:15:00Z");
  });
  it("handles missing and invalid dates explicitly", () => {
    expect(adminDate(null)).toBe("—");
    expect(adminDate("bad date")).toBe("—");
    expect(adminDate(new Date(NaN))).toBe("—");
  });
});
