import { useQuery } from "@tanstack/react-query";

export interface AdSlotTierPricing {
  slot1: number;
  slot2: number;
  slot3: number;
  noteAr: string;
  noteEn: string;
}

export interface AdPricingConfig {
  currency: "SAR";
  priority: AdSlotTierPricing;
  page: AdSlotTierPricing;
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
  slot?: 1 | 2 | 3 | null,
): number {
  if (!config) return 0;
  if (placement === "map") return config.map.dailyPrice;
  const tier = placement === "priority" ? config.priority : config.page;
  if (slot === 2) return tier.slot2;
  if (slot === 3) return tier.slot3;
  return tier.slot1;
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
  slot?: 1 | 2 | 3 | null,
): { days: number; dailyPrice: number; total: number } {
  const days = countInclusiveDays(startDate, endDate);
  const dailyPrice = getSlotDailyPrice(config, placement, slot);
  return {
    days,
    dailyPrice,
    total: days > 0 ? Math.round(dailyPrice * days) : Math.round(dailyPrice),
  };
}
