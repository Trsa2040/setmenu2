import { useListCities, useListRestaurants, ListRestaurantsParams, ListRestaurantsQueryResult } from "@workspace/api-client-react";
import { useVisitorCountryFilter } from "@/hooks/use-visitor-country-filter";
import { useCurrentVisitorAds } from "@/hooks/use-current-visitor-ads";
import { useActivePromotions } from "@/hooks/use-active-promotions";
import { prioritizeVenues } from "@/lib/ad-placement";
import { useMemo, useState, useEffect } from "react";
import { Link } from "wouter";
import { Heart, Star, Check, Navigation, X, Search, ChevronLeft, MapPin } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import { useFavorites } from "@/hooks/use-favorites";
import { useGeolocation, distanceKm } from "@/hooks/use-geolocation";
import { cn } from "@/lib/utils";
import { branchCuisine, branchName, branchSummary, noTranslate } from "@/lib/branch-locale";
import { LanguageToggle, useLanguage } from "@/lib/i18n";
import { CurrencySwitcher } from "@/lib/currency";
import { PackageCardRow, PackageViewer, VisitorAdCard, type PackageGroupSelection } from "@/components/package-viewer";
import { groupPackages } from "@/lib/visitor-packages";
import { VisitorImage } from "@/components/visitor-image";

const cuisineCategories = [
  { value: "all", label: "الكل" },
  { value: "saudi", label: "سعودي" },
  { value: "gulf", label: "خليجي" },
  { value: "seafood", label: "أسماك" },
  { value: "levant", label: "شامي" },
  { value: "asian", label: "آسيوي" },
] as const;

const PAGE_SIZE = 30;

