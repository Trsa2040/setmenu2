import { describe, expect, it } from "vitest";
import { remainingDaysLabel, subscriptionDaysLeft, vendorBillingDate, vendorDate } from "./vendor-format";

describe("Dashboard dates, digits and remaining days", () => {
  it("renders Gregorian dates in YYYY/MM/DD with Western digits", () => {
    expect(vendorDate("2026-10-31")).toBe("2026/10/31");
    expect(vendorDate("2026-10-31T00:00:00.000Z")).toBe("2026/10/31");
    expect(vendorDate(new Date(2026, 9, 31))).toBe("2026/10/31");
    expect(vendorDate("invalid")).toBe("—");
  });
  it("keeps the expiry day valid through midnight without off-by-one rounding", () => {
    expect(subscriptionDaysLeft("2026-10-31", new Date("2026-10-31T20:59:00Z"))).toBe(0);
    expect(subscriptionDaysLeft("2026-10-31", new Date("2026-10-31T21:00:00Z"))).toBe(-1);
    expect(vendorBillingDate(new Date("2026-10-31T21:00:00Z"))).toBe("2026-11-01");
    expect(subscriptionDaysLeft("2026-10-31", new Date("2026-10-22T12:00:00Z"))).toBe(9);
  });
  it("uses singular/plural English and Western digits in Arabic", () => {
    expect(remainingDaysLabel(1, "en")).toBe("1 Day Remaining");
    expect(remainingDaysLabel(9, "en")).toBe("9 Days Remaining");
    expect(remainingDaysLabel(30, "ar")).toBe("متبقي 30 يوم");
  });
});
