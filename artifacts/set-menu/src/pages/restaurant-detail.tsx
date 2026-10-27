import { useGetRestaurant, useRecordRestaurantEvent, useRateRestaurant, getGetRestaurantQueryKey, useListAds, getListAdsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useParams, useLocation } from "wouter";
import { useRef, useState, useEffect } from "react";
import { Heart, MapPin, Phone, Mail, Share2, CheckCircle2, Star, UtensilsCrossed, Sun, Moon, Coffee, BookOpen, ArrowRight, ChevronRight, X, ZoomIn } from "lucide-react";
import { useFavorites } from "@/hooks/use-favorites";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { LanguageToggle, useLanguage, type AppLanguage } from "@/lib/i18n";
import { CurrencySwitcher } from "@/lib/currency";
import { branchCuisine, branchName, branchSummary, localized, noTranslate } from "@/lib/branch-locale";
import { useVisitorAuth } from "@/components/visitor-auth";
import { useCurrency } from "@/lib/currency-context";
import type { MealPackage } from "@workspace/api-client-react";

const MEAL_META: Record<string, { label: string; icon: typeof Sun; bg: string; badge: string }> = {
  breakfast: { label: "فطور", icon: Sun, bg: "bg-amber-50", badge: "bg-amber-100 text-amber-700" },
  lunch: { label: "غداء", icon: UtensilsCrossed, bg: "bg-orange-50", badge: "bg-orange-100 text-orange-700" },
  dinner: { label: "عشاء", icon: Moon, bg: "bg-indigo-50", badge: "bg-indigo-100 text-indigo-700" },
  evening: { label: "قهوة مساء", icon: Coffee, bg: "bg-rose-50", badge: "bg-rose-100 text-rose-700" },
  coffee: { label: "قهوة", icon: Coffee, bg: "bg-amber-50", badge: "bg-amber-100 text-amber-800" },
};

function ImageLightbox({ images, startIdx, onClose }: { images: { url: string; alt: string }[]; startIdx: number; onClose: () => void }) {
  const { t } = useLanguage();
  const [idx, setIdx] = useState(startIdx);
  const prev = () => setIdx((i) => (i - 1 + images.length) % images.length);
  const next = () => setIdx((i) => (i + 1) % images.length);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") prev();
      else if (e.key === "ArrowRight") next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [images.length]);

  return (
    <div role="dialog" aria-modal="true" aria-label={t("عرض الصورة")} data-testid="venue-lightbox" className="fixed inset-0 z-[100] bg-black/90 flex items-center justify-center" onClick={onClose}>
      <button onClick={onClose} autoFocus aria-label={t("إغلاق")} className="absolute top-4 left-4 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white z-10">
        <X className="h-5 w-5" />
      </button>
      <p className="absolute top-4 left-1/2 -translate-x-1/2 text-white/60 text-sm font-bold">{idx + 1} / {images.length}</p>
      <button onClick={(e) => { e.stopPropagation(); prev(); }} className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white z-10 disabled:opacity-30" disabled={images.length <= 1}>
        <ChevronRight className="h-5 w-5" />
      </button>
      <img
        src={images[idx].url}
        alt={images[idx].alt}
        data-testid="venue-lightbox-image"
        className="max-w-[90vw] max-h-[85vh] object-contain rounded-xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      />
      <button onClick={(e) => { e.stopPropagation(); next(); }} className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white z-10 disabled:opacity-30" disabled={images.length <= 1}>
        <ArrowRight className="h-5 w-5" />
      </button>
    </div>
  );
}

