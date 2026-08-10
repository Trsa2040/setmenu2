import { useGetRestaurant, useRecordRestaurantEvent, useRateRestaurant, getGetRestaurantQueryKey } from "@workspace/api-client-react";
import { useParams, useLocation } from "wouter";
import { useRef, useState } from "react";
import { Heart, MapPin, Phone, Share2, CheckCircle2, Star, UtensilsCrossed, Sun, Moon, Coffee, BookOpen, ArrowRight, ChevronRight } from "lucide-react";
import { useFavorites } from "@/hooks/use-favorites";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const MEAL_META: Record<string, { label: string; icon: typeof Sun; bg: string; badge: string }> = {
  breakfast: { label: "فطور", icon: Sun, bg: "bg-amber-50", badge: "bg-amber-100 text-amber-700" },
  lunch: { label: "غداء", icon: UtensilsCrossed, bg: "bg-orange-50", badge: "bg-orange-100 text-orange-700" },
  dinner: { label: "عشاء", icon: Moon, bg: "bg-indigo-50", badge: "bg-indigo-100 text-indigo-700" },
  evening: { label: "قهوة مساء", icon: Coffee, bg: "bg-rose-50", badge: "bg-rose-100 text-rose-700" },
  coffee: { label: "قهوة", icon: Coffee, bg: "bg-amber-50", badge: "bg-amber-100 text-amber-800" },
};

