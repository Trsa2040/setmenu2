import { describe, expect, it } from "vitest";
import { adBusinessDate, adStatusAt, adStatusMeta, isPublicAdOn, validAdRenewal } from "./ad-schedule";

describe("ad schedule in the browser", () => {
  const lastDay = "2026-11-21";
  const dayAfter = "2026-11-22";
  const ad = { status: "active", isActive: true, startDate: lastDay, endDate: `${lastDay}T00:00:00.000Z` };

  it("keeps cached ads visible through their final Riyadh day, then hides them at midnight", () => {
    const before = adBusinessDate(new Date("2026-11-21T20:59:59.999Z"));
    const after = adBusinessDate(new Date("2026-11-21T21:00:00.000Z"));
    expect(before).toBe(lastDay);
    expect(after).toBe(dayAfter);
    expect(isPublicAdOn(ad, before)).toBe(true);
    expect(isPublicAdOn(ad, after)).toBe(false);
    expect(adStatusAt(ad, before)).toBe("active");
    expect(adStatusAt(ad, after)).toBe("ended");
  });

  it("does not display paused, pending, future, or malformed visitor ads", () => {
    expect(isPublicAdOn({ ...ad, status: "paused" }, lastDay)).toBe(false);
    expect(isPublicAdOn({ ...ad, status: "pending" }, lastDay)).toBe(false);
    expect(isPublicAdOn({ ...ad, startDate: dayAfter, endDate: dayAfter }, lastDay)).toBe(false);
    expect(isPublicAdOn({ ...ad, endDate: "" }, lastDay)).toBe(false);
  });

  it("labels Active and Expired in both languages and requires complete dates to renew", () => {
    expect(adStatusMeta("active", false).label).toBe("نشط");
    expect(adStatusMeta("active", true).label).toBe("Active");
    expect(adStatusMeta("ended", false).label).toBe("منتهي");
    expect(adStatusMeta("ended", true).label).toBe("Expired");
    expect(validAdRenewal({ startDate: lastDay, endDate: dayAfter }, dayAfter)).toBe(false);
    expect(validAdRenewal({ startDate: dayAfter, endDate: dayAfter }, dayAfter)).toBe(true);
    expect(validAdRenewal({ startDate: dayAfter, endDate: "2026-11" }, dayAfter)).toBe(false);
    expect(validAdRenewal({ startDate: dayAfter, endDate: "2027-02-30" }, dayAfter)).toBe(false);
  });
});
