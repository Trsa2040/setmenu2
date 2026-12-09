import { useFavorites } from "@/hooks/use-favorites";
import { useListRestaurants } from "@workspace/api-client-react";
import { Link } from "wouter";
import { Heart, Store, Star, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n";
import { branchCuisine, branchName, branchSummary, noTranslate } from "@/lib/branch-locale";
import { useToast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { useCurrency } from "@/lib/currency-context";
import { useState } from "react";
import { PackageCardRow, PackageViewer, type PackageGroupSelection } from "@/components/package-viewer";
import { groupPackages, isPopulatedPackage } from "@/lib/visitor-packages";
import { VisitorImage } from "@/components/visitor-image";
import { trackEvent } from "@/lib/analytics";

export default function Favorites() {
  const { favorites, toggleFavorite, clearFavorites } = useFavorites();
  const { data: restaurants, isLoading, isError } = useListRestaurants(undefined, { request: { cache: "no-cache" } });
  const { toast } = useToast();
  const { language, direction } = useLanguage();
  const { formatPrice, countries } = useCurrency();
  const [viewer, setViewer] = useState<PackageGroupSelection | null>(null);

  const favoriteRestaurants = restaurants?.filter((r) => favorites.includes(r.id)) || [];

  return (
    <div className="min-h-screen bg-[#f8f8f8]" dir={direction}>

      {/* Header */}
      <div className="bg-white px-4 pt-5 pb-4 shadow-sm sticky top-0 z-40">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-black text-2xl tracking-tight">المفضلة</h1>
            <p className="text-gray-600 text-sm mt-0.5">مطاعمك وكفيهاتك المحفوظة</p>
          </div>
          {favorites.length > 0 && (
            <button
              onClick={() => { if (window.confirm("هل تريد مسح جميع المفضلة؟")) clearFavorites(); }}
              className="flex items-center gap-1.5 text-[11px] font-bold text-red-500 hover:text-red-700 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-full transition-colors"
            >
              <Trash2 className="h-3 w-3" />
              مسح الكل
            </button>
          )}
        </div>
      </div>

      <div className="px-4 py-5 max-w-7xl mx-auto">
        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="animate-pulse bg-white rounded-[1.5rem] overflow-hidden shadow-sm">
                <div className="h-44 bg-gray-200" />
                <div className="p-4 space-y-2">
                  <div className="h-4 bg-gray-200 rounded-full w-2/3" />
                  <div className="h-3 bg-gray-100 rounded-full" />
                </div>
              </div>
            ))}
          </div>
        ) : isError ? (
          <div className="flex flex-col items-center justify-center text-center py-24 gap-4">
            <div className="w-20 h-20 rounded-full bg-red-50 flex items-center justify-center">
              <Heart className="w-9 h-9 text-red-300" />
            </div>
            <div>
              <h2 className="font-black text-xl mb-1">تعذّر تحميل المفضلة</h2>
              <p className="text-gray-600 text-sm">تحقق من اتصالك بالإنترنت وأعد المحاولة</p>
            </div>
          </div>
        ) : favoriteRestaurants.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-24 gap-4">
            <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center">
              <Heart className="w-9 h-9 text-primary" />
            </div>
            <div>
              <h2 className="font-black text-xl mb-1">لا توجد مطاعم مفضلة</h2>
              <p className="text-gray-600 text-sm leading-relaxed max-w-xs mx-auto">
                تصفح المطاعم واضغط على قلب أي مطعم لحفظه هنا
              </p>
            </div>
            <Link href="/" className="h-12 px-8 rounded-2xl bg-primary text-white font-black text-sm shadow-sm shadow-primary/30 hover:bg-primary/90 transition-all mt-2 inline-flex items-center">
                تصفح المطاعم
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {favoriteRestaurants.map((restaurant) => {
              const isCafe = restaurant.kind === "cafe";
              const activePkgs = restaurant.packages?.filter(isPopulatedPackage) ?? [];
              const packageGroups = groupPackages(restaurant.packages, isCafe ? ["breakfast", "evening"] : ["breakfast", "lunch", "dinner"]);
              const comparablePrice = (pkg: typeof activePkgs[number]) => {
                const code = pkg.currencyCode ?? "USD";
                const rate = code === "USD" ? 1 : countries.find((c) => c.currencyCode === code)?.rateFromUsd;
                return rate ? pkg.price / rate : Infinity;
              };
              const cheapestPackage = [...activePkgs].sort((a, b) => comparablePrice(a) - comparablePrice(b))[0];

              return (
                <div key={restaurant.id} data-testid={`card-favorite-${restaurant.id}`} className="block group min-w-0">
                  <div className="bg-white rounded-[1.5rem] overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 hover:-translate-y-1">
                    <div className="relative h-44 bg-gray-100 overflow-hidden">
                      <Link href={`/restaurant/${restaurant.id}`} data-testid={`link-favorite-venue-${restaurant.id}`} aria-label={branchName(restaurant, language)} className="absolute inset-0 block">
                      {restaurant.logoUrl ? (
                        <VisitorImage
                          src={restaurant.logoUrl}
                          alt={branchName(restaurant, language)}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          overlay={<div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />}
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Store className="h-12 w-12 text-gray-300" />
                        </div>
                      )}
                      </Link>

                      {/* Rating */}
                      <div className="absolute top-3 right-3 flex items-center gap-1 bg-white rounded-full px-2.5 py-1 shadow-sm">
                        <Star className="h-3 w-3 fill-primary text-primary" />
                        <span className="text-xs font-black text-gray-800">{isNaN(parseFloat(restaurant.rating)) ? "—" : parseFloat(restaurant.rating).toFixed(1)}</span>
                      </div>

                      {/* Remove fav */}
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          const removedId = restaurant.id;
                          const removedName = branchName(restaurant, language);
                          toggleFavorite(removedId);
                          toast({
                            title: "تمت إزالة المنشأة من المفضلة",
                            description: removedName,
                            action: (
                              <ToastAction altText="تراجع" onClick={() => toggleFavorite(removedId)}>
                                تراجع
                              </ToastAction>
                            ),
                          });
                        }}
                        type="button"
                        data-testid={`button-remove-favorite-${restaurant.id}`}
                        aria-label="إزالة من المفضلة"
                        className="absolute top-3 left-3 w-8 h-8 rounded-full bg-white/90 backdrop-blur flex items-center justify-center shadow-sm hover:scale-110 transition-transform"
                      >
                        <Heart aria-label="إزالة من المفضلة" className="h-4 w-4 fill-primary text-primary" />
                      </button>

                      {/* Min price */}
                      {cheapestPackage && (
                        <div className="absolute bottom-3 left-3 bg-white/95 rounded-xl px-2.5 py-1 shadow-sm">
                          <span className="text-xs text-gray-600">يبدأ من</span>
                          <span className="font-black text-primary text-sm">{formatPrice(cheapestPackage.price, cheapestPackage.currencyCode)}</span>
                        </div>
                      )}

                      {/* Kind badge */}
                      <div className="absolute bottom-3 right-3">
                        <span className={cn(
                          "text-xs font-bold px-2 py-0.5 rounded-full",
                          "bg-primary/80 text-white"
                        )}>
                          {isCafe ? "كافيه" : (() => { const c = branchCuisine(restaurant, language); return c.isAuthoredEn ? <span {...noTranslate}>{c.text}</span> : (c.text || "مطعم"); })()}
                        </span>
                      </div>
                    </div>

                    <Link href={`/restaurant/${restaurant.id}`} className="block p-4">
                      <h3 className="font-black text-base line-clamp-1 tracking-tight" {...noTranslate}>{branchName(restaurant, language)}</h3>
                      <p className="text-xs text-gray-600 line-clamp-2 mt-1 leading-relaxed" {...noTranslate}>{branchSummary(restaurant, language)}</p>
                    </Link>
                    {packageGroups.length > 0 && (
                      <div className="flex gap-2.5 px-4 pb-4 overflow-x-auto snap-x snap-mandatory" style={{ scrollbarWidth: "none" }}>
                        {packageGroups.map((g) => (
                          <PackageCardRow
                            key={g.mealType}
                            packages={g.packages}
                            mealType={g.mealType}
                            onOpen={(index) => {
                              trackEvent("package_viewer_opened", { venue_id: restaurant.id, meal_type: g.mealType, source: "favorites" });
                              setViewer({ packages: g.packages, index, mealType: g.mealType, venueId: restaurant.id, venueName: branchName(restaurant, language) });
                            }}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <PackageViewer selection={viewer} onClose={() => setViewer(null)} />
    </div>
  );
}