export default function RestaurantDetail() {
  const { id } = useParams();
  const [, navigate] = useLocation();
  const restaurantId = parseInt(id || "0", 10);
  const { data: restaurant, isLoading, isError } = useGetRestaurant(restaurantId, { query: { enabled: !!restaurantId, queryKey: getGetRestaurantQueryKey(restaurantId) } });
  const { toggleFavorite, isFavorite } = useFavorites();
  const recordEvent = useRecordRestaurantEvent();
  const rateRestaurant = useRateRestaurant();
  const { toast } = useToast();
  const [ratingOpen, setRatingOpen] = useState(false);
  const [hoverStar, setHoverStar] = useState(0);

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
  const cuisineLabel = restaurant.cuisineType || (isCafe ? "مقهى" : "مطعم");

  const handleAction = (type: "call" | "location" | "share") => {
    recordEvent.mutate({ restaurantId: restaurant.id, data: { eventType: type } });
    if (type === "call" && restaurant.phone) {
      window.location.href = `tel:${restaurant.phone}`;
    } else if (type === "location" && restaurant.googleMapsUrl) {
      window.open(restaurant.googleMapsUrl, "_blank");
    } else if (type === "share") {
      if (navigator.share) {
        navigator.share({ title: restaurant.name, text: `شاهد عروض سيت منيو في ${restaurant.name}`, url: window.location.href }).catch(console.error);
      } else {
        navigator.clipboard.writeText(window.location.href);
        toast({ title: "تم نسخ الرابط", description: "يمكنك الآن مشاركته مع أصدقائك" });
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

      {/* Hero Cover — swipeable gallery carousel */}
      <HeroCover
        slides={
          restaurant.venueGallery && restaurant.venueGallery.length > 0
            ? restaurant.venueGallery
            : restaurant.logoUrl
              ? [{ url: restaurant.logoUrl, alt: restaurant.name, sortOrder: 0 }]
              : []
        }
        rating={restaurant.rating}
        ratingCount={restaurant.ratingCount}
        isFav={fav}
        onBack={() => navigate("/")}
        onFav={() => toggleFavorite(restaurant.id)}
        onShare={() => handleAction("share")}
        onRating={() => setRatingOpen(true)}
      />

      {/* Restaurant Info Card */}
      <div className="bg-white mx-4 mt-2 rounded-[1.25rem] shadow-md px-4 py-3.5 relative z-10">

        {/* Row: logo + name/type + action icons */}
        <div className="flex items-center gap-3">
          {/* Logo */}
          <div className="w-12 h-12 rounded-xl overflow-hidden border border-gray-100 shadow-sm shrink-0 bg-gray-100">
            {restaurant.logoUrl ? (
              <img src={restaurant.logoUrl} alt={restaurant.name} loading="lazy" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-primary/10 text-primary font-black text-lg">
                {restaurant.name?.charAt(0) ?? "؟"}
              </div>
            )}
          </div>

          {/* Name + cuisine */}
          <div className="flex-1 min-w-0">
            <h1 className="font-black text-lg leading-tight truncate">{restaurant.name}</h1>
            <span className={cn(
              "text-[11px] font-bold px-2 py-0.5 rounded-full inline-block mt-0.5",
              isCafe ? "bg-amber-100 text-amber-700" : "bg-primary/10 text-primary"
            )}>
              {cuisineLabel}
            </span>
          </div>

          {/* Action icon buttons */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => handleAction("call")}
              data-testid="button-detail-call"
              disabled={!restaurant.phone}
              className="w-9 h-9 rounded-xl bg-emerald-500 flex items-center justify-center shadow-sm shadow-emerald-200 hover:bg-emerald-600 active:scale-95 transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none"
              title={restaurant.phone ? "اتصال" : "رقم الهاتف غير متاح"}
            >
              <Phone className="h-4 w-4 text-white" />
            </button>
            <button
              onClick={() => handleAction("location")}
              data-testid="button-detail-location"
              disabled={!restaurant.googleMapsUrl}
              className="w-9 h-9 rounded-xl bg-gray-100 flex items-center justify-center hover:bg-gray-200 active:scale-95 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              title={restaurant.googleMapsUrl ? "الموقع على الخريطة" : "الموقع غير متاح"}
            >
              <MapPin className="h-4 w-4 text-primary" />
            </button>
          </div>
        </div>

        {/* Description */}
        {restaurant.summary ? (
          <p className="text-gray-400 text-[11px] leading-relaxed mt-2.5 line-clamp-2">{restaurant.summary}</p>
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
                        <PackageCard key={pkg.id} pkg={pkg} />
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
                      <li key={item.id} className="flex items-center justify-between py-3 gap-3">
                        <span className="font-bold text-sm text-gray-800">{item.name}</span>
                        <span className="font-black text-primary text-sm whitespace-nowrap shrink-0">{Number.isFinite(Number(item.price)) ? Number(item.price).toLocaleString("ar-SA") : "—"} ر.س</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Bottom spacing */}
        <div className="h-8" />
      </div>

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
                  disabled={rateRestaurant.isPending}
                  onMouseEnter={() => !rateRestaurant.isPending && setHoverStar(n)}
                  onMouseLeave={() => setHoverStar(0)}
                  onClick={() => {
                    setRatingOpen(false);
                    rateRestaurant.mutate(
                      { restaurantId, data: { stars: n } },
                      {
                        onSuccess: () => {
                          toast({ title: "شكراً على تقييمك!", description: "تم إرسال تقييمك بنجاح" });
                        },
                        onError: () => {
                          toast({ title: "حدث خطأ", description: "لم يتم إرسال التقييم، حاول مجدداً" });
                        },
                      }
                    );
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
}: {
  slides: { url: string; alt?: string; sortOrder?: number }[];
  rating: string;
  ratingCount: number;
  isFav: boolean;
  onBack: () => void;
  onFav: () => void;
  onShare: () => void;
  onRating: () => void;
}) {
  const [activeIdx, setActiveIdx] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  const onScroll = () => {
    if (!scrollRef.current) return;
    const el = scrollRef.current;
    const idx = Math.round(el.scrollLeft / el.offsetWidth);
    setActiveIdx(idx);
  };

  return (
    <div className="relative w-full bg-gray-200 overflow-hidden" style={{ aspectRatio: "420/186" }}>
      {/* Scrollable slides */}
      <div
        ref={scrollRef}
        dir="ltr"
        onScroll={onScroll}
        className="flex w-full h-full overflow-x-auto snap-x snap-mandatory scroll-smooth"
        style={{ scrollbarWidth: "none" }}
      >
        {slides.length > 0 ? slides.map((img, idx) => (
          <div key={idx} className="snap-start shrink-0 w-full h-full">
            <img src={img.url} alt={img.alt || `صورة ${idx + 1}`} loading="lazy" className="w-full h-full object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
          </div>
        )) : (
          <div className="snap-start shrink-0 w-full h-full bg-gray-200" />
        )}
      </div>

      {/* Gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-black/20 pointer-events-none" />

      {/* Back button */}
      <button onClick={onBack}
        className="absolute top-4 right-4 w-10 h-10 rounded-full bg-black/30 backdrop-blur-sm flex items-center justify-center text-white hover:bg-black/50 transition-all z-10"
      >
        <ChevronRight className="h-5 w-5" />
      </button>

      {/* Fav + Share */}
      <div className="absolute top-4 left-4 flex gap-2 z-10">
        <button onClick={onFav}
          className="w-10 h-10 rounded-full bg-black/30 backdrop-blur-sm flex items-center justify-center hover:bg-black/50 transition-all"
        >
          <Heart className={cn("h-5 w-5", isFav ? "fill-red-500 text-red-500" : "text-white")} />
        </button>
        <button onClick={onShare}
          className="w-10 h-10 rounded-full bg-black/30 backdrop-blur-sm flex items-center justify-center text-white hover:bg-black/50 transition-all"
        >
          <Share2 className="h-4 w-4" />
        </button>
      </div>

      {/* Rating badge — same style as fav/share */}
      <button
        onClick={onRating}
        className="absolute bottom-4 left-4 flex items-center gap-1 bg-black/30 backdrop-blur-sm rounded-full px-2.5 h-10 z-10 active:scale-95 transition-all hover:bg-black/50"
      >
        <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
        <span className="font-black text-sm text-white">{isNaN(parseFloat(rating)) ? "—" : parseFloat(rating).toFixed(1)}</span>
      </button>

      {/* Dot indicators — only when multiple images */}
      {slides.length > 1 && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-1.5 z-10">
          {slides.map((_, idx) => (
            <div key={idx}
              className={cn(
                "rounded-full transition-all duration-300",
                idx === activeIdx ? "w-5 h-1.5 bg-white" : "w-1.5 h-1.5 bg-white/50"
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function PackageCard({ pkg }: {
  pkg: { id: number; title: string; imageUrl: string; price: number; shortDescription: string };
}) {
  return (
    <div
      className="snap-start shrink-0 relative rounded-[1.5rem] overflow-hidden shadow-lg"
      style={{ width: 200, aspectRatio: "3/4" }}
    >
      {pkg.imageUrl ? (
        <img src={pkg.imageUrl} alt={pkg.title} loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
      ) : (
        <div className="absolute inset-0 bg-gray-200 flex items-center justify-center text-5xl">🍽️</div>
      )}

      {/* Subtle black gradient */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: "linear-gradient(to top, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.15) 45%, transparent 70%)" }}
      />

      {/* Text */}
      <div className="absolute bottom-0 left-0 right-0 px-4 pb-2" dir="rtl">
        <div className="flex items-end justify-between gap-2">
          <h4 className="font-black text-white text-base leading-snug drop-shadow-md">{pkg.title}</h4>
          <span className="font-black text-white text-sm drop-shadow whitespace-nowrap shrink-0">{Number.isFinite(pkg.price) ? pkg.price.toLocaleString("ar-SA") : "—"} ر.س</span>
        </div>
        {pkg.shortDescription ? (
          <p className="text-white/80 text-[11px] leading-relaxed mt-0.5 line-clamp-2 drop-shadow">
            {pkg.shortDescription}
          </p>
        ) : null}
      </div>
    </div>
  );
}