export default function RestaurantDetail() {
  const { id } = useParams();
  const [, navigate] = useLocation();
  const restaurantId = parseInt(id || "0", 10);
  const { data: restaurant, isLoading, isError } = useGetRestaurant(restaurantId, { request: { cache: "no-cache" }, query: { enabled: !!restaurantId, queryKey: getGetRestaurantQueryKey(restaurantId) } });
  const { data: restaurantAds } = useListAds({ restaurantId }, { query: { enabled: !!restaurantId, queryKey: getListAdsQueryKey({ restaurantId }) } });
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
  const [lightboxImages, setLightboxImages] = useState<{ url: string; alt: string }[] | null>(null);
  const [lightboxIdx, setLightboxIdx] = useState(0);
  const [headerVisible, setHeaderVisible] = useState(false);
  const [shareSheetOpen, setShareSheetOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setHeaderVisible(window.scrollY > 200);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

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

  const openLightbox = (images: { url: string; alt: string }[], idx: number) => {
    setLightboxImages(images);
    setLightboxIdx(idx);
  };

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
        <div className="text-6xl">⚠️</div>
        <p className="font-black text-xl">تعذّر تحميل بيانات المنشأة</p>
        <p className="text-muted-foreground text-sm">يرجى التحقق من اتصالك بالإنترنت والمحاولة مجدداً</p>
        <button onClick={() => navigate("/")} className="h-12 px-8 rounded-2xl bg-primary text-white font-bold">
          العودة للرئيسية
        </button>
      </div>
    );
  }

  if (!restaurant) {
    return (
      <div className="min-h-screen bg-[#f8f8f8] flex flex-col items-center justify-center gap-4 text-center p-8">
        <div className="text-6xl">🍽️</div>
        <p className="font-black text-xl">المطعم غير موجود</p>
        <button onClick={() => navigate("/")} className="h-12 px-8 rounded-2xl bg-primary text-white font-bold">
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
  const mealsByType = mealOrder.map((mealType) => ({
    mealType,
    meta: MEAL_META[mealType],
    packages: restaurant.packages?.filter((p) => p.mealType === mealType && p.isActive) || [],
  }));

  const groupedMenu = (restaurant.menuItems || []).reduce<Record<string, typeof restaurant.menuItems>>((acc, item) => {
    const key = item.category || "أخرى";
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});

  return (
    <div className="min-h-screen bg-[#f8f8f8]" dir="rtl">

      {/* Sticky mini-header — appears after scrolling past hero */}
      <div className={cn(
        "fixed top-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-sm border-b border-gray-100 shadow-sm transition-all duration-200",
        headerVisible ? "translate-y-0 opacity-100" : "-translate-y-full opacity-0"
      )}>
        <div className="flex items-center gap-3 px-4 h-12 max-w-2xl mx-auto">
          <button
            onClick={() => navigate("/")}
            className="w-8 h-8 rounded-xl bg-gray-100 flex items-center justify-center text-gray-600 hover:bg-gray-200 transition-colors shrink-0"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
          {restaurant.logoUrl && (
            <img src={restaurant.logoUrl} alt="" className="w-7 h-7 rounded-lg object-cover border border-gray-100 shrink-0" />
          )}
          <span className="font-black text-sm truncate flex-1" {...noTranslate}>{displayName}</span>
          <button
            onClick={() => toggleFavorite(restaurant.id)}
            className={cn("w-8 h-8 rounded-xl flex items-center justify-center transition-all shrink-0",
              fav ? "bg-red-50 text-red-500" : "bg-gray-100 text-gray-400 hover:text-red-400")}
          >
            <Heart className={cn("h-4 w-4", fav && "fill-current")} />
          </button>
        </div>
      </div>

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
            onImageClick={(idx) => openLightbox(heroSlides.map((s) => ({ url: s.url, alt: s.alt ?? displayName })), idx)}
          />
        );
      })()}

      {/* Restaurant Info Card */}
      <div className="bg-white mx-4 mt-2 rounded-[1.25rem] shadow-md px-4 py-3.5 relative z-10">

        {/* Row: logo + name/type + action icons */}
        <div className="flex items-center gap-3">
          {/* Logo */}
          <div className="w-12 h-12 rounded-xl overflow-hidden border border-gray-100 shadow-sm shrink-0 bg-gray-100">
            {restaurant.logoUrl ? (
              <img src={restaurant.logoUrl} alt={displayName} loading="lazy" className="w-full h-full object-cover" />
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
              <span className={cn(
                "text-[11px] font-bold px-2 py-0.5 rounded-full",
                isCafe ? "bg-amber-100 text-amber-700" : "bg-primary/10 text-primary"
              )} {...(cuisinePick.isAuthoredEn ? noTranslate : {})}>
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

          {/* Action icon buttons */}
          <div className="flex items-center gap-2 shrink-0">
            {restaurant.phone ? (
              <a
                href={`tel:${restaurant.phone}`}
                onClick={() => handleAction("call")}
                data-testid="button-detail-call"
                className="w-9 h-9 rounded-xl bg-emerald-500 flex items-center justify-center shadow-sm shadow-emerald-200 hover:bg-emerald-600 active:scale-95 transition-all"
                title="اتصال"
              >
                <Phone className="h-4 w-4 text-white" />
              </a>
            ) : (
              <span className="w-9 h-9 rounded-xl bg-emerald-500/40 flex items-center justify-center cursor-not-allowed" title="رقم الهاتف غير متاح">
                <Phone className="h-4 w-4 text-white/60" />
              </span>
            )}
            {(restaurant.googleMapsUrl || (restaurant.latitude != null && restaurant.longitude != null)) ? (
              <a
                href={restaurant.googleMapsUrl || `https://www.google.com/maps?q=${restaurant.latitude},${restaurant.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => handleAction("location")}
                data-testid="button-detail-location"
                className="w-9 h-9 rounded-xl bg-gray-100 flex items-center justify-center hover:bg-gray-200 active:scale-95 transition-all"
                title="الموقع على الخريطة"
              >
                <MapPin className="h-4 w-4 text-primary" />
              </a>
            ) : (
              <span className="w-9 h-9 rounded-xl bg-gray-100 flex items-center justify-center cursor-not-allowed opacity-40" title="الموقع غير متاح">
                <MapPin className="h-4 w-4 text-primary" />
              </span>
            )}
          </div>
        </div>

        {restaurant.email && (
          <a href={`mailto:${restaurant.email}`} data-testid="link-venue-email"
            className="mt-3 flex items-center gap-2 rounded-xl border border-border bg-white px-3 py-2 text-sm min-w-0 hover:bg-gray-50">
            <Mail aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />
            <span className="shrink-0 text-muted-foreground">{t("branch.email")}</span>
            <span dir="ltr" {...noTranslate} className="truncate">{restaurant.email}</span>
          </a>
        )}
        {/* Description */}
        {displaySummary ? (
          <p className="text-gray-400 text-[11px] leading-relaxed mt-2.5 line-clamp-2" {...noTranslate}>{displaySummary}</p>
        ) : null}
      </div>

      <div className="px-4 py-6 space-y-6 max-w-4xl mx-auto">

        {/* Meal Packages */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center">
              <UtensilsCrossed className="h-4 w-4 text-primary" />
            </div>
            <h2 className="font-black text-lg">الوجبات والعروض</h2>
          </div>

          <div className="space-y-5">
            {mealsByType.map(({ mealType, meta, packages }) => {
              const Icon = meta.icon;
              return (
                <div key={mealType} data-testid={`section-meal-${mealType}`}>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2.5">
                      <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center", meta.bg)}>
                        <Icon className="h-4 w-4 text-gray-600" />
                      </div>
                      <div>
                        <span className="font-black text-base">{meta.label}</span>
                        <span className="text-xs text-gray-400 mr-2 font-medium">
                          {packages.length > 0 ? `${packages.length} عروض` : "لا يوجد"}
                        </span>
                      </div>
                    </div>
                    {packages.length > 1 && (
                      <span className="text-xs text-gray-400 hidden sm:block">اسحب لتصفح</span>
                    )}
                  </div>

                  {packages.length === 0 ? (
                    <div className="bg-gray-50 rounded-2xl p-5 text-center text-sm text-gray-400 border border-dashed border-gray-200">
                      لم يُضف المطعم عرض {meta.label} اليوم
                    </div>
                  ) : (
                    <div
                      dir="rtl"
                      className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-2 -mx-4 px-4 scroll-smooth"
                      style={{ scrollbarWidth: "none" }}
                    >
                      {packages.map((pkg) => (
                        <PackageCard key={pkg.id} pkg={pkg} language={language} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Menu */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center">
              <BookOpen className="h-4 w-4 text-primary" />
            </div>
            <h2 className="font-black text-lg">المنيو والتسعيرة</h2>
          </div>

          {Object.keys(groupedMenu).length === 0 ? (
            <div className="bg-gray-50 rounded-2xl p-8 text-center text-gray-400 border border-dashed border-gray-200">
              لم يضف المطعم منيو تفصيلي حالياً
            </div>
          ) : (
            <div className="bg-white rounded-[1.5rem] shadow-sm overflow-hidden">
              {Object.entries(groupedMenu).map(([category, items], catIndex) => (
                <div key={category} data-testid={`menu-category-${category}`}
                  className={catIndex > 0 ? "border-t border-gray-100" : ""}
                >
                  <div className="bg-gray-50 px-5 py-3">
                    <h3 className="font-black text-sm text-primary">{category}</h3>
                  </div>
                  <ul className="px-5 divide-y divide-gray-50">
                    {items.map((item) => (
                      <li key={item.id} data-testid={`menu-item-${item.id}`} className="flex items-start justify-between py-3 gap-3">
                        <div className="min-w-0 flex-1" {...noTranslate}>
                          <span className="font-bold text-sm text-gray-800 block">{localized(item.name, item.nameEn, language)}</span>
                        </div>
                        <span className="font-black text-primary text-sm whitespace-nowrap shrink-0">{formatPrice(Number(item.price))}</span>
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
              <div className="w-8 h-8 rounded-xl bg-amber-100 flex items-center justify-center">
                <span className="text-amber-600 text-sm font-black">🔥</span>
              </div>
              <h2 className="font-black text-lg">عروض خاصة</h2>
            </div>
            <div className="space-y-3">
              {restaurantAds.map((ad) => (
                <div key={ad.id} className="bg-white rounded-[1.5rem] shadow-sm overflow-hidden border border-amber-100">
                  {ad.imageUrl && (
                    <img src={ad.imageUrl} alt={ad.title} className="w-full h-40 object-cover" />
                  )}
                  <div className="p-4">
                    <p className="font-black text-gray-900 text-base">{ad.title}</p>
                    {ad.description && <p className="text-sm text-gray-500 mt-1 leading-relaxed">{ad.description}</p>}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Bottom spacing */}
        <div className="h-8" />
      </div>

      {lightboxImages && (
        <ImageLightbox images={lightboxImages} startIdx={lightboxIdx} onClose={() => setLightboxImages(null)} />
      )}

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
                className="flex flex-col items-center gap-2 p-3 rounded-2xl hover:bg-green-50 transition-colors"
                onClick={() => setShareSheetOpen(false)}
              >
                <div className="w-12 h-12 rounded-full bg-green-500 flex items-center justify-center">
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
            <p className="text-gray-400 text-sm text-center mb-6">اختر عدد النجوم</p>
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
                      n <= (hoverStar || 0) ? "fill-amber-400 text-amber-400" : "text-gray-200 fill-gray-200"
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
  onImageClick,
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
  onImageClick?: (idx: number) => void;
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
            <img
              src={img.url}
              alt={img.alt || `صورة ${slideIdx + 1}`}
              loading="lazy"
              className="w-full h-full object-cover object-center"
              data-testid={`venue-slide-${slideIdx}`}
              onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
            />
            {onImageClick && (
              <button
                onClick={() => onImageClick(slideIdx)}
                data-testid={`button-open-venue-image-${slideIdx}`}
                className="absolute inset-0 cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
                aria-label={t("عرض الصورة")}
              >
              </button>
            )}
          </div>
        )) : (
          <div className="snap-start shrink-0 w-full h-full bg-gray-200" />
        )}
      </div>

      {/* Gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-black/20 pointer-events-none" />

      {/* One shared toolbar owns mobile settings and cover actions. No fixed
          layout controls can occupy these same coordinates on detail pages. */}
      <div data-testid="cover-top-controls" dir="ltr"
        className="absolute top-3 left-3 right-3 z-20 flex items-start justify-between gap-2 pointer-events-none">
        <div className="flex min-w-0 items-center gap-2 pointer-events-auto">
          <div className="flex items-center gap-2 md:hidden">
            <CurrencySwitcher compact className="rounded-full bg-white/95 shadow-sm backdrop-blur-sm [&_summary]:h-11 [&_summary]:min-w-11 [&_summary]:px-2 [&>div]:!left-0 [&>div]:!right-auto" />
            <LanguageToggle compact className="h-11 min-w-11 rounded-full bg-white/95 px-2 shadow-sm backdrop-blur-sm" />
          </div>
        <button onClick={onFav} aria-label={t("المفضلة")}
          className="h-11 w-11 shrink-0 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center hover:bg-black/60 transition-all"
        >
          <Heart className={cn("h-5 w-5", isFav ? "fill-red-500 text-red-500" : "text-white")} />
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
            ? "bg-amber-500/70 cursor-default"
            : "bg-black/30 active:scale-95 hover:bg-black/50"
        )}
      >
        <Star className={cn("h-4 w-4", hasRated ? "fill-white text-white" : "fill-amber-400 text-amber-400")} />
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
      {onImageClick && slides.length > 0 && (
        <button onClick={() => onImageClick(activeIdx)}
          aria-label={t("عرض الصورة")} data-testid="button-cover-zoom"
          className="absolute bottom-3 right-3 z-10 h-11 w-11 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center text-white hover:bg-black/60 transition-all">
          <ZoomIn className="h-5 w-5" />
        </button>
      )}
    </div>
  );
}

function PackageCard({ pkg, language }: { pkg: MealPackage; language: AppLanguage }) {
  const { formatPrice } = useCurrency();
  const title = localized(pkg.title, pkg.titleEn, language);
  const desc = localized(pkg.shortDescription, pkg.shortDescriptionEn, language);
  const ingredients = localized(pkg.ingredients, pkg.ingredientsEn, language);
  return (
    <div
      data-testid={`card-package-${pkg.id}`}
      className="snap-start shrink-0 relative rounded-[1.5rem] overflow-hidden shadow-lg"
      style={{ width: 200, aspectRatio: "3/4" }}
    >
      {pkg.imageUrl ? (
        <img src={pkg.imageUrl} alt={title} loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
      ) : (
        <div className="absolute inset-0 bg-gray-200 flex items-center justify-center"><UtensilsCrossed className="h-10 w-10 text-gray-400" /></div>
      )}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: "linear-gradient(to top, rgba(0,0,0,0.7) 0%, rgba(0,0,0,0.2) 50%, transparent 75%)" }}
      />
      <div className="absolute bottom-0 left-0 right-0 px-4 pb-2" dir={language === "en" ? "ltr" : "rtl"} {...noTranslate}>
        <div className="flex items-end justify-between gap-2">
          <h4 className="font-black text-white text-base leading-snug drop-shadow-md">{title}</h4>
          <span className="font-black text-white text-sm drop-shadow whitespace-nowrap shrink-0">{formatPrice(pkg.price)}</span>
        </div>
        {desc ? <p className="text-white/80 text-[11px] leading-relaxed mt-0.5 line-clamp-2 drop-shadow">{desc}</p> : null}
        {ingredients ? <p className="text-white/65 text-[10px] leading-relaxed mt-0.5 line-clamp-2 drop-shadow">{ingredients}</p> : null}
      </div>
    </div>
  );
}