export default function Home() {
  const { language, direction, t } = useLanguage();
  const { countryId, setCountryId, cityId, setCityId, countryOpen, setCountryOpen, visibleCountries, showCountries } = useVisitorCountryFilter();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [cuisine, setCuisine] = useState<(typeof cuisineCategories)[number]["value"]>("all");
  const [cityOpen, setCityOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState<"cuisine" | null>(null);
  const [sortBy, setSortBy] = useState<"default" | "rating" | "nearest">("default");
  const [page, setPage] = useState(0);
  const [viewer, setViewer] = useState<PackageGroupSelection | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Reset to first page AND immediately clear accumulated results when any filter changes
  useEffect(() => {
    setPage(0);
    setAllRestaurants([]);
  }, [countryId, cityId, debouncedSearch, cuisine, sortBy]);

  const { data: cities } = useListCities();

  const params: ListRestaurantsParams = { kind: "restaurant", limit: PAGE_SIZE, offset: page * PAGE_SIZE };
  if (countryId) params.countryId = countryId;
  if (cityId) params.cityId = cityId;
  if (debouncedSearch) params.search = debouncedSearch;
  if (cuisine !== "all") params.cuisineType = cuisine;

  const [allRestaurants, setAllRestaurants] = useState<NonNullable<ListRestaurantsQueryResult>>([]);
  const { data: pageData, isLoading, isFetching, isError, refetch } = useListRestaurants(params, { request: { cache: "no-cache" } });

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
  const ads = useCurrentVisitorAds({ cityId, kind: "restaurant" });
  const { data: promotions } = useActivePromotions();
  const priorityIds = useMemo(() => new Set(promotions.filter(p => p.placement === "priority").map(p => p.restaurantId)), [promotions]);
  const { toggleFavorite, isFavorite } = useFavorites();
  const { coords, request: requestLocation } = useGeolocation();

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
    if (sortBy === "nearest") return prioritizeVenues([...withDistance].sort((a, b) => a._distance - b._distance), priorityIds);
    if (sortBy === "rating") return prioritizeVenues([...withDistance].sort((a, b) => parseFloat(b.rating) - parseFloat(a.rating) || b.ratingCount - a.ratingCount), priorityIds);
    // default: by nearest if coords available, else server order
    if (coords) return prioritizeVenues([...withDistance].sort((a, b) => a._distance - b._distance), priorityIds);
    const naturalOrder = [...withDistance].sort((a, b) => b.ratingCount - a.ratingCount || parseFloat(b.rating) - parseFloat(a.rating) || a.name.localeCompare(b.name) || a.id - b.id);
    return prioritizeVenues(naturalOrder, priorityIds);
  }, [coords, restaurants, sortBy, priorityIds]);

  const selectedCity = cities?.find((c) => c.id === cityId);
  const selectedCountry = visibleCountries.find((country) => country.id === countryId);
  const countryOptions = [
    { id: undefined, nameAr: "دول", nameEn: "Countries", flagEmoji: "🌍" },
    ...visibleCountries,
  ];
  const cityOptions = [
    { id: undefined, nameAr: "مدن", nameEn: "Cities" },
    ...[...(cities ?? [])].filter((city) => !countryId || city.countryId === countryId).sort((a, b) => a.nameAr.localeCompare(b.nameAr, "ar")),
  ];
  const selectedCountryLabel = selectedCountry
    ? language === "en" ? selectedCountry.nameEn : selectedCountry.nameAr
    : language === "en" ? "Countries" : "دول";
  const selectedCityLabel = selectedCity
    ? language === "en" ? selectedCity.nameEn : selectedCity.nameAr
    : language === "en" ? "Cities" : "مدن";

  return (
    <div className="min-h-screen bg-[#f8f8f8]" dir={direction}>
      {/* Mobile Top Bar — slim search-only */}
      <div data-testid="visitor-mobile-top-bar" className="relative md:hidden sticky top-0 z-40 mx-3 pt-2">
        <div data-testid="visitor-mobile-header-row" className="relative flex items-center rounded-2xl border border-gray-200/80 bg-white/95 shadow-sm backdrop-blur-sm">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder={language === "en" ? "Search restaurants..." : "ابحث عن مطعم..."}
            className="h-9 w-full rounded-2xl bg-transparent ps-9 pe-8 text-xs font-medium text-foreground placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary/25"
            aria-label={language === "en" ? "Search restaurants" : "البحث عن مطعم"}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            data-testid="input-search"
          />
          {search && (
            <button onClick={() => setSearch("")} aria-label={language === "en" ? "Clear search" : "مسح البحث"} className="absolute end-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Mobile Uniform Controls Row — below search bar */}
      <div data-testid="visitor-mobile-controls-row" className="relative md:hidden mx-3 mt-2 z-30">
        <div className="grid grid-flow-col auto-cols-fr gap-2">
          {showCountries && (
            <button
              data-testid="button-country-select-mobile"
              onClick={() => { setCountryOpen(!countryOpen); setCityOpen(false); }}
              className={cn(
                "flex h-9 w-full min-w-0 items-center justify-center gap-1 overflow-hidden whitespace-nowrap rounded-xl border px-2.5 text-xs font-extrabold shadow-xs transition-colors",
                countryId
                  ? "border-primary/30 bg-primary/10 text-primary"
                  : "border-gray-200/80 bg-white text-foreground hover:border-primary/35 hover:bg-primary/5",
              )}
              title={selectedCountryLabel}
            >
              <span className="truncate">{selectedCountryLabel}</span>
              <ChevronLeft className={cn("h-3.5 w-3.5 shrink-0 text-gray-500 transition-transform", countryOpen ? "rotate-90" : "-rotate-90")} />
            </button>
          )}
          <button
            data-testid="button-city-select-mobile"
            onClick={() => { setCityOpen(!cityOpen); setCountryOpen(false); }}
            className={cn(
              "flex h-9 w-full min-w-0 items-center justify-center gap-1 overflow-hidden whitespace-nowrap rounded-xl border px-2.5 text-xs font-extrabold shadow-xs transition-colors",
              cityId !== undefined
                ? "border-primary/30 bg-primary/10 text-primary"
                : "border-gray-200/80 bg-white text-foreground hover:border-primary/35 hover:bg-primary/5",
            )}
            title={selectedCityLabel}
          >
            <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span className="truncate">{selectedCityLabel}</span>
            <ChevronLeft className={cn("h-3.5 w-3.5 shrink-0 text-gray-500 transition-transform", cityOpen ? "rotate-90" : "-rotate-90")} />
          </button>
          <LanguageToggle
            compact
            className="flex h-9 w-full min-w-0 items-center justify-center overflow-hidden whitespace-nowrap rounded-xl border border-gray-200/80 bg-white px-2.5 text-xs font-extrabold text-foreground shadow-xs hover:border-primary/35 hover:bg-primary/5"
          />
          <CurrencySwitcher
            compact
            className="block w-full min-w-0 [&>summary]:flex [&>summary]:h-9 [&>summary]:w-full [&>summary]:min-w-0 [&>summary]:items-center [&>summary]:justify-center [&>summary]:gap-1 [&>summary]:overflow-hidden [&>summary]:whitespace-nowrap [&>summary]:rounded-xl [&>summary]:border [&>summary]:border-gray-200/80 [&>summary]:bg-white [&>summary]:px-2.5 [&>summary]:text-xs [&>summary]:font-extrabold [&>summary]:text-foreground [&>summary]:shadow-xs [&>summary]:hover:border-primary/35 [&>summary]:hover:bg-primary/5 [&>div]:top-11"
          />
        </div>

        {(countryOpen || cityOpen) && (
          <div className="absolute top-full right-0 left-0 mt-1.5 max-h-[50dvh] overflow-y-auto overscroll-contain bg-white rounded-2xl shadow-xl border border-gray-100 z-50">
            {(countryOpen ? countryOptions : cityOptions).map((item) => (
              <button
                key={item.id ?? "all"}
                onClick={() => {
                  if (countryOpen) { setCountryId(item.id); setCityId(undefined); setCountryOpen(false); }
                  else { setCityId(item.id); setCityOpen(false); }
                }}
                className="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-50 transition-colors border-b border-gray-50 last:border-0"
              >
                <span className="font-bold text-sm">{"flagEmoji" in item ? `${item.flagEmoji} ` : ""}{language === "en" ? item.nameEn : item.nameAr}</span>
                {(countryOpen ? countryId : cityId) === item.id && <Check className="h-4 w-4 text-primary" />}
              </button>
            ))}
          </div>
        )}

      </div>
      {/* Desktop header */}
      <div className="hidden md:block bg-white border-b border-gray-100 px-8 py-5">
        <div className="max-w-7xl mx-auto flex items-center gap-4">
          <div className="relative flex-1 max-w-xl">
             <Search className="absolute right-4 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500" />
            <input
              type="text"
              placeholder={t("ابحث عن مطعم...")}
               className="w-full h-12 rounded-2xl bg-gray-100 border-0 pr-11 pl-4 text-sm font-medium placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-primary/30"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              data-testid="input-search"
            />
          </div>
          {showCountries && <div className="relative" data-testid="country-select-desktop">
            <button
              data-testid="button-country-select-desktop"
              onClick={() => { setCountryOpen(!countryOpen); setCityOpen(false); }}
               className={cn("h-10 px-3 text-sm font-bold transition-all flex items-center gap-2 hover:text-primary", countryId ? "text-primary" : "text-gray-600")}
            >
              {selectedCountryLabel} <ChevronLeft className={cn("h-4 w-4 transition-transform", countryOpen && "-rotate-90")} />
            </button>
            {countryOpen && (
              <div className="absolute top-full right-0 mt-2 w-52 bg-white rounded-2xl shadow-xl border z-50 overflow-hidden">
                {countryOptions.map((country) => (
                  <button key={country.id ?? "all"} onClick={() => { setCountryId(country.id); setCityId(undefined); setCountryOpen(false); }} className="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-50 text-sm font-bold">
                    <span>{country.flagEmoji} {language === "en" ? country.nameEn : country.nameAr}</span>
                    {countryId === country.id && <Check className="h-4 w-4 text-primary" />}
                  </button>
                ))}
              </div>
            )}
          </div>}
          <div className="relative">
            <button
              onClick={() => { setCityOpen(!cityOpen); setCountryOpen(false); }}
              className={cn(
                 "h-10 px-3 text-sm font-bold transition-all flex items-center gap-2 hover:text-primary",
                cityId !== undefined
                   ? "text-primary"
                   : "text-gray-600"
              )}
              data-testid="button-city-select"
            >
              {selectedCityLabel}
              <ChevronLeft className={cn("h-4 w-4 transition-transform", cityOpen && "-rotate-90")} />
            </button>

            {cityOpen && (
              <div className="absolute top-full right-0 mt-2 w-48 bg-white rounded-2xl shadow-xl border border-gray-100 z-50 overflow-hidden">
                {cityOptions.map((city) => (
                  <button
                    key={city.id ?? "all"}
                    onClick={() => { setCityId(city.id as number | undefined); setCityOpen(false); }}
                    className="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-50 transition-colors border-b border-gray-50 last:border-0"
                    data-testid={city.id ? `menu-item-city-${city.id}` : undefined}
                  >
                    <span className="font-bold text-sm">{language === "en" ? city.nameEn : city.nameAr}</span>
                    {cityId === city.id && <Check className="h-4 w-4 text-primary" />}
                  </button>
                ))}
              </div>
            )}
          </div>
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
              {ads.map((ad) => <VisitorAdCard key={ad.id} ad={ad} accent="primary" />)}
            </div>
          </div>
        )}

        {/* Visitor filters */}
        <section className="space-y-2 md:space-y-5">
        <h2 className="font-black text-lg">{t("المطاعم")}</h2>
        <div data-testid="visitor-filter-sort-row" className="flex min-w-0 items-center justify-between gap-1.5">
        <div className="min-w-0 flex-1 md:max-w-xs">
          <div className="grid grid-cols-1 gap-2">
            <div className="relative min-w-0">
              <button
                data-testid="button-category-select"
                onClick={() => setFilterOpen(filterOpen === "cuisine" ? null : "cuisine")}
                className="flex h-8 w-full min-w-0 items-center justify-between gap-1 rounded-full border border-gray-200 bg-white px-2 text-[10px] font-bold text-gray-700 shadow-sm transition-colors hover:border-gray-300 min-[360px]:text-[11px] md:px-3 min-[390px]:text-xs md:text-xs"
              >
                <span className="min-w-0 truncate">{t("المطبخ")}: {t(cuisineCategories.find((item) => item.value === cuisine)?.label ?? "")}</span>
                <ChevronLeft className={cn("h-3 w-3 shrink-0 text-gray-500 transition-transform duration-200", filterOpen === "cuisine" && "-rotate-90")} />
              </button>
              {filterOpen === "cuisine" && (
                <div className="absolute top-full start-0 mt-2 w-44 max-h-64 overflow-y-auto rounded-xl border border-gray-100 bg-white shadow-xl z-30">
                  {cuisineCategories.map((cat) => (
                    <button
                      key={cat.value}
                      onClick={() => { setCuisine(cat.value); setFilterOpen(null); }}
                      className="w-full flex items-center justify-between px-4 py-3 text-sm font-bold hover:bg-gray-50 border-b border-gray-50 last:border-0"
                    >
                      <span>{t(cat.label)}</span>
                      {cuisine === cat.value && <Check className="h-4 w-4 text-primary" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

          </div>
        </div>

        {/* Sort controls share the cuisine row on mobile and desktop. */}
        <div className="shrink-0">
          <div data-testid="visitor-sort-controls" className="flex items-center bg-white border border-gray-200 rounded-full p-0.5 gap-0.5 text-[10px] font-bold shadow-sm min-[390px]:text-xs">
              {([
                { value: "default", label: "افتراضي" },
                { value: "rating", label: "الأعلى تقييماً" },
                { value: "nearest", label: "الأقرب", needsGeo: true },
              ] as const).map((opt) => (
                <button
                  key={opt.value}
                  data-testid={`button-sort-${opt.value}`}
                  aria-pressed={sortBy === opt.value}
                  onClick={() => {
                    if ("needsGeo" in opt && opt.needsGeo && !coords) {
                      requestLocation();
                    }
                    setSortBy(opt.value);
                    trackEvent("venue_sort_changed", { sort_by: opt.value, listing: "restaurants" });
                  }}
                  className={cn(
                    "h-7 px-1.5 rounded-full transition-all whitespace-nowrap flex items-center gap-1 text-[10px] md:px-3 min-[390px]:text-xs",
                    sortBy === opt.value ? "font-black text-primary" : "text-gray-600 hover:text-gray-800",
                    "needsGeo" in opt && opt.needsGeo && !coords && "opacity-60"
                  )}
                  title={"needsGeo" in opt && opt.needsGeo && !coords ? (language === "en" ? "Requires location access" : "يتطلب تفعيل الموقع") : undefined}
                >
                  {t(opt.label)}
                  {"needsGeo" in opt && opt.needsGeo && !coords && <Navigation className="h-2.5 w-2.5" />}
                </button>
              ))}
          </div>
        </div>
        </div>
        </section>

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
              <p className="text-gray-700 font-bold text-lg">تعذّر تحميل البيانات</p>
              <p className="text-gray-600 text-sm">يرجى التحقق من اتصالك بالإنترنت والمحاولة مجدداً</p>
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
                   <p className="text-gray-700 font-bold text-lg">لا نتائج لـ «{search}»</p>
                   <p className="text-gray-600 text-sm">جرب كلمة بحث مختلفة أو غيّر الفلتر</p>
                </>
              ) : (
                <>
                   <p className="text-gray-700 font-bold text-lg">لا توجد نتائج</p>
                   <p className="text-gray-600 text-sm">جرب تغيير الفلتر أو المدينة</p>
                </>
              )}
              <button
                onClick={() => { setSearch(""); setCityId(undefined); setCuisine("all"); setSortBy("default"); }}
                className="mx-auto flex items-center gap-1.5 px-4 py-2 rounded-full border border-gray-300 text-sm font-bold text-gray-600 hover:bg-gray-50 transition-colors"
              >
                مسح جميع الفلاتر
              </button>
            </div>
          ) : (
            sortedRestaurants?.map((restaurant: NonNullable<ListRestaurantsQueryResult>[number]) => {
              const fav = isFavorite(restaurant.id);
              const distance = (restaurant as { _distance?: number })._distance;
              const packageGroups = groupPackages(restaurant.packages, ["breakfast", "lunch", "dinner"]);

              return (
                <div key={restaurant.id} data-testid={`card-venue-${restaurant.id}`} className="block group">
                  <div data-priority-placement={priorityIds.has(restaurant.id) || undefined} className={cn("bg-white rounded-[1.5rem] overflow-hidden shadow-sm hover:shadow-lg transition-all duration-300", priorityIds.has(restaurant.id) && "ring-1 ring-primary/35 shadow-primary/10")}>

                    {/* ── HEADER: Logo + Name + Description (merged) ── */}
                    <div className="flex items-start justify-between px-4 pt-4 pb-3 gap-3">
                      <Link href={`/restaurant/${restaurant.id}`} data-testid={`link-venue-${restaurant.id}`} className="flex items-start gap-3 min-w-0 flex-1 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                        <div className="w-14 h-14 rounded-2xl overflow-hidden bg-gray-100 shrink-0 border border-gray-100">
                          {restaurant.logoUrl ? (
                            <VisitorImage src={restaurant.logoUrl} alt={branchName(restaurant, language)} compact className="object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-primary/10 text-primary font-black text-xl">
                              {branchName(restaurant, language).charAt(0)}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="font-black text-base leading-tight line-clamp-1" {...noTranslate}>{branchName(restaurant, language)}</h3>
                          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                            <div className="flex items-center gap-1">
                              <Star className="h-3 w-3 fill-primary text-primary" />
                              <span className="text-xs font-bold text-gray-800">{parseFloat(restaurant.rating).toFixed(1)}</span>
                              {restaurant.ratingCount > 0 && (
                                <span className="text-xs text-gray-600">({restaurant.ratingCount})</span>
                              )}
                            </div>
                            {distance !== undefined && Number.isFinite(distance) && (
                              <div className="flex items-center gap-1 text-xs text-primary font-bold">
                                <Navigation className="h-3 w-3" />
                                {distance < 1 ? `${Math.round(distance * 1000)} م` : `${distance.toFixed(1)} كم`}
                              </div>
                            )}
                            {restaurant.cityNameAr && (
                              <span className="text-xs text-gray-600 font-medium" {...noTranslate}>{(language === "en" && restaurant.cityNameEn?.trim()) || restaurant.cityNameAr}</span>
                            )}
                            {restaurant.cuisineType && (
                              (() => { const c = branchCuisine(restaurant, language); return c.isAuthoredEn ? <span className="text-xs text-gray-600 font-medium" {...noTranslate}>{c.text}</span> : <span className="text-xs text-gray-600 font-medium">{t(c.text)}</span>; })()
                            )}
                          </div>
                          {/* Description merged here */}
                          <p className="text-xs text-gray-600 leading-relaxed line-clamp-2 mt-1" {...noTranslate}>{branchSummary(restaurant, language)}</p>
                        </div>
                      </Link>
                      <button
                        type="button" aria-label={isFavoriteLabel(fav, language)} data-testid={`button-favorite-${restaurant.id}`}
                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleFavorite(restaurant.id); }}
                        className="w-9 h-9 rounded-full bg-gray-50 flex items-center justify-center shrink-0 hover:scale-110 transition-transform mt-0.5"
                      >
                        <Heart className={cn("h-4 w-4", fav ? "fill-primary text-primary" : "text-gray-300")} />
                      </button>
                    </div>

                    {packageGroups.length > 0 && (
                      <div
                        className="flex gap-2.5 px-4 pb-4 overflow-x-auto snap-x snap-mandatory"
                        style={{ scrollbarWidth: "none" }}
                      >
                        {packageGroups.map((g) => (
                          <PackageCardRow
                            key={g.mealType}
                            packages={g.packages}
                            mealType={g.mealType}
                            onOpen={(index) => {
                              trackEvent("package_viewer_opened", { venue_id: restaurant.id, meal_type: g.mealType, source: "restaurants" });
                              setViewer({ packages: g.packages, index, mealType: g.mealType, venueId: restaurant.id, venueName: branchName(restaurant, language) });
                            }}
                          />
                        ))}
                      </div>
                    )}

                  </div>
                </div>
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

      <PackageViewer selection={viewer} onClose={() => setViewer(null)} />
    </div>
  );
}

function isFavoriteLabel(fav: boolean, language: string) {
  if (language === "en") return fav ? "Remove from favorites" : "Add to favorites";
  return fav ? "إزالة من المفضلة" : "إضافة إلى المفضلة";
}
