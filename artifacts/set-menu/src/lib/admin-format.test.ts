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
  it("uses English month names in English administration while keeping Gregorian dates", () => {
    expect(adminDate("2026-10-24", { month: "long" }, "en")).toContain("October");
    expect(adminDate("2026-10-24", { month: "long" }, "en")).not.toMatch(/[٠-٩۰-۹]/);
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
  it("does not shift date-only advertisement schedules in a western browser timezone", () => {
    const oldTimezone = process.env.TZ;
    process.env.TZ = "America/Los_Angeles";
    try {
      expect(adminDate("2026-12-07").match(/\d+/g)).toEqual(["07", "12", "2026"]);
      expect(adminDate("2026-12-08").match(/\d+/g)).toEqual(["08", "12", "2026"]);
    } finally {
      if (oldTimezone === undefined) delete process.env.TZ;
      else process.env.TZ = oldTimezone;
    }
  });
});
