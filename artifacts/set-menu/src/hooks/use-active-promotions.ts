import { useMemo } from "react";
import { getListPublicPromotionsQueryKey, useListPublicPromotions, type PublicPromotion } from "@workspace/api-client-react";
import { useAdBusinessDate } from "@/lib/ad-schedule";
import { isPromotionActiveOn } from "@/lib/map-filters";

const EMPTY: PublicPromotion[] = [];

/** Visitor promotions active on today's Asia/Riyadh business day (inclusive), refreshed every 60s and on focus. */
export function useActivePromotions() {
  const today = useAdBusinessDate();
  const query = useListPublicPromotions({
    query: {
      queryKey: getListPublicPromotionsQueryKey(),
      refetchInterval: 60_000,
      refetchOnWindowFocus: true,
      staleTime: 30_000,
    },
  });
  const raw = query.data ?? EMPTY;
  const data = useMemo(() => raw.filter((p) => isPromotionActiveOn(p, today)), [raw, today]);
  return { ...query, data, today };
}
