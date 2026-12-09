import { useGetRestaurant, useRecordRestaurantEvent, useRateRestaurant, getGetRestaurantQueryKey } from "@workspace/api-client-react";
import { trackEvent } from "@/lib/analytics";
import { useQueryClient } from "@tanstack/react-query";
import { useParams, useLocation } from "wouter";
import { useRef, useState, useEffect } from "react";
import { Heart, MapPin, Phone, Mail, Share2, CheckCircle2, Star, UtensilsCrossed, Sun, Moon, Coffee, BookOpen, ChevronRight } from "lucide-react";
import { useFavorites } from "@/hooks/use-favorites";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n";
import { branchCuisine, branchName, branchSummary, localized, noTranslate } from "@/lib/branch-locale";
import { useVisitorAuth } from "@/components/visitor-auth";
import { useCurrency } from "@/lib/currency-context";
import { useCurrentVisitorAds } from "@/hooks/use-current-visitor-ads";
import { PackageCardRow, PackageViewer, VisitorAdCard, type PackageGroupSelection } from "@/components/package-viewer";
import { VisitorImage } from "@/components/visitor-image";
import { groupPackages } from "@/lib/visitor-packages";

const MEAL_META: Record<string, { label: string; icon: typeof Sun }> = {
  breakfast: { label: "فطور", icon: Sun },
  lunch: { label: "غداء", icon: UtensilsCrossed },
  dinner: { label: "عشاء", icon: Moon },
  evening: { label: "قهوة مساء", icon: Coffee },
  coffee: { label: "قهوة", icon: Coffee },
  offer: { label: "عروض خاصة", icon: UtensilsCrossed },
};

