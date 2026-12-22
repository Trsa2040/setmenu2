import { useMemo } from "react";
import { getListPublicPromotionsQueryKey, useListPublicPromotions, type PublicPromotion } from "@workspace/api-client-react";
import { useAdBusinessDate } from "@/lib/ad-schedule";
import { isPromotionActiveOn } from "@/lib/map-filters";

export type PublicPromotionSlide = {
  imageUrl: string;
  title?: string | null;
  titleEn?: string | null;
  description?: string | null;
  descriptionEn?: string | null;
};

export type RichPublicPromotion = PublicPromotion & {
  title?: string | null;
  titleEn?: string | null;
  description?: string | null;
  descriptionEn?: string | null;
  imageUrl?: string | null;
  mediaSlides?: PublicPromotionSlide[] | null;
};

const EMPTY: RichPublicPromotion[] = [];

/** Visitor promotions active on today's Asia/Riyadh business day (inclusive), refreshed immediately on mount, focus, and every 60s. */
export function useActivePromotions() {
  const today = useAdBusinessDate();
  const query = useListPublicPromotions({
    query: {
      queryKey: getListPublicPromotionsQueryKey(),
      refetchInterval: 60_000,
      refetchOnWindowFocus: true,
      refetchOnMount: "always",
      staleTime: 0,
    },
  });
  const raw = (query.data ?? EMPTY) as RichPublicPromotion[];
  const data = useMemo(() => raw.filter((p) => isPromotionActiveOn(p, today)), [raw, today]);
  return { ...query, data, today };
}
