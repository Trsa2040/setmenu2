import { describe, expect, it, vi } from "vitest";

vi.mock("@workspace/db", () => ({
  db: { select: vi.fn(() => { throw new Error("SAR must not depend on country visibility"); }) },
  countriesTable: {},
}));

import { validatePriceCurrency } from "../lib/priceCurrency";

describe("SAR price validation without visible countries", () => {
  it.each([0, 10, 37.5, 99999])("accepts SAR %s without querying countries", async (price) => {
    expect(await validatePriceCurrency("SAR", price)).toBeNull();
  });
  it.each([-1, 100000, NaN, Infinity, 1.234])("rejects invalid SAR amount %s", async (price) => {
    expect(await validatePriceCurrency("SAR", price)).not.toBeNull();
  });
});
