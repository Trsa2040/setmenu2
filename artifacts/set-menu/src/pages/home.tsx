import { useListCities, useListRestaurants, useListAds, ListRestaurantsParams, ListRestaurantsQueryResult } from "@workspace/api-client-react";
import { useMemo, useState, useEffect } from "react";
import { Link } from "wouter";
import { Heart, Star, Store, MapPin, Check, Navigation, X, Search, ChevronLeft, ChevronUp } from "lucide-react";
import { useFavorites } from "@/hooks/use-favorites";
import { useGeolocation, distanceKm } from "@/hooks/use-geolocation";
import { cn } from "@/lib/utils";

const cuisineCategories = [
  { value: "all", label: "الكل" },
  { value: "saudi", label: "سعودي" },
  { value: "gulf", label: "خليجي" },
  { value: "seafood", label: "أسماك" },
  { value: "levant", label: "شامي" },
  { value: "asian", label: "آسيوي" },
] as const;

const MEAL_LABELS: Record<string, string> = {
  breakfast: "فطور",
  lunch: "غداء",
  dinner: "عشاء",
};

const venueFilters = [
  { value: "all", label: "الكل" },
  { value: "standalone", label: "مطعم" },
  { value: "hotel", label: "فندق" },
] as const;

const PAGE_SIZE = 30;

