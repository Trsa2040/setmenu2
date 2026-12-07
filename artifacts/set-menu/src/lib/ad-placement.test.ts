import { describe, expect, it } from "vitest";
import { adPlacementLabel, prioritizeVenues } from "./ad-placement";

describe("priority listing presentation", () => {
  it("pins advertised venues without changing the natural order of other venues", () => {
    const original = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }];
    expect(prioritizeVenues(original, new Set([3, 2])).map(row => row.id)).toEqual([2, 3, 1, 4]);
    expect(original.map(row => row.id)).toEqual([1, 2, 3, 4]);
  });
  it("restores the existing order when no placements are active", () => {
    expect(prioritizeVenues([{ id: 2 }, { id: 1 }], new Set())).toEqual([{ id: 2 }, { id: 1 }]);
  });
  it("labels all three types in both languages for management", () => {
    for (const placement of ["page", "map", "priority"]) {
      expect(adPlacementLabel(placement)).toBeTruthy();
      expect(adPlacementLabel(placement, true)).not.toBe(adPlacementLabel(placement));
    }
  });
});
