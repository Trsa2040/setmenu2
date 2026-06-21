import { useGetRestaurant, useRecordRestaurantEvent } from "@workspace/api-client-react";
import { useParams, useLocation } from "wouter";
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
  const { data: restaurant, isLoading } = useGetRestaurant(restaurantId, { query: { enabled: !!restaurantId, queryKey: ["restaurant", restaurantId] } });
  const { toggleFavorite, isFavorite } = useFavorites();
  const recordEvent = useRecordRestaurantEvent();
  const { toast } = useToast();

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

      {/* Hero Cover — venue photo 420×186 ratio */}
      <div className="relative w-full bg-gray-200 overflow-hidden" style={{ aspectRatio: "420/186" }}>
        {restaurant.venueGallery?.[0] ? (
          <img src={restaurant.venueGallery[0].url} alt="Cover" className="w-full h-full object-cover" />
        ) : restaurant.logoUrl ? (
          <img src={restaurant.logoUrl} alt="Cover fallback" className="w-full h-full object-cover opacity-60 blur-sm scale-110" />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-black/20" />

        {/* Back button */}
        <button
          onClick={() => navigate("/")}
          className="absolute top-4 right-4 w-10 h-10 rounded-full bg-black/30 backdrop-blur-sm flex items-center justify-center text-white hover:bg-black/50 transition-all"
        >
          <ChevronRight className="h-5 w-5" />
        </button>

        {/* Fav + Share */}
        <div className="absolute top-4 left-4 flex gap-2">
          <button
            onClick={() => toggleFavorite(restaurant.id)}
            className="w-10 h-10 rounded-full bg-black/30 backdrop-blur-sm flex items-center justify-center hover:bg-black/50 transition-all"
          >
            <Heart className={cn("h-5 w-5", fav ? "fill-red-500 text-red-500" : "text-white")} />
          </button>
          <button
            onClick={() => handleAction("share")}
            className="w-10 h-10 rounded-full bg-black/30 backdrop-blur-sm flex items-center justify-center text-white hover:bg-black/50 transition-all"
          >
            <Share2 className="h-4 w-4" />
          </button>
        </div>

        {/* Rating badge */}
        <div className="absolute bottom-4 left-4 flex items-center gap-1.5 bg-white/95 rounded-full px-3 py-1.5 shadow-lg">
          <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
          <span className="font-black text-sm">{parseFloat(restaurant.rating).toFixed(1)}</span>
          <span className="text-gray-400 text-xs">({restaurant.ratingCount})</span>
        </div>
      </div>

      {/* Restaurant Info Card */}
      <div className="bg-white mx-4 -mt-6 rounded-[1.5rem] shadow-lg p-5 relative z-10">
        <div className="flex items-start gap-4">
          <div className="w-16 h-16 rounded-2xl overflow-hidden border-2 border-gray-100 shadow-sm shrink-0 bg-gray-100">
            {restaurant.logoUrl ? (
              <img src={restaurant.logoUrl} alt={restaurant.name} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-primary/10 text-primary font-black text-xl">
                {restaurant.name.charAt(0)}
              </div>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="font-black text-2xl tracking-tight leading-tight">{restaurant.name}</h1>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <span className={cn(
                "text-xs font-bold px-2.5 py-1 rounded-full",
                isCafe ? "bg-amber-100 text-amber-700" : "bg-primary/10 text-primary"
              )}>
                {cuisineLabel}
              </span>
            </div>
          </div>
        </div>
        <p className="text-gray-500 text-sm leading-relaxed mt-3">{restaurant.summary}</p>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-3 mt-4">
          <button
            onClick={() => handleAction("call")}
            className="flex items-center justify-center gap-2 h-12 rounded-2xl bg-emerald-500 text-white font-black text-sm shadow-sm shadow-emerald-200 hover:bg-emerald-600 transition-all active:scale-95"
            data-testid="button-detail-call"
          >
            <Phone className="h-4 w-4" /> اتصال
          </button>
          <button
            onClick={() => handleAction("location")}
            className="flex items-center justify-center gap-2 h-12 rounded-2xl bg-gray-100 text-gray-700 font-black text-sm hover:bg-gray-200 transition-all active:scale-95"
            data-testid="button-detail-location"
          >
            <MapPin className="h-4 w-4 text-primary" /> الموقع
          </button>
        </div>
      </div>

      {/* Venue Gallery Strip — all images, horizontal scroll */}
      {(restaurant.venueGallery?.length ?? 0) > 1 && (
        <div className="mt-4 mb-1">
          <div
            dir="ltr"
            className="flex gap-2.5 overflow-x-auto snap-x snap-mandatory px-4 pb-2 scroll-smooth"
            style={{ scrollbarWidth: "none" }}
          >
            {restaurant.venueGallery!.map((img, idx) => (
              <div
                key={idx}
                className="snap-start shrink-0 rounded-2xl overflow-hidden bg-gray-100 shadow-sm"
                style={{ width: 148, height: 110 }}
              >
                <img
                  src={img.url}
                  alt={img.alt || `صورة ${idx + 1}`}
                  className="w-full h-full object-cover"
                />
              </div>
            ))}
          </div>
        </div>
      )}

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
                        <PackageCard key={pkg.id} pkg={pkg} badgeClass={meta.badge} />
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
                        <span className="font-black text-primary text-sm whitespace-nowrap shrink-0">{item.price} ر</span>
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
    </div>
  );
}

function PackageCard({ pkg, badgeClass }: {
  pkg: { id: number; title: string; imageUrl: string; price: number; shortDescription: string };
  badgeClass: string;
}) {
  return (
    <div className="snap-start shrink-0 w-64 bg-white rounded-[1.5rem] overflow-hidden shadow-sm hover:shadow-lg transition-all border border-gray-100">
      {/* Meal image — 420×283 landscape ratio */}
      <div className="relative w-full bg-gray-100 overflow-hidden" style={{ aspectRatio: "420/283" }}>
        {pkg.imageUrl ? (
          <img src={pkg.imageUrl} alt={pkg.title} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-gray-300 text-3xl">🍽️</div>
        )}
      </div>
      <div className="p-3.5 space-y-2">
        <div className="flex justify-between items-start gap-2">
          <h4 className="font-black text-sm line-clamp-1 leading-tight">{pkg.title}</h4>
          <span className={cn("text-xs font-black px-2 py-0.5 rounded-full whitespace-nowrap shrink-0", badgeClass)}>
            {pkg.price} ر
          </span>
        </div>
        <p className="text-xs text-gray-500 line-clamp-2 leading-relaxed">{pkg.shortDescription}</p>
        <div className="flex items-center gap-1 text-xs font-bold text-emerald-600 pt-0.5">
          <CheckCircle2 className="w-3 h-3" /> متاح اليوم
        </div>
      </div>
    </div>
  );
}
