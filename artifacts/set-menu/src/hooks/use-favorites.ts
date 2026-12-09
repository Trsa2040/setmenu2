import { useQueryClient } from "@tanstack/react-query";
import {
  getListVisitorFavoritesQueryKey,
  useAddVisitorFavorite,
  useListVisitorFavorites,
  useRemoveVisitorFavorite,
} from "@workspace/api-client-react";
import { useVisitorAuth } from "@/components/visitor-auth";
import { trackEvent } from "@/lib/analytics";

export function useFavorites() {
  const { isVerified, requireVerification } = useVisitorAuth();
  const queryClient = useQueryClient();
  const favoritesQuery = useListVisitorFavorites({ query: { queryKey: getListVisitorFavoritesQueryKey(), enabled: isVerified, retry: false } });
  const addFavorite = useAddVisitorFavorite();
  const removeFavorite = useRemoveVisitorFavorite();
  const favorites = favoritesQuery.data?.restaurantIds ?? [];

  const refresh = () => queryClient.invalidateQueries({ queryKey: getListVisitorFavoritesQueryKey() });
  const toggleFavorite = (id: number) => {
    const run = async () => {
      const wasFav = favorites.includes(id);
      if (wasFav) await removeFavorite.mutateAsync({ restaurantId: id });
      else await addFavorite.mutateAsync({ restaurantId: id });
      trackEvent("venue_favorite_toggled", { action: wasFav ? "removed" : "added", venue_id: id });
      await refresh();
    };
    if (!isVerified) requireVerification(run, "تحقق من رقم جوالك لحفظ المنشآت في مفضلتك.");
    else void run();
  };

  const clearFavorites = async () => {
    await Promise.all(favorites.map((restaurantId) => removeFavorite.mutateAsync({ restaurantId })));
    await refresh();
  };

  const isFavorite = (id: number) => favorites.includes(id);

  return { favorites, toggleFavorite, isFavorite, clearFavorites, isLoading: favoritesQuery.isLoading };
}
