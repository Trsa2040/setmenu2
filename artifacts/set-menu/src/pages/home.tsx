import { useListCities, useListRestaurants, ListRestaurantsParams } from "@workspace/api-client-react";
import { useMemo, useState } from "react";
import { Link } from "wouter";
import { Heart, Star, Store, MapPin, Check, UtensilsCrossed, Coffee, Navigation, X, Search, ChevronLeft, Sun, Moon, Clock } from "lucide-react";
import { useFavorites } from "@/hooks/use-favorites";
import { useGeolocation, distanceKm } from "@/hooks/use-geolocation";
import { cn } from "@/lib/utils";

const cuisineCategories = [
  { value: "all", label: "الكل", emoji: "🍽️", bg: "bg-primary", text: "text-white" },
  { value: "saudi", label: "سعودي", emoji: "🫕", bg: "bg-amber-50", text: "text-amber-700" },
  { value: "gulf", label: "خليجي", emoji: "🥘", bg: "bg-orange-50", text: "text-orange-700" },
  { value: "seafood", label: "أسماك", emoji: "🦞", bg: "bg-blue-50", text: "text-blue-700" },
  { value: "levant", label: "شامي", emoji: "🫔", bg: "bg-green-50", text: "text-green-700" },
  { value: "specialty", label: "مختصة", emoji: "☕", bg: "bg-yellow-50", text: "text-yellow-800" },
  { value: "dessert", label: "حلى", emoji: "🧁", bg: "bg-pink-50", text: "text-pink-700" },
  { value: "asian", label: "آسيوي", emoji: "🍜", bg: "bg-red-50", text: "text-red-700" },
] as const;

const mealTimes = [
  { value: "all", label: "الكل", icon: UtensilsCrossed, color: "text-gray-600" },
  { value: "breakfast", label: "فطور", icon: Sun, color: "text-amber-500" },
  { value: "lunch", label: "غداء", icon: Clock, color: "text-orange-500" },
  { value: "dinner", label: "عشاء", icon: Moon, color: "text-indigo-500" },
  { value: "cafe", label: "كفيه", icon: Coffee, color: "text-amber-700" },
] as const;

