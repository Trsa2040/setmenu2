import { useListCities, useListRestaurants, ListRestaurantsParams } from "@workspace/api-client-react";
import { useState } from "react";
import { Link } from "wouter";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Search, Heart, Star, Store, MapPin, Check, UtensilsCrossed, Coffee, Navigation, X } from "lucide-react";
import { useFavorites } from "@/hooks/use-favorites";
import { useGeolocation, distanceKm } from "@/hooks/use-geolocation";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export default function Home() {
  const [cityId, setCityId] = useState<number | undefined>(undefined);
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<"restaurant" | "cafe">("restaurant");

  const { data: cities, isLoading: isLoadingCities } = useListCities();

  const params: ListRestaurantsParams = { kind };
  if (cityId) params.cityId = cityId;
  if (search) params.search = search;

  const { data: restaurants, isLoading: isLoadingRestaurants } = useListRestaurants(params);
  const { toggleFavorite, isFavorite } = useFavorites();
  const { coords, loading: locating, error: locationError, request: requestLocation, clear: clearLocation } = useGeolocation();
  const isCafe = kind === "cafe";

  const sortedRestaurants = (() => {
    if (!restaurants) return restaurants;
    if (!coords) return restaurants;
    return [...restaurants]
      .map((r) => {
        const lat = r.latitude ? parseFloat(r.latitude) : NaN;
        const lng = r.longitude ? parseFloat(r.longitude) : NaN;
        const d = Number.isFinite(lat) && Number.isFinite(lng)
          ? distanceKm(coords, { latitude: lat, longitude: lng })
          : Infinity;
        return { ...r, _distance: d };
      })
      .sort((a, b) => a._distance - b._distance);
  })();

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-16 md:pb-0">
      <section className="bg-primary/5 rounded-3xl p-6 md:p-12 text-center space-y-6">
        <h1 className="text-4xl md:text-5xl font-extrabold text-foreground tracking-tight">
          أفضل عروض <span className="text-primary">سيت منيو</span>
        </h1>
        <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
          اكتشف أشهى الوجبات والعروض اليومية من أفضل المطاعم في مدينتك. فطور، غداء، وعشاء بأسعار لا تقاوم.
        </p>

        <div className="flex flex-col sm:flex-row gap-4 max-w-3xl mx-auto mt-8">
          <div className="relative flex-1">
            <Search className="absolute right-3 top-3 h-5 w-5 text-muted-foreground" />
            <Input 
              placeholder="ابحث عن مطعم أو وجبة..." 
              className="pl-4 pr-10 h-12 rounded-xl text-lg bg-background border-border shadow-sm focus-visible:ring-primary"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex bg-muted/50 rounded-2xl p-1 max-w-md mx-auto">
          <button
            onClick={() => setKind("restaurant")}
            data-testid="tab-restaurants"
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold transition-all ${
              kind === "restaurant"
                ? "bg-background text-primary shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <UtensilsCrossed className="h-4 w-4" />
            مطاعم
          </button>
          <button
            onClick={() => setKind("cafe")}
            data-testid="tab-cafes"
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold transition-all ${
              kind === "cafe"
                ? "bg-background text-primary shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Coffee className="h-4 w-4" />
            كفيهات
          </button>
        </div>

        <div className="flex items-center justify-between mb-4 gap-2 flex-wrap">
          <Button
            variant={coords ? "default" : "outline"}
            className="rounded-full h-11 px-4 gap-2 shadow-sm"
            onClick={() => (coords ? clearLocation() : requestLocation())}
            disabled={locating}
            data-testid="button-near-me"
          >
            <Navigation className={`h-4 w-4 ${locating ? "animate-pulse" : ""}`} />
            <span className="font-bold">
              {locating ? "جاري التحديد..." : coords ? "ترتيب: الأقرب لي" : "الأقرب لي"}
            </span>
            {coords && <X className="h-4 w-4 mr-1 opacity-70" />}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                className="rounded-full h-11 px-4 gap-2 shadow-sm"
                data-testid="button-city-selector"
              >
                <MapPin className="h-5 w-5 text-primary" />
                <span className="font-bold">
                  {cityId
                    ? cities?.find((c) => c.id === cityId)?.nameAr ?? "المدينة"
                    : "كل المدن"}
                </span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              <DropdownMenuLabel>اختر المدينة</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setCityId(undefined)}
                className="justify-between cursor-pointer"
              >
                كل المدن
                {!cityId && <Check className="h-4 w-4 text-primary" />}
              </DropdownMenuItem>
              {!isLoadingCities &&
                cities?.map((city) => (
                  <DropdownMenuItem
                    key={city.id}
                    onClick={() => setCityId(city.id)}
                    className="justify-between cursor-pointer"
                    data-testid={`menu-item-city-${city.id}`}
                  >
                    {city.nameAr}
                    {cityId === city.id && (
                      <Check className="h-4 w-4 text-primary" />
                    )}
                  </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {isLoadingRestaurants ? (
            Array.from({ length: 8 }).map((_, i) => (
              <Card key={i} className="animate-pulse bg-muted h-[320px] rounded-2xl border-none shadow-sm" />
            ))
          ) : restaurants?.length === 0 ? (
            <div className="col-span-full py-20 text-center text-muted-foreground">
              {isCafe
                ? "لا توجد كفيهات مطابقة لبحثك. جرب مدينة أخرى أو كلمات بحث مختلفة."
                : "لا توجد مطاعم مطابقة لبحثك. جرب مدينة أخرى أو كلمات بحث مختلفة."}
            </div>
          ) : (
            sortedRestaurants?.map((restaurant) => {
              const fav = isFavorite(restaurant.id);
              const cafeOffer = restaurant.packages?.find((p) => p.mealType === "offer") ?? restaurant.packages?.[0];
              const distance = (restaurant as { _distance?: number })._distance;

              return (
                <Card key={restaurant.id} className="group overflow-hidden rounded-2xl border-border/50 shadow-sm hover:shadow-md transition-all duration-300 hover:-translate-y-1">
                  <CardContent className="p-5 space-y-4">
                    <div className="flex items-start gap-4">
                      <Link href={`/restaurant/${restaurant.id}`} className="shrink-0">
                        {restaurant.logoUrl ? (
                          <img
                            src={restaurant.logoUrl}
                            alt={restaurant.name}
                            className="h-16 w-16 rounded-2xl object-cover shadow-sm ring-1 ring-border/60"
                          />
                        ) : (
                          <div className="h-16 w-16 rounded-2xl flex items-center justify-center bg-secondary/50 text-muted-foreground">
                            <Store className="h-7 w-7 opacity-40" />
                          </div>
                        )}
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link href={`/restaurant/${restaurant.id}`} className="hover:text-primary transition-colors">
                          <h3 className="font-bold text-lg line-clamp-1">{restaurant.name}</h3>
                        </Link>
                        {distance !== undefined && Number.isFinite(distance) && (
                          <div className="flex items-center gap-1 text-xs text-primary font-bold mt-1">
                            <Navigation className="h-3 w-3" />
                            {distance < 1
                              ? `${Math.round(distance * 1000)} م`
                              : `${distance.toFixed(1)} كم`}
                          </div>
                        )}
                        <p className="text-sm text-muted-foreground line-clamp-2 mt-1">{restaurant.summary}</p>
                      </div>
                      <Button
                        size="icon"
                        variant="secondary"
                        className={`h-9 w-9 shrink-0 rounded-full shadow-sm bg-background hover:bg-background ${fav ? 'text-destructive' : 'text-muted-foreground'}`}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          toggleFavorite(restaurant.id);
                        }}
                      >
                        <Heart className="h-5 w-5" fill={fav ? "currentColor" : "none"} />
                      </Button>
                    </div>

                    {(() => {
                      const slots = isCafe
                        ? (["breakfast", "evening"] as const)
                        : (["breakfast", "lunch", "dinner"] as const);
                      const labels: Record<string, string> = {
                        breakfast: "فطور",
                        lunch: "غداء",
                        dinner: "عشاء",
                        evening: "قهوة مساء",
                      };
                      return (
                      <div className={`grid gap-2 ${isCafe ? "grid-cols-2" : "grid-cols-3"}`}>
                        {slots.map((mealType) => {
                          const pkg = restaurant.packages?.find((item) => item.mealType === mealType);
                          const label = labels[mealType];

                          return (
                            <Link key={mealType} href={`/restaurant/${restaurant.id}`} className="block">
                              <div className="rounded-2xl border bg-muted/30 overflow-hidden hover:border-primary/60 transition-colors">
                                <div className="aspect-square bg-muted relative">
                                  {pkg?.imageUrl ? (
                                    <img
                                      src={pkg.imageUrl}
                                      alt={pkg.title}
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    <div className="h-full w-full flex items-center justify-center text-xs text-muted-foreground">
                                      {label}
                                    </div>
                                  )}
                                  {!pkg?.isActive && (
                                    <div className="absolute inset-0 bg-background/75 flex items-center justify-center text-[10px] font-bold text-muted-foreground">
                                      غير متاح
                                    </div>
                                  )}
                                </div>
                                <div className="p-2 text-center">
                                  <div className="text-xs font-bold">{label}</div>
                                  <div className="text-[11px] text-primary font-bold mt-1">
                                    {pkg ? `${pkg.price} ريال` : "قريباً"}
                                  </div>
                                </div>
                              </div>
                            </Link>
                          );
                        })}
                      </div>
                      );
                    })()}
                    
                    <div className="mt-4 pt-4 border-t border-border/50 flex items-center justify-between">
                       <Link href={`/restaurant/${restaurant.id}`} className="w-full">
                        <Button variant="ghost" className="w-full justify-between group-hover:bg-primary/5 group-hover:text-primary">
                          عرض العروض
                          <Star className="h-4 w-4" />
                        </Button>
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