export default function RestaurantDetail() {
  const { id } = useParams();
  const [, navigate] = useLocation();
  const restaurantId = parseInt(id || "0", 10);
  const { data: restaurant, isLoading, isError } = useGetRestaurant(restaurantId, { request: { cache: "no-cache" }, query: { enabled: !!restaurantId, queryKey: getGetRestaurantQueryKey(restaurantId) } });
  const restaurantAds = useCurrentVisitorAds({ restaurantId });
  const [viewer, setViewer] = useState<PackageGroupSelection | null>(null);
  const { toggleFavorite, isFavorite } = useFavorites();
  const recordEvent = useRecordRestaurantEvent();
  const rateRestaurant = useRateRestaurant();
  const { requireVerification } = useVisitorAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { formatPrice } = useCurrency();
  const { language, t } = useLanguage();
  const [ratingOpen, setRatingOpen] = useState(false);
  const [hoverStar, setHoverStar] = useState(0);
  const [hasRated, setHasRated] = useState(() => !!sessionStorage.getItem(`rated-${restaurantId}`));
  const [shareSheetOpen, setShareSheetOpen] = useState(false);

  // Record page view once per browser session per restaurant (prevents re-recording on remount)
  const recordedViewRef = useRef(false);
  useEffect(() => {
    if (!restaurant) return;
    const key = `view-recorded-${restaurant.id}`;
    if (recordedViewRef.current || sessionStorage.getItem(key)) return;
    recordedViewRef.current = true;
    sessionStorage.setItem(key, "1");
    recordEvent.mutate({ restaurantId: restaurant.id, data: { eventType: "view" } });
  }, [restaurant?.id]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#f8f8f8]">
        <div className="h-64 bg-gray-200 animate-pulse" />
        <div className="p-4 space-y-4">
          <div className="h-8 bg-gray-200 rounded-2xl animate-pulse w-1/2" />
          <div className="h-4 bg-gray-100 rounded-xl animate-pulse" />
          <div className="h-4 bg-gray-100 rounded-xl animate-pulse w-3/4" />
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="min-h-screen bg-[#f8f8f8] flex flex-col items-center justify-center gap-4 text-center p-8">
        <UtensilsCrossed className="h-14 w-14 text-gray-400" />
        <p className="font-black text-xl">تعذّر تحميل بيانات المنشأة</p>
        <p className="text-muted-foreground text-sm">يرجى التحقق من اتصالك بالإنترنت والمحاولة مجدداً</p>
        <button onClick={() => navigate("/")} className="h-12 px-8 rounded-2xl bg-primary text-primary-foreground hover:bg-primary/90 font-bold">
          العودة للرئيسية
        </button>
      </div>
    );
  }

  if (!restaurant) {
    return (
      <div className="min-h-screen bg-[#f8f8f8] flex flex-col items-center justify-center gap-4 text-center p-8">
        <UtensilsCrossed className="h-14 w-14 text-gray-400" />
        <p className="font-black text-xl">المطعم غير موجود</p>
        <button onClick={() => navigate("/")} className="h-12 px-8 rounded-2xl bg-primary text-primary-foreground hover:bg-primary/90 font-bold">
          العودة للرئيسية
        </button>
      </div>
    );
  }

  const fav = isFavorite(restaurant.id);
  const isCafe = restaurant.kind === "cafe";
  const displayName = branchName(restaurant, language);
  const displaySummary = branchSummary(restaurant, language);
  const cuisinePick = branchCuisine(restaurant, language);
  const cuisineLabel = cuisinePick.isAuthoredEn ? cuisinePick.text : t(cuisinePick.text || (isCafe ? "مقهى" : "مطعم"));

  const handleAction = (type: "call" | "location" | "share") => {
    recordEvent.mutate({ restaurantId: restaurant.id, data: { eventType: type } });
    trackEvent("venue_action_clicked", { action: type, venue_id: restaurant.id, venue_kind: restaurant.kind || "restaurant" });
    if (type === "call" && restaurant.phone) {
      window.location.href = `tel:${restaurant.phone}`;
    } else if (type === "location" && restaurant.googleMapsUrl) {
      window.open(restaurant.googleMapsUrl, "_blank");
    } else if (type === "share") {
      if (navigator.share) {
        navigator.share({ title: displayName, text: `شاهد عروض سيت منيو في ${displayName}`, url: window.location.href }).catch(() => { /* user cancelled */ });
      } else {
        // Fallback: show share sheet
        setShareSheetOpen(true);
      }
    }
  };

  const mealOrder = isCafe ? (["breakfast", "evening"] as const) : (["breakfast", "lunch", "dinner"] as const);
  const mealsByType = groupPackages(restaurant.packages, mealOrder).map((g) => ({ ...g, meta: MEAL_META[g.mealType] ?? MEAL_META.offer }));

  const groupedMenu = (restaurant.menuItems || []).reduce<Record<string, typeof restaurant.menuItems>>((acc, item) => {
    const key = item.category || "أخرى";
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});

  return (
    <div data-testid="venue-detail-page" className="min-h-screen bg-[#f8f8f8] text-gray-900" dir={language === "en" ? "ltr" : "rtl"}>

      {/* Hero Cover — swipeable gallery carousel */}
      {(() => {
        const heroSlides = restaurant.venueGallery && restaurant.venueGallery.length > 0
          ? restaurant.venueGallery
          : restaurant.logoUrl
            ? [{ url: restaurant.logoUrl, alt: displayName, sortOrder: 0 }]
            : [];
        return (
          <HeroCover
            slides={heroSlides}
            rating={restaurant.rating}
            ratingCount={restaurant.ratingCount}
            isFav={fav}
            onBack={() => navigate("/")}
            onFav={() => toggleFavorite(restaurant.id)}
            onShare={() => handleAction("share")}
            hasRated={hasRated}
            onRating={() => {
              if (!hasRated) requireVerification(() => setRatingOpen(true), "تحقق من رقم جوالك قبل إضافة تقييمك.");
            }}
          />
        );
      })()}

      {/* Restaurant Info Card */}
      <div data-testid="venue-info-card" className="bg-white mx-4 md:mx-auto md:w-[calc(100%-2rem)] max-w-4xl mt-3 rounded-[1.25rem] border border-gray-200 shadow-sm p-4 relative z-10">

        {/* Row: logo + name/type + action icons */}
        <div data-testid="venue-identity-row" className="flex items-center gap-2 sm:gap-3">
          {/* Logo */}
          <div className="w-12 h-12 rounded-xl overflow-hidden border border-gray-100 shadow-sm shrink-0 bg-gray-100">
            {restaurant.logoUrl ? (
              <VisitorImage src={restaurant.logoUrl} alt={displayName} compact className="object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-primary/10 text-primary font-black text-lg">
                {displayName.charAt(0) || "؟"}
              </div>
            )}
          </div>

          {/* Name + cuisine + city */}
          <div className="flex-1 min-w-0">
            <h1 className="font-black text-lg leading-tight truncate" {...noTranslate}>{displayName}</h1>
            <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
              <span className="text-[11px] font-medium text-gray-600" {...(cuisinePick.isAuthoredEn ? noTranslate : {})}>
                {cuisineLabel}
              </span>
              {restaurant.cityNameAr && (
                <span className="text-[11px] text-muted-foreground flex items-center gap-0.5">
                  <MapPin className="h-2.5 w-2.5" />
                  <span {...noTranslate}>{(language === "en" && restaurant.cityNameEn?.trim()) || restaurant.cityNameAr}</span>
                </span>
              )}
            </div>
          </div>

          {/* Shared visitor accent; retain icon-only contacts in the logo row. */}
          <div data-testid="venue-contact-actions" className="flex shrink-0 items-center gap-1 sm:gap-2">
            {restaurant.phone ? (
              <a
                href={`tel:${restaurant.phone}`}
                onClick={() => handleAction("call")}
                data-testid="button-detail-call"
                className="h-10 w-10 rounded-xl border border-primary/20 bg-primary/10 text-primary flex items-center justify-center hover:bg-primary/20 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                title={language === "en" ? "Call" : "اتصال"}
                aria-label={language === "en" ? "Call" : "اتصال"}
              >
                <Phone aria-hidden="true" className="h-4 w-4" />
              </a>
            ) : (
              <span className="h-10 w-10 rounded-xl border border-gray-100 bg-gray-50 text-gray-300 flex items-center justify-center cursor-not-allowed" aria-disabled="true" aria-label={language === "en" ? "Phone unavailable" : "رقم الهاتف غير متاح"}>
                <Phone aria-hidden="true" className="h-4 w-4" />
              </span>
            )}
            {(restaurant.googleMapsUrl || (restaurant.latitude != null && restaurant.longitude != null)) ? (
              <a
                href={restaurant.googleMapsUrl || `https://www.google.com/maps?q=${restaurant.latitude},${restaurant.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => handleAction("location")}
                data-testid="button-detail-location"
                className="h-10 w-10 rounded-xl border border-primary/20 bg-primary/10 text-primary flex items-center justify-center hover:bg-primary/20 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                title={language === "en" ? "View on map" : "الموقع على الخريطة"}
                aria-label={language === "en" ? "View on map" : "الموقع على الخريطة"}
              >
                <MapPin aria-hidden="true" className="h-4 w-4" />
              </a>
            ) : (
              <span className="h-10 w-10 rounded-xl border border-gray-100 bg-gray-50 text-gray-300 flex items-center justify-center cursor-not-allowed" aria-disabled="true" aria-label={language === "en" ? "Location unavailable" : "الموقع غير متاح"}>
                <MapPin aria-hidden="true" className="h-4 w-4" />
              </span>
            )}
        {restaurant.email && (
          <a href={`mailto:${restaurant.email}`} data-testid="link-venue-email"
            aria-label={language === "en" ? "Email venue" : "مراسلة المنشأة بالبريد الإلكتروني"}
            title={`${language === "en" ? "Email" : "البريد الإلكتروني"}: ${restaurant.email}`}
            className="h-10 w-10 rounded-xl border border-primary/20 bg-primary/10 text-primary flex items-center justify-center hover:bg-primary/20 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <Mail aria-hidden="true" className="h-4 w-4" />
          </a>
        )}
          </div>
        </div>

        {displaySummary ? (
          <p className="text-gray-600 text-xs leading-relaxed mt-3" {...noTranslate}>{displaySummary}</p>
        ) : null}
      </div>

      <div className="px-4 py-6 space-y-6 max-w-6xl mx-auto">

        {/* Meal Packages — only categories with real packages */}
        {mealsByType.length > 0 && (
        <section>
          <div className="flex items-center gap-2 mb-4">
            <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center">
              <UtensilsCrossed className="h-4 w-4 text-primary" />
            </div>
            <h2 className="font-black text-lg">{t("الوجبات والعروض")}</h2>
          </div>

          <div className="space-y-5">
            {mealsByType.map(({ mealType, meta, packages }) => {
              const Icon = meta.icon;
              return (
                <div key={mealType} data-testid={`section-meal-${mealType}`}>
                  <div className="flex items-center gap-2.5 mb-3">
                    <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
                      <Icon className="h-4 w-4 text-primary" />
                    </div>
                    <h3 className="font-bold text-base">{t(meta.label)}</h3>
                    <span className="text-xs text-gray-600 font-medium" dir="ltr">{packages.length}</span>
                  </div>
                  <div
                    data-testid={`grid-meal-${mealType}`}
                    className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-2 -mx-4 px-4 scroll-smooth md:grid md:grid-cols-3 md:gap-4 md:overflow-visible md:snap-none md:mx-0 md:px-0 xl:grid-cols-4"
                    style={{ scrollbarWidth: "none" }}
                  >
                    {packages.map((pkg, index) => (
                      <PackageCardRow
                        key={pkg.id}
                        packages={[pkg]}
                        mealType={mealType}
                        labelMode="title"
                        responsive
                        onOpen={() => {
                          trackEvent("package_viewer_opened", { venue_id: restaurant.id, meal_type: mealType, source: "venue_detail" });
                          setViewer({ packages, index, mealType, venueId: restaurant.id, venueName: displayName });
                        }}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
        )}

        {/* Menu */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center">
              <BookOpen className="h-4 w-4 text-primary" />
            </div>
            <h2 className="font-black text-lg">{t("المنيو والتسعيرة")}</h2>
          </div>

          {Object.keys(groupedMenu).length === 0 ? (
            <div className="bg-gray-50 rounded-2xl p-8 text-center text-gray-600 border border-dashed border-gray-200">
              لم يضف المطعم منيو تفصيلي حالياً
            </div>
          ) : (
            <div className="bg-white rounded-[1.5rem] shadow-sm overflow-hidden">
              {Object.entries(groupedMenu).map(([category, items], catIndex) => (
                <div key={category} data-testid={`menu-category-${category}`}
                  className={catIndex > 0 ? "border-t border-gray-100" : ""}
                >
                  <div className="bg-gray-50 px-5 py-3">
                    <h3 className="font-bold text-base text-gray-700">{category}</h3>
                  </div>
                  <ul className="px-5 divide-y divide-gray-50">
                    {items.map((item) => (
                      <li key={item.id} data-testid={`menu-item-${item.id}`} className="flex items-start justify-between py-3 gap-3">
                        <div className="min-w-0 flex-1" {...noTranslate}>
                          <span className="font-bold text-sm text-gray-800 block">{localized(item.name, item.nameEn, language)}</span>
                        </div>
                        <span className="font-black text-primary text-sm whitespace-nowrap shrink-0">{formatPrice(Number(item.price), item.currencyCode)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Active ads for this restaurant */}
        {restaurantAds && restaurantAds.length > 0 && (
          <section>
            <div className="flex items-center gap-2 mb-4">
              <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center">
                <Star className="h-4 w-4 text-primary" />
              </div>
              <h2 className="font-black text-lg">عروض خاصة</h2>
            </div>
            <div className="space-y-3">
              {restaurantAds.map((ad) => <VisitorAdCard key={ad.id} ad={ad} venueDetail />)}
            </div>
          </section>
        )}

        {/* Bottom spacing */}
        <div className="h-8" />
      </div>

      <PackageViewer selection={viewer} onClose={() => setViewer(null)} />

      {/* ── Share Sheet ── */}
      {shareSheetOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center" onClick={() => setShareSheetOpen(false)}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
          <div className="relative bg-white w-full max-w-sm rounded-t-[2rem] px-6 pt-6 pb-10 shadow-2xl" dir="rtl" onClick={(e) => e.stopPropagation()}>
            <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto mb-6" />
            <h3 className="font-black text-lg text-center mb-6">مشاركة المنشأة</h3>
            <div className="grid grid-cols-3 gap-4">
              {/* WhatsApp */}
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`${displayName} — شاهد العروض على سيت منيو: ${window.location.href}`)}`}
                target="_blank" rel="noopener noreferrer"
                className="flex flex-col items-center gap-2 p-3 rounded-2xl hover:bg-gray-50 transition-colors"
                onClick={() => setShareSheetOpen(false)}
              >
                <div className="w-12 h-12 rounded-full bg-gray-900 flex items-center justify-center">
                  <svg viewBox="0 0 24 24" className="w-6 h-6 fill-white"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 0C5.373 0 0 5.373 0 12c0 2.118.554 4.107 1.523 5.831L0 24l6.326-1.499C8.017 23.445 9.966 24 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.898 0-3.664-.522-5.174-1.43L2.5 21.75l1.219-4.21A9.952 9.952 0 012 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z"/></svg>
                </div>
                <span className="text-xs font-bold text-gray-600">واتساب</span>
              </a>
              {/* Twitter/X */}
              <a
                href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(`${displayName} على سيت منيو`)}&url=${encodeURIComponent(window.location.href)}`}
                target="_blank" rel="noopener noreferrer"
                className="flex flex-col items-center gap-2 p-3 rounded-2xl hover:bg-gray-50 transition-colors"
                onClick={() => setShareSheetOpen(false)}
              >
                <div className="w-12 h-12 rounded-full bg-black flex items-center justify-center">
                  <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.73-8.835L1.254 2.25H8.08l4.253 5.622 5.912-5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
                </div>
                <span className="text-xs font-bold text-gray-600">تويتر</span>
              </a>
              {/* Copy link */}
              <button
                className="flex flex-col items-center gap-2 p-3 rounded-2xl hover:bg-gray-50 transition-colors"
                onClick={() => {
                  if (navigator.clipboard?.writeText) {
                    void navigator.clipboard.writeText(window.location.href).then(() => { toast({ title: "تم نسخ الرابط" }); setShareSheetOpen(false); });
                  } else {
                    toast({ title: "رابط المنشأة", description: window.location.href });
                    setShareSheetOpen(false);
                  }
                }}
              >
                <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center">
                  <Share2 className="w-5 h-5 text-gray-600" />
                </div>
                <span className="text-xs font-bold text-gray-600">نسخ الرابط</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Rating Dialog ── */}
      {ratingOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center"
          onClick={() => setRatingOpen(false)}
        >
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
          <div
            className="relative bg-white w-full max-w-sm rounded-t-[2rem] px-6 pt-6 pb-10 shadow-2xl"
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto mb-6" />
            <h3 className="font-black text-lg text-center mb-1">قيّم المطعم</h3>
            <p className="text-gray-600 text-sm text-center mb-6">اختر عدد النجوم</p>
            <div className="flex justify-center gap-3 mb-8" dir="ltr">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  disabled={rateRestaurant.isPending || hasRated}
                  onMouseEnter={() => !rateRestaurant.isPending && !hasRated && setHoverStar(n)}
                  onMouseLeave={() => setHoverStar(0)}
                  onClick={() => {
                    requireVerification(() => {
                      rateRestaurant.mutate(
                      { restaurantId, data: { stars: n } },
                      {
                        onSuccess: () => {
                          sessionStorage.setItem(`rated-${restaurantId}`, "1");
                          setHasRated(true);
                          setRatingOpen(false);
                          trackEvent("venue_rated", { venue_id: restaurantId, venue_kind: restaurant.kind || "restaurant", stars: n });
                          void queryClient.invalidateQueries({ queryKey: getGetRestaurantQueryKey(restaurantId) });
                          toast({ title: "شكراً على تقييمك!", description: "تم إرسال تقييمك بنجاح" });
                        },
                        onError: (err: unknown) => {
                          setRatingOpen(false);
                          const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
                          if (msg?.includes("أرسلت تقييمك")) {
                            toast({ title: "تقييم مسبق", description: "لقد أرسلت تقييمك لهذه المنشأة بالفعل" });
                          } else {
                            toast({ title: "حدث خطأ", description: "لم يتم إرسال التقييم، حاول مجدداً" });
                          }
                        },
                      }
                      );
                    }, "تحقق من رقم جوالك قبل إضافة تقييمك.");
                  }}
                  className="transition-transform active:scale-90 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Star
                    className={cn(
                      "h-10 w-10 transition-colors",
                      n <= (hoverStar || 0) ? "fill-primary text-primary" : "text-gray-200 fill-gray-200"
                    )}
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Hero Carousel ── */
function HeroCover({
  slides,
  rating,
  ratingCount,
  isFav,
  onBack,
  onFav,
  onShare,
  onRating,
  hasRated,
}: {
  slides: { url: string; alt?: string; sortOrder?: number }[];
  rating: string;
  ratingCount: number;
  isFav: boolean;
  hasRated: boolean;
  onBack: () => void;
  onFav: () => void;
  onShare: () => void;
  onRating: () => void;
}) {
  const { t } = useLanguage();
  const [activeIdx, setActiveIdx] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  const onScroll = () => {
    if (!scrollRef.current) return;
    const el = scrollRef.current;
    const idx = Math.round(el.scrollLeft / el.offsetWidth);
    setActiveIdx(Math.max(0, Math.min(idx, slides.length - 1)));
  };

  return (
    <div data-testid="venue-gallery" className="relative w-full aspect-video bg-gray-200">
      {/* Scrollable slides */}
      <div
        ref={scrollRef}
        dir="ltr"
        onScroll={onScroll}
        className="flex w-full h-full overflow-x-auto snap-x snap-mandatory scroll-smooth"
        style={{ scrollbarWidth: "none" }}
      >
        {slides.length > 0 ? slides.map((img, slideIdx) => (
          <div key={slideIdx} className="snap-start shrink-0 w-full h-full relative group/slide">
            <VisitorImage
              src={img.url}
              alt={img.alt || `صورة ${slideIdx + 1}`}
              loading="lazy"
              className="object-cover object-center"
              data-testid={`venue-slide-${slideIdx}`}
              overlay={<div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-black/20 pointer-events-none" />}
            />
          </div>
        )) : (
          <div className="snap-start shrink-0 w-full h-full bg-gray-200" />
        )}
      </div>

      {/* Gradient overlay */}
      {slides.length === 0 && <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-black/20 pointer-events-none" />}

      {/* Cover actions only; language and currency controls belong on the visitor homepage. */}
      <div data-testid="cover-top-controls" dir="ltr"
        className="absolute top-3 left-3 right-3 z-20 flex items-start justify-between gap-2 pointer-events-none">
        <div className="flex min-w-0 items-center gap-2 pointer-events-auto">
        <button onClick={onFav} aria-label={t("المفضلة")}
          className="h-11 w-11 shrink-0 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center hover:bg-black/60 transition-all"
        >
          <Heart className={cn("h-5 w-5 text-white", isFav && "fill-white")} />
        </button>
        <button onClick={onShare} aria-label={t("مشاركة")}
          className="h-11 w-11 shrink-0 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center text-white hover:bg-black/60 transition-all"
        >
          <Share2 className="h-4 w-4" />
        </button>
        </div>
        <button onClick={onBack} aria-label={t("الصفحة الرئيسية")}
          className="pointer-events-auto h-11 w-11 shrink-0 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center text-white hover:bg-black/60 transition-all"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {/* Rating badge */}
      <button
        onClick={onRating}
        title={hasRated ? "لقد قيّمت هذه المنشأة بالفعل" : "قيّم المنشأة"}
        className={cn(
          "absolute bottom-3 left-3 flex items-center gap-1 backdrop-blur-sm rounded-full px-2.5 h-11 z-10 transition-all",
          hasRated
            ? "bg-black/60 cursor-default"
            : "bg-black/30 active:scale-95 hover:bg-black/50"
        )}
      >
        <Star className="h-4 w-4 fill-white text-white" />
        <span className="font-black text-sm text-white">{isNaN(parseFloat(rating)) ? "—" : parseFloat(rating).toFixed(1)}</span>
        {hasRated && <span className="text-[10px] text-white/80 font-bold">✓</span>}
      </button>

      {/* Dot indicators — only when multiple images */}
      {slides.length > 1 && (
        <div className="absolute bottom-[1.9375rem] left-1/2 -translate-x-1/2 flex max-w-[35%] gap-1.5 overflow-hidden z-10 pointer-events-none">
          {slides.map((_, idx) => (
            <div key={idx}
              className={cn(
                "shrink-0 rounded-full transition-all duration-300",
                idx === activeIdx ? "w-5 h-1.5 bg-white" : "w-1.5 h-1.5 bg-white/50"
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}
