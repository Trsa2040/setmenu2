import type { AdPlacement } from "@workspace/api-client-react";

export function adPlacementLabel(placement: string | undefined, english = false) {
  return placement === "map"
    ? (english ? "Map glow" : "إعلان الخريطة — التوهج على الموقع")
    : placement === "priority"
      ? (english ? "Top listing" : "إعلان الظهور الأول")
      : (english ? "Page advertisement" : "إعلان الصفحة");
}

export const AD_PLACEMENTS: AdPlacement[] = ["page", "map", "priority"];

/** Stable partition: preserve the visitor's chosen order within both groups. */
export function prioritizeVenues<T extends { id: number }>(venues: T[], priorityIds: Set<number>): T[] {
  return [...venues].sort((a, b) => Number(priorityIds.has(b.id)) - Number(priorityIds.has(a.id)));
}
