import { getListAdsQueryKey, useListAds, type ListAdsParams } from "@workspace/api-client-react";
import { isPublicAdOn, useAdBusinessDate } from "@/lib/ad-schedule";

export function useCurrentVisitorAds(params: ListAdsParams) {
  const today = useAdBusinessDate();
  const { data } = useListAds(params, {
    request: { cache: "no-store" },
    query: { queryKey: [...getListAdsQueryKey(params), today], refetchOnWindowFocus: true, refetchInterval: 60_000 },
  });
  return (data ?? []).filter((ad) => isPublicAdOn(ad, today));
}
