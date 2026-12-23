import { useQuery } from "@tanstack/react-query";

export const PRIORITY_MAX_SLOTS = 5;
export const PAGE_MAX_SLOTS = 8;

export function getMaxSlotsForPlacement(placement: "priority" | "page" | "map"): number {
  if (placement === "priority") return PRIORITY_MAX_SLOTS;
  if (placement === "page") return PAGE_MAX_SLOTS;
  return 0;
}

export interface PrioritySlotTierPricing {
  slot1: number;
  slot2: number;
  slot3: number;
  slot4: number;
  slot5: number;
  noteAr: string;
  noteEn: string;
}

export interface PageSlotTierPricing {
  slot1: number;
  slot2: number;
  slot3: number;
  slot4: number;
  slot5: number;
  slot6: number;
  slot7: number;
  slot8: number;
  noteAr: string;
  noteEn: string;
}

export interface AdPricingConfig {
  currency: "SAR";
  priority: PrioritySlotTierPricing;
  page: PageSlotTierPricing;
  map: {
    dailyPrice: number;
    noteAr: string;
    noteEn: string;
  };
  updatedAt: string;
}

export const AD_PRICING_QUERY_KEY = ["ad-pricing"] as const;

export function getAdPricingApiBase(): string {
  return (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
}

export function useAdPricing() {
  return useQuery<AdPricingConfig>({
    queryKey: AD_PRICING_QUERY_KEY,
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      const res = await fetch(`${getAdPricingApiBase()}/api/ad-pricing`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to load ad pricing");
      return (await res.json()) as AdPricingConfig;
    },
  });
}

export function getSlotDailyPrice(
  config: AdPricingConfig | undefined,
  placement: "priority" | "page" | "map",
  slot?: number | null,
): number {
  if (!config) return 0;
  if (placement === "map") return config.map.dailyPrice;
  if (placement === "priority") {
    const t = config.priority;
    switch (slot) {
      case 2: return t.slot2;
      case 3: return t.slot3;
      case 4: return t.slot4;
      case 5: return t.slot5;
      default: return t.slot1;
    }
  }
  const t = config.page;
  switch (slot) {
    case 2: return t.slot2;
    case 3: return t.slot3;
    case 4: return t.slot4;
    case 5: return t.slot5;
    case 6: return t.slot6;
    case 7: return t.slot7;
    case 8: return t.slot8;
    default: return t.slot1;
  }
}

export function countInclusiveDays(startDate?: string, endDate?: string): number {
  if (!startDate || !endDate) return 0;
  const s = Date.parse(`${startDate.slice(0, 10)}T00:00:00Z`);
  const e = Date.parse(`${endDate.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return 0;
  return Math.floor((e - s) / 86_400_000) + 1;
}

export function computeEstimatedAdPrice(
  config: AdPricingConfig | undefined,
  placement: "priority" | "page" | "map",
  startDate?: string,
  endDate?: string,
  slot?: number | null,
): { days: number; dailyPrice: number; total: number } {
  const days = countInclusiveDays(startDate, endDate);
  const dailyPrice = getSlotDailyPrice(config, placement, slot);
  return {
    days,
    dailyPrice,
    total: days > 0 ? Math.round(dailyPrice * days) : Math.round(dailyPrice),
  };
}