export default function Home() {
  const [cityId, setCityId] = useState<number | undefined>(undefined);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [cuisine, setCuisine] = useState<(typeof cuisineCategories)[number]["value"]>("all");
  const [venueFilter, setVenueFilter] = useState<(typeof venueFilters)[number]["value"]>("all");
  const [cityOpen, setCityOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState<"cuisine" | "rating" | "venue" | null>(null);
  const [sortBy, setSortBy] = useState<"default" | "rating" | "nearest">("default");
  const [minRating, setMinRating] = useState<number | undefined>(undefined);
  const [page, setPage] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Reset to first page AND immediately clear accumulated results when any filter changes
  useEffect(() => {
    setPage(0);
    setAllRestaurants([]);
  }, [cityId, debouncedSearch, cuisine, venueFilter, sortBy, minRating]);

  const { data: cities } = useListCities();

  const params: ListRestaurantsParams = { kind: "restaurant", limit: PAGE_SIZE, offset: page * PAGE_SIZE };
  if (cityId) params.cityId = cityId;
  if (debouncedSearch) params.search = debouncedSearch;
  if (cuisine !== "all") params.cuisineType = cuisine;
  if (venueFilter !== "all") params.venueType = venueFilter as "standalone" | "hotel";
  if (minRating !== undefined) params.minRating = minRating;

  const [allRestaurants, setAllRestaurants] = useState<NonNullable<ListRestaurantsQueryResult>>([]);
  const { data: pageData, isLoading, isFetching, isError, refetch } = useListRestaurants(params);

  // Accumulate pages (reset on filter change = page === 0)
  useEffect(() => {
    if (pageData) {
      if (page === 0) {
        setAllRestaurants(pageData);
      } else {
        setAllRestaurants((prev) => [...prev, ...pageData]);
      }
    }
  }, [pageData, page]);

  const hasMore = (pageData?.length ?? 0) === PAGE_SIZE;
  const restaurants = allRestaurants;
  const { data: ads } = useListAds({ cityId, kind: "restaurant" });
  const { toggleFavorite, isFavorite } = useFavorites();
  const { coords, loading: locating, request: requestLocation, clear: clearLocation } = useGeolocation();

  const sortedRestaurants = useMemo(() => {
    if (!restaurants) return restaurants;
    const withDistance = restaurants.map((r) => {
      const lat = r.latitude ? parseFloat(r.latitude) : NaN;
      const lng = r.longitude ? parseFloat(r.longitude) : NaN;
      const d = coords && Number.isFinite(lat) && Number.isFinite(lng)
        ? distanceKm(coords, { latitude: lat, longitude: lng })
        : Infinity;
      return { ...r, _distance: d };
    });
    if (sortBy === "nearest") return [...withDistance].sort((a, b) => a._distance - b._distance);
    if (sortBy === "rating") return [...withDistance].sort((a, b) => parseFloat(b.rating) - parseFloat(a.rating) || b.ratingCount - a.ratingCount);
    // default: by nearest if coords available, else server order
    if (coords) return [...withDistance].sort((a, b) => a._distance - b._distance);
    return withDistance;
  }, [coords, restaurants, sortBy]);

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

        {cityOpen && (
          <div className="absolute top-full right-4 left-4 bg-white rounded-2xl shadow-xl border border-gray-100 z-50 overflow-hidden">
            {[{ id: undefined, nameAr: "كل المدن" }, ...[...(cities ?? [])].sort((a, b) => a.nameAr.localeCompare(b.nameAr, "ar"))].map((city) => (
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

        <div className="relative">
          <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="ابحث عن مطعم..."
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
      {/* Desktop header */}
      <div className="hidden md:block bg-white border-b border-gray-100 px-8 py-5">
        <div className="max-w-7xl mx-auto flex items-center gap-4">
          <div className="relative flex-1 max-w-xl">
            <Search className="absolute right-4 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="ابحث عن مطعم..."
              className="w-full h-12 rounded-2xl bg-gray-100 border-0 pr-11 pl-4 text-sm font-medium placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary/30"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              data-testid="input-search"
            />
          </div>
          <div className="relative">
            <button
              onClick={() => setCityOpen(!cityOpen)}
              className={cn(
                "h-10 px-4 rounded-xl text-sm font-bold transition-all border flex items-center gap-2",
                cityId !== undefined
                  ? "bg-primary text-white border-primary"
                  : "bg-white text-gray-600 border-gray-200 hover:border-primary/40"
              )}
              data-testid="button-city-select"
            >
              <MapPin className="h-4 w-4" />
              {selectedCity ? selectedCity.nameAr : "كل المدن"}
              <ChevronLeft className={cn("h-4 w-4 transition-transform", cityOpen && "-rotate-90")} />
            </button>

            {cityOpen && (
              <div className="absolute top-full right-0 mt-2 w-48 bg-white rounded-2xl shadow-xl border border-gray-100 z-50 overflow-hidden">
                {[{ id: undefined, nameAr: "كل المدن" }, ...[...(cities ?? [])].sort((a, b) => a.nameAr.localeCompare(b.nameAr, "ar"))].map((city) => (
                  <button
                    key={city.id ?? "all"}
                    onClick={() => { setCityId(city.id as number | undefined); setCityOpen(false); }}
                    className="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-50 transition-colors border-b border-gray-50 last:border-0"
                    data-testid={city.id ? `menu-item-city-${city.id}` : undefined}
                  >
                    <span className="font-bold text-sm">{city.nameAr}</span>
                    {cityId === city.id && <Check className="h-4 w-4 text-primary" />}
                  </button>
                ))}
              </div>
            )}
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
      <div className="max-w-7xl mx-auto px-4 md:px-8 py-5 space-y-5">

        {/* Ads Carousel — restaurant ads for selected city */}
        {ads && ads.length > 0 && (
          <div>
            <div
              className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1 -mx-4 px-4 scroll-smooth"
              style={{ scrollbarWidth: "none" }}
            >
              {ads.map((ad) => (
                <Link
                  key={ad.id}
                  href={`/restaurant/${ad.restaurantId}`}
                  className="snap-start shrink-0 w-[calc(100%-2rem)] rounded-[1.25rem] overflow-hidden shadow-sm block cursor-pointer"
                  style={{ aspectRatio: "406/136" }}
                >
                  {ad.imageUrl ? (
                    <img src={ad.imageUrl} alt={ad.title} loading="lazy" className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-300" />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-l from-primary/80 to-orange-400 flex items-center px-5 hover:opacity-95 transition-opacity">
                      <div>
                        <p className="text-white font-black text-base leading-tight">{ad.title}</p>
                        {ad.description && <p className="text-white/80 text-xs mt-0.5">{ad.description}</p>}
                      </div>
                    </div>
                  )}
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Visitor filters */}
        <div className="space-y-3">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-black text-lg">تصفية المطاعم</h2>
            {/* Near Me — mobile only (desktop has it in header) */}
            <button
              onClick={() => (coords ? clearLocation() : requestLocation())}
              disabled={locating}
              className={cn(
                "md:hidden flex items-center gap-1.5 h-9 px-3.5 rounded-full text-xs font-bold transition-all border",
                coords
                  ? "bg-primary text-white border-primary"
                  : "bg-white text-gray-600 border-gray-200"
              )}
              data-testid="button-near-me"
            >
              <Navigation className={cn("h-3.5 w-3.5", locating && "animate-pulse")} />
              {locating ? "جاري..." : coords ? "الأقرب لي" : "قريب مني"}
              {coords && <X className="h-3 w-3 opacity-60" />}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
            <div className="relative">
              <button
                onClick={() => setFilterOpen(filterOpen === "cuisine" ? null : "cuisine")}
                className="h-11 w-full rounded-xl border border-gray-200 bg-white px-4 text-sm font-bold text-gray-700 shadow-sm flex items-center justify-between"
              >
                <span>نوع المطبخ: {cuisineCategories.find((item) => item.value === cuisine)?.label}</span>
                <ChevronLeft className={cn("h-4 w-4 text-gray-400 transition-transform", filterOpen === "cuisine" && "-rotate-90")} />
              </button>
              {filterOpen === "cuisine" && (
                <div className="absolute top-full right-0 left-0 mt-2 max-h-64 overflow-y-auto rounded-2xl border border-gray-100 bg-white shadow-xl z-30">
                  {cuisineCategories.map((cat) => (
                    <button
                      key={cat.value}
                      onClick={() => { setCuisine(cat.value); setFilterOpen(null); }}
                      className="w-full flex items-center justify-between px-4 py-3 text-sm font-bold hover:bg-gray-50 border-b border-gray-50 last:border-0"
                    >
                      <span>{cat.label}</span>
                      {cuisine === cat.value && <Check className="h-4 w-4 text-primary" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="relative">
              <button
                onClick={() => setFilterOpen(filterOpen === "rating" ? null : "rating")}
                className="h-11 w-full rounded-xl border border-gray-200 bg-white px-4 text-sm font-bold text-gray-700 shadow-sm flex items-center justify-between"
              >
                <span>التقييم: {minRating === undefined ? "الكل" : `${minRating}+`}</span>
                <ChevronLeft className={cn("h-4 w-4 text-gray-400 transition-transform", filterOpen === "rating" && "-rotate-90")} />
              </button>
              {filterOpen === "rating" && (
                <div className="absolute top-full right-0 left-0 mt-2 overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-xl z-30">
                  {[undefined, 3, 4, 4.5].map((rating) => (
                    <button
                      key={String(rating)}
                      onClick={() => { setMinRating(rating); setFilterOpen(null); }}
                      className="w-full flex items-center justify-between px-4 py-3 text-sm font-bold hover:bg-gray-50 border-b border-gray-50 last:border-0"
                    >
                      <span>{rating === undefined ? "الكل" : `${rating}+`}</span>
                      {minRating === rating && <Check className="h-4 w-4 text-primary" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="relative">
              <button
                onClick={() => setFilterOpen(filterOpen === "venue" ? null : "venue")}
                className="h-11 w-full rounded-xl border border-gray-200 bg-white px-4 text-sm font-bold text-gray-700 shadow-sm flex items-center justify-between"
              >
                <span>نوع المنشأة: {venueFilters.find((item) => item.value === venueFilter)?.label}</span>
                <ChevronLeft className={cn("h-4 w-4 text-gray-400 transition-transform", filterOpen === "venue" && "-rotate-90")} />
              </button>
              {filterOpen === "venue" && (
                <div className="absolute top-full right-0 left-0 mt-2 overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-xl z-30">
                  {venueFilters.map((item) => (
                    <button
                      key={item.value}
                      onClick={() => { setVenueFilter(item.value); setFilterOpen(null); }}
                      className="w-full flex items-center justify-between px-4 py-3 text-sm font-bold hover:bg-gray-50 border-b border-gray-50 last:border-0"
                    >
                      <span>{item.label}</span>
                      {venueFilter === item.value && <Check className="h-4 w-4 text-primary" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Section title + Sort controls */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2 className="font-black text-lg">المطاعم</h2>
          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-400 font-medium">{sortedRestaurants?.length ?? 0} مطعم</span>
            <div className="flex items-center bg-white border border-gray-200 rounded-full p-0.5 gap-0.5 text-[11px] font-bold shadow-sm">
              {([
                { value: "default", label: "افتراضي" },
                { value: "rating", label: "الأعلى تقييماً" },
                { value: "nearest", label: "الأقرب", needsGeo: true },
              ] as const).map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => {
                    if ("needsGeo" in opt && opt.needsGeo && !coords) {
                      requestLocation();
                    }
                    setSortBy(opt.value);
                  }}
                  className={cn(
                    "h-7 px-3 rounded-full transition-all whitespace-nowrap flex items-center gap-1",
                    sortBy === opt.value ? "bg-primary text-white shadow-sm" : "text-gray-500 hover:text-gray-700",
                    "needsGeo" in opt && opt.needsGeo && !coords && "opacity-60"
                  )}
                  title={"needsGeo" in opt && opt.needsGeo && !coords ? "يتطلب تفعيل الموقع" : undefined}
                >
                  {opt.label}
                  {"needsGeo" in opt && opt.needsGeo && !coords && <Navigation className="h-2.5 w-2.5" />}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Restaurant Cards — full-width list */}
        <div className="space-y-4">
          {isLoading ? (
            Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="animate-pulse bg-white rounded-[1.5rem] overflow-hidden shadow-sm p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-14 h-14 rounded-2xl bg-gray-200 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 bg-gray-200 rounded-full w-1/2" />
                    <div className="h-3 bg-gray-100 rounded-full w-1/3" />
                  </div>
                </div>
                <div className="flex gap-2">
                  <div className="flex-1 h-24 bg-gray-100 rounded-2xl" />
                  <div className="flex-1 h-24 bg-gray-100 rounded-2xl" />
                  <div className="flex-1 h-24 bg-gray-100 rounded-2xl" />
                </div>
                <div className="h-3 bg-gray-100 rounded-full w-3/4" />
              </div>
            ))
          ) : isError ? (
            <div className="py-20 text-center space-y-3">
              <div className="text-5xl">⚠️</div>
              <p className="text-gray-500 font-bold text-lg">تعذّر تحميل البيانات</p>
              <p className="text-gray-400 text-sm">يرجى التحقق من اتصالك بالإنترنت والمحاولة مجدداً</p>
              <button
                onClick={() => refetch()}
                className="mt-2 px-5 py-2 rounded-full bg-primary text-white text-sm font-bold active:scale-95 transition-transform"
              >
                إعادة المحاولة
              </button>
            </div>
          ) : (sortedRestaurants?.length ?? 0) === 0 ? (
            <div className="py-20 text-center space-y-4">
              <div className="text-5xl">🍽️</div>
              {search ? (
                <>
                  <p className="text-gray-500 font-bold text-lg">لا نتائج لـ «{search}»</p>
                  <p className="text-gray-400 text-sm">جرب كلمة بحث مختلفة أو غيّر الفلتر</p>
                </>
              ) : (
                <>
                  <p className="text-gray-500 font-bold text-lg">لا توجد نتائج</p>
                  <p className="text-gray-400 text-sm">جرب تغيير الفلتر أو المدينة</p>
                </>
              )}
              <button
                onClick={() => { setSearch(""); setCityId(undefined); setCuisine("all"); setVenueFilter("all"); setSortBy("default"); }}
                className="mx-auto flex items-center gap-1.5 px-4 py-2 rounded-full border border-gray-300 text-sm font-bold text-gray-600 hover:bg-gray-50 transition-colors"
              >
                مسح جميع الفلاتر
              </button>
            </div>
          ) : (
            sortedRestaurants?.map((restaurant: NonNullable<ListRestaurantsQueryResult>[number]) => {
              const fav = isFavorite(restaurant.id);
              const distance = (restaurant as { _distance?: number })._distance;
              const mealSlots = ["breakfast", "lunch", "dinner"] as const;

              return (
                <Link key={restaurant.id} href={`/restaurant/${restaurant.id}`} className="block group">
                  <div className="bg-white rounded-[1.5rem] overflow-hidden shadow-sm hover:shadow-lg transition-all duration-300">

                    {/* ── HEADER: Logo + Name + Description (merged) ── */}
                    <div className="flex items-start justify-between px-4 pt-4 pb-3 gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-14 h-14 rounded-2xl overflow-hidden bg-gray-100 shrink-0 border border-gray-100">
                          {restaurant.logoUrl ? (
                            <img src={restaurant.logoUrl} alt={restaurant.name} loading="lazy" className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-primary/10 text-primary font-black text-xl">
                              {restaurant.name.charAt(0)}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="font-black text-base leading-tight line-clamp-1">{restaurant.name}</h3>
                          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                            <div className="flex items-center gap-1">
                              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                              <span className="text-xs font-bold text-gray-700">{parseFloat(restaurant.rating).toFixed(1)}</span>
                              {restaurant.ratingCount > 0 && (
                                <span className="text-xs text-gray-400">({restaurant.ratingCount})</span>
                              )}
                            </div>
                            {distance !== undefined && Number.isFinite(distance) && (
                              <div className="flex items-center gap-1 text-xs text-primary font-bold">
                                <Navigation className="h-3 w-3" />
                                {distance < 1 ? `${Math.round(distance * 1000)} م` : `${distance.toFixed(1)} كم`}
                              </div>
                            )}
                            {restaurant.cityNameAr && (
                              <span className="text-xs text-gray-400 font-medium">{restaurant.cityNameAr}</span>
                            )}
                            {restaurant.cuisineType && (
                              <span className="text-xs text-gray-400 font-medium">{restaurant.cuisineType}</span>
                            )}
                          </div>
                          {/* Description merged here */}
                          <p className="text-xs text-gray-500 leading-relaxed line-clamp-2 mt-1">{restaurant.summary}</p>
                        </div>
                      </div>
                      <button
                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleFavorite(restaurant.id); }}
                        className="w-9 h-9 rounded-full bg-gray-50 flex items-center justify-center shrink-0 hover:scale-110 transition-transform mt-0.5"
                      >
                        <Heart className={cn("h-4 w-4", fav ? "fill-red-500 text-red-500" : "text-gray-300")} />
                      </button>
                    </div>

                    {/* ── MEAL THUMBNAILS: portrait cards ── */}
                    <div
                      className="flex gap-2.5 px-4 pb-4 overflow-x-auto snap-x snap-mandatory"
                      style={{ scrollbarWidth: "none" }}
                    >
                      {mealSlots.map((mealType) => {
                        const pkg = restaurant.packages?.find((p) => p.mealType === mealType && p.isActive);
                        return (
                          <div
                            key={mealType}
                            className="snap-start shrink-0 relative rounded-[1.25rem] overflow-hidden"
                            style={{ width: 200, aspectRatio: "3/4" }}
                          >
                            {pkg?.imageUrl ? (
                              <img src={pkg.imageUrl} alt={MEAL_LABELS[mealType]} loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
                            ) : (
                              <div className="absolute inset-0 bg-gray-100 flex items-center justify-center">
                                <Store className="h-8 w-8 text-gray-300" />
                              </div>
                            )}
                            <div
                              className="absolute inset-0 pointer-events-none"
                              style={{ background: "linear-gradient(to top, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.15) 45%, transparent 70%)" }}
                            />
                            <div className="absolute bottom-0 left-0 right-0 px-4 pb-2" dir="rtl">
                              <div className="flex items-end justify-between gap-2">
                                <p className="font-black text-white text-base leading-snug drop-shadow-md line-clamp-1">{MEAL_LABELS[mealType]}</p>
                                {pkg ? (
                                  <span className="font-black text-white text-sm drop-shadow whitespace-nowrap shrink-0">{Number.isFinite(Number(pkg.price)) ? Number(pkg.price).toLocaleString("ar-SA") : "—"} ر.س</span>
                                ) : (
                                  <span className="text-white/50 text-xs font-bold whitespace-nowrap shrink-0">غير متاح</span>
                                )}
                              </div>
                              {pkg?.shortDescription && (
                                <p className="text-white/80 text-[11px] leading-relaxed mt-0.5 line-clamp-2 drop-shadow">{pkg.shortDescription}</p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                  </div>
                </Link>
              );
            })
          )}
          {/* Load more */}
          {!isLoading && hasMore && (
            <div className="flex justify-center pt-2 pb-4">
              <button
                onClick={() => setPage((p) => p + 1)}
                disabled={isFetching}
                className="flex items-center gap-2 px-6 py-3 rounded-2xl border-2 border-primary/20 text-primary font-bold text-sm hover:bg-primary/5 transition-colors disabled:opacity-50"
              >
                {isFetching
                  ? <><div className="w-4 h-4 rounded-full border-2 border-primary/30 border-t-primary animate-spin" /> جاري التحميل...</>
                  : "تحميل المزيد"}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Back to top */}
      <button
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        className="fixed bottom-24 left-4 z-40 w-10 h-10 rounded-full bg-white shadow-lg border border-gray-200 flex items-center justify-center hover:bg-gray-50 active:scale-95 transition-all"
        title="العودة للأعلى"
        aria-label="العودة للأعلى"
      >
        <ChevronUp className="h-5 w-5 text-gray-500" />
      </button>
    </div>
  );
}