export default function Home() {
  const [cityId, setCityId] = useState<number | undefined>(undefined);
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<"restaurant" | "cafe" | undefined>(undefined);
  const [cuisine, setCuisine] = useState<(typeof cuisineCategories)[number]["value"]>("all");
  const [mealTime, setMealTime] = useState<(typeof mealTimes)[number]["value"]>("all");
  const [cityOpen, setCityOpen] = useState(false);

  const { data: cities, isLoading: isLoadingCities } = useListCities();

  const params: ListRestaurantsParams = {};
  if (kind) params.kind = kind;
  if (cityId) params.cityId = cityId;
  if (search) params.search = search;
  if (cuisine !== "all") params.cuisineType = cuisine;

  const { data: restaurants, isLoading: isLoadingRestaurants } = useListRestaurants(params);
  const { toggleFavorite, isFavorite } = useFavorites();
  const { coords, loading: locating, request: requestLocation, clear: clearLocation } = useGeolocation();

  const sortedRestaurants = useMemo(() => {
    if (!restaurants) return restaurants;
    let result = [...restaurants];
    if (mealTime !== "all" && mealTime !== "cafe") {
      result = result.filter((r) => r.packages?.some((p) => p.mealType === mealTime && p.isActive));
    }
    if (!coords) return result;
    return result
      .map((r) => {
        const lat = r.latitude ? parseFloat(r.latitude) : NaN;
        const lng = r.longitude ? parseFloat(r.longitude) : NaN;
        const d = Number.isFinite(lat) && Number.isFinite(lng)
          ? distanceKm(coords, { latitude: lat, longitude: lng })
          : Infinity;
        return { ...r, _distance: d };
      })
      .sort((a, b) => a._distance - b._distance);
  }, [coords, restaurants, mealTime]);

  const selectedCity = cities?.find((c) => c.id === cityId);

  return (
    <div className="min-h-screen bg-[#f8f8f8]" dir="rtl">

      {/* Mobile Top Bar */}
      <div className="md:hidden sticky top-0 z-40 bg-white px-4 pt-4 pb-3 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="text-xs text-gray-400 font-medium">موقعك الحالي</p>
            <button
              onClick={() => setCityOpen(!cityOpen)}
              className="flex items-center gap-1 font-black text-base text-foreground"
            >
              <MapPin className="h-4 w-4 text-primary" />
              {selectedCity ? selectedCity.nameAr : "كل المدن"}
              <ChevronLeft className={cn("h-4 w-4 text-gray-400 transition-transform", cityOpen && "-rotate-90")} />
            </button>
          </div>
          <div className="w-10 h-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-black shadow-sm">
            SM
          </div>
        </div>

        {/* City dropdown */}
        {cityOpen && (
          <div className="absolute top-full right-4 left-4 bg-white rounded-2xl shadow-xl border border-gray-100 z-50 overflow-hidden">
            {[{ id: undefined, nameAr: "كل المدن" }, ...(cities ?? [])].map((city) => (
              <button
                key={city.id ?? "all"}
                onClick={() => { setCityId(city.id as number | undefined); setCityOpen(false); }}
                className="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-50 transition-colors border-b border-gray-50 last:border-0"
              >
                <span className="font-bold text-sm">{city.nameAr}</span>
                {cityId === city.id && <Check className="h-4 w-4 text-primary" />}
              </button>
            ))}
          </div>
        )}

        {/* Search */}
        <div className="relative">
          <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="ابحث عن مطعم أو وجبة..."
            className="w-full h-11 rounded-2xl bg-gray-100 border-0 pr-10 pl-4 text-sm font-medium placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary/30"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            data-testid="input-search"
          />
          {search && (
            <button onClick={() => setSearch("")} className="absolute left-3 top-1/2 -translate-y-1/2">
              <X className="h-4 w-4 text-gray-400" />
            </button>
          )}
        </div>
      </div>

      {/* Desktop search header */}
      <div className="hidden md:block bg-white border-b border-gray-100 px-8 py-5">
        <div className="max-w-7xl mx-auto flex items-center gap-4">
          <div className="relative flex-1 max-w-xl">
            <Search className="absolute right-4 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="ابحث عن مطعم أو وجبة..."
              className="w-full h-12 rounded-2xl bg-gray-100 border-0 pr-11 pl-4 text-sm font-medium placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary/30"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              data-testid="input-search"
            />
          </div>

          <div className="flex items-center gap-2">
            {[{ id: undefined, nameAr: "كل المدن" }, ...(cities ?? [])].map((city) => (
              <button
                key={city.id ?? "all"}
                onClick={() => setCityId(city.id as number | undefined)}
                className={cn(
                  "h-10 px-4 rounded-xl text-sm font-bold transition-all border",
                  cityId === city.id
                    ? "bg-primary text-white border-primary"
                    : "bg-white text-gray-600 border-gray-200 hover:border-primary/40"
                )}
                data-testid={city.id ? `menu-item-city-${city.id}` : undefined}
              >
                {city.nameAr}
              </button>
            ))}
          </div>

          <button
            onClick={() => (coords ? clearLocation() : requestLocation())}
            disabled={locating}
            className={cn(
              "h-10 px-4 rounded-xl text-sm font-bold transition-all border flex items-center gap-2",
              coords ? "bg-primary text-white border-primary" : "bg-white text-gray-600 border-gray-200 hover:border-primary/40"
            )}
            data-testid="button-near-me"
          >
            <Navigation className={cn("h-4 w-4", locating && "animate-pulse")} />
            {locating ? "جاري..." : coords ? "الأقرب لي" : "قريب مني"}
            {coords && <X className="h-3 w-3 opacity-70" />}
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 md:px-8 py-5 space-y-6">

        {/* Hero Banner */}
        <div className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-l from-primary via-orange-500 to-amber-400 p-6 md:p-8 text-white shadow-lg shadow-primary/30">
          <div className="absolute left-0 bottom-0 opacity-20" style={{ backgroundImage: "radial-gradient(circle, white 2px, transparent 2px)", backgroundSize: "24px 24px", width: "50%", height: "100%" }} />
          <div className="absolute -left-8 -bottom-8 w-36 h-36 rounded-full bg-white/10" />
          <div className="absolute -left-2 -top-4 w-20 h-20 rounded-full bg-white/10" />
          <div className="relative">
            <p className="text-white/80 text-sm font-bold mb-1">عروض حصرية اليوم</p>
            <h1 className="text-2xl md:text-4xl font-black leading-tight mb-3">
              اكتشف أشهى<br />وجبات مدينتك
            </h1>
            <p className="text-white/80 text-sm leading-relaxed max-w-sm">
              فطور، غداء، وعشاء — أفضل العروض من أفضل المطاعم
            </p>
            <div className="mt-4 flex items-center gap-2 flex-wrap">
              <span className="bg-white/20 backdrop-blur-sm rounded-full px-3 py-1.5 text-xs font-bold">فطور يبدأ من 28 ر</span>
              <span className="bg-white/20 backdrop-blur-sm rounded-full px-3 py-1.5 text-xs font-bold">غداء يبدأ من 59 ر</span>
              <span className="bg-white/20 backdrop-blur-sm rounded-full px-3 py-1.5 text-xs font-bold">عشاء يبدأ من 79 ر</span>
            </div>
          </div>
        </div>

        {/* Cuisine Categories */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-black text-lg">نوع المطبخ</h2>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-2 -mx-4 px-4 md:mx-0 md:px-0 scroll-smooth" style={{ scrollbarWidth: "none" }}>
            {cuisineCategories.map((cat) => {
              const isActive = cuisine === cat.value;
              return (
                <button
                  key={cat.value}
                  onClick={() => setCuisine(cat.value)}
                  className="flex flex-col items-center gap-1.5 shrink-0 group"
                >
                  <div className={cn(
                    "w-16 h-16 rounded-2xl flex items-center justify-center text-2xl transition-all shadow-sm",
                    isActive ? "bg-primary shadow-primary/30 shadow-md scale-105" : `${cat.bg} hover:scale-105`
                  )}>
                    <span>{cat.emoji}</span>
                  </div>
                  <span className={cn(
                    "text-xs font-bold whitespace-nowrap transition-colors",
                    isActive ? "text-primary" : "text-gray-500"
                  )}>
                    {cat.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Meal Time Filter */}
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4 md:mx-0 md:px-0" style={{ scrollbarWidth: "none" }}>
          {mealTimes.map((t) => {
            const Icon = t.icon;
            const isActive = mealTime === t.value;
            return (
              <button
                key={t.value}
                onClick={() => {
                  setMealTime(t.value);
                  if (t.value === "cafe") setKind("cafe");
                  else setKind(t.value === "all" ? undefined : "restaurant");
                }}
                className={cn(
                  "flex items-center gap-2 h-9 px-4 rounded-full text-sm font-bold shrink-0 transition-all border",
                  isActive
                    ? "bg-foreground text-background border-foreground shadow-sm"
                    : "bg-white text-gray-600 border-gray-200 hover:border-gray-300"
                )}
              >
                <Icon className={cn("h-3.5 w-3.5", isActive ? "text-background" : t.color)} />
                {t.label}
              </button>
            );
          })}

          <div className="mr-auto shrink-0">
            <button
              onClick={() => (coords ? clearLocation() : requestLocation())}
              disabled={locating}
              className={cn(
                "flex items-center gap-2 h-9 px-4 rounded-full text-sm font-bold transition-all border md:hidden",
                coords ? "bg-primary text-white border-primary" : "bg-white text-gray-600 border-gray-200"
              )}
              data-testid="button-near-me"
            >
              <Navigation className={cn("h-3.5 w-3.5", locating && "animate-pulse")} />
              {locating ? "..." : coords ? "الأقرب لي" : "قريب مني"}
              {coords && <X className="h-3 w-3 opacity-70" />}
            </button>
          </div>
        </div>

        {/* Section title */}
        <div className="flex items-center justify-between -mb-2">
          <h2 className="font-black text-lg">
            {mealTime === "all" ? "جميع المطاعم" :
             mealTime === "breakfast" ? "عروض الفطور" :
             mealTime === "lunch" ? "عروض الغداء" :
             mealTime === "dinner" ? "عروض العشاء" :
             "الكفيهات"}
          </h2>
          <span className="text-sm text-gray-400 font-medium">
            {sortedRestaurants?.length ?? 0} مطعم
          </span>
        </div>

        {/* Restaurant Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {isLoadingRestaurants ? (
            Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="animate-pulse bg-white rounded-[1.5rem] overflow-hidden shadow-sm">
                <div className="h-40 bg-gray-200" />
                <div className="p-4 space-y-2">
                  <div className="h-4 bg-gray-200 rounded-full w-2/3" />
                  <div className="h-3 bg-gray-100 rounded-full w-full" />
                  <div className="h-3 bg-gray-100 rounded-full w-4/5" />
                </div>
              </div>
            ))
          ) : (sortedRestaurants?.length ?? 0) === 0 ? (
            <div className="col-span-full py-20 text-center">
              <div className="text-5xl mb-4">🍽️</div>
              <p className="text-gray-500 font-bold text-lg">لا توجد نتائج</p>
              <p className="text-gray-400 text-sm mt-1">جرب تغيير الفلتر أو المدينة</p>
            </div>
          ) : (
            sortedRestaurants?.map((restaurant) => {
              const fav = isFavorite(restaurant.id);
              const distance = (restaurant as { _distance?: number })._distance;
              const isCafe = restaurant.kind === "cafe";
              const mealOrder = isCafe ? ["breakfast", "evening"] : ["breakfast", "lunch", "dinner"];
              const activePkgs = restaurant.packages?.filter((p) => mealOrder.includes(p.mealType) && p.isActive) ?? [];
              const minPrice = activePkgs.length > 0 ? Math.min(...activePkgs.map((p) => p.price)) : null;

              return (
                <Link key={restaurant.id} href={`/restaurant/${restaurant.id}`} className="block group">
                  <div className="bg-white rounded-[1.5rem] overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 hover:-translate-y-1">

                    {/* Cover image area */}
                    <div className="relative h-44 bg-gradient-to-br from-gray-100 to-gray-200 overflow-hidden">
                      {restaurant.logoUrl ? (
                        <img
                          src={restaurant.logoUrl}
                          alt={restaurant.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Store className="h-12 w-12 text-gray-300" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />

                      {/* Top badges */}
                      <div className="absolute top-3 right-3 flex items-center gap-1.5">
                        <div className="flex items-center gap-1 bg-white rounded-full px-2.5 py-1 shadow-sm">
                          <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                          <span className="text-xs font-black text-gray-800">{parseFloat(restaurant.rating).toFixed(1)}</span>
                        </div>
                        {distance !== undefined && Number.isFinite(distance) && (
                          <div className="flex items-center gap-1 bg-white rounded-full px-2.5 py-1 shadow-sm">
                            <Navigation className="h-3 w-3 text-primary" />
                            <span className="text-xs font-bold text-gray-700">
                              {distance < 1 ? `${Math.round(distance * 1000)} م` : `${distance.toFixed(1)} كم`}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Fav button */}
                      <button
                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleFavorite(restaurant.id); }}
                        className="absolute top-3 left-3 w-8 h-8 rounded-full bg-white/90 backdrop-blur flex items-center justify-center shadow-sm hover:scale-110 transition-transform"
                      >
                        <Heart className={cn("h-4 w-4", fav ? "fill-red-500 text-red-500" : "text-gray-400")} />
                      </button>

                      {/* Bottom info overlay */}
                      <div className="absolute bottom-3 right-3 left-3 flex items-end justify-between">
                        <div>
                          <span className={cn(
                            "text-white/90 text-xs font-bold px-2 py-0.5 rounded-full",
                            isCafe ? "bg-amber-600/80" : "bg-primary/80"
                          )}>
                            {isCafe ? "كفيه" : restaurant.cuisineType ?? "مطعم"}
                          </span>
                        </div>
                        {minPrice !== null && (
                          <div className="bg-white/95 rounded-xl px-2.5 py-1 shadow-sm">
                            <span className="text-xs text-gray-500">يبدأ من</span>
                            <span className="font-black text-primary text-sm"> {minPrice} ر</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Card body */}
                    <div className="p-4">
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="min-w-0">
                          <h3 className="font-black text-base line-clamp-1 tracking-tight">{restaurant.name}</h3>
                          <p className="text-xs text-gray-500 line-clamp-1 mt-0.5 leading-relaxed">{restaurant.summary}</p>
                        </div>
                      </div>

                      {/* Meal packages strip */}
                      <div className="flex gap-2 mt-3">
                        {mealOrder.map((mealType) => {
                          const pkg = restaurant.packages?.find((p) => p.mealType === mealType && p.isActive);
                          const labelMap: Record<string, string> = { breakfast: "فطور", lunch: "غداء", dinner: "عشاء", evening: "مساء" };
                          const colorMap: Record<string, string> = {
                            breakfast: "bg-amber-50 text-amber-700 border-amber-100",
                            lunch: "bg-orange-50 text-orange-700 border-orange-100",
                            dinner: "bg-indigo-50 text-indigo-700 border-indigo-100",
                            evening: "bg-rose-50 text-rose-700 border-rose-100",
                          };
                          return (
                            <div
                              key={mealType}
                              className={cn(
                                "flex-1 rounded-xl border py-2 text-center transition-all",
                                pkg ? colorMap[mealType] : "bg-gray-50 text-gray-300 border-gray-100"
                              )}
                            >
                              <div className="text-[10px] font-bold">{labelMap[mealType]}</div>
                              <div className={cn("text-[11px] font-black mt-0.5", pkg ? "" : "text-gray-300")}>
                                {pkg ? `${pkg.price} ر` : "—"}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
