import { useListCities, useListRestaurants, ListRestaurantsParams } from "@workspace/api-client-react";
import { useMemo, useState } from "react";
import { Link } from "wouter";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Search, Heart, Star, Store, MapPin, Check, UtensilsCrossed, Coffee, Navigation, X, Sparkles, Filter } from "lucide-react";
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

const nationalityFilters = [
  { value: "all", label: "كل الأنواع" },
  { value: "saudi", label: "سعودية" },
  { value: "gulf", label: "خليجية" },
  { value: "levant", label: "شامية" },
  { value: "egyptian", label: "مصرية" },
  { value: "asian", label: "آسيوية" },
  { value: "international", label: "عالمية" },
] as const;

export default function Home() {
  const [cityId, setCityId] = useState<number | undefined>(undefined);
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<"restaurant" | "cafe">("restaurant");
  const [nationality, setNationality] = useState<(typeof nationalityFilters)[number]["value"]>("all");

  const { data: cities, isLoading: isLoadingCities } = useListCities();

  const params: ListRestaurantsParams = { kind };
  if (cityId) params.cityId = cityId;
  if (search) params.search = search;
  if (nationality !== "all") params.search = search ? `${search} ${nationalityFilters.find((item) => item.value === nationality)?.label ?? ""}` : nationalityFilters.find((item) => item.value === nationality)?.label ?? "";

  const { data: restaurants, isLoading: isLoadingRestaurants } = useListRestaurants(params);
  const { toggleFavorite, isFavorite } = useFavorites();
  const { coords, loading: locating, request: requestLocation, clear: clearLocation } = useGeolocation();
  const isCafe = kind === "cafe";

  const sortedRestaurants = useMemo(() => {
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
  }, [coords, restaurants]);

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-16 md:pb-0">
      <section className="relative overflow-hidden rounded-[2rem] border bg-[linear-gradient(135deg,hsl(var(--primary)/0.18),hsl(var(--primary)/0.08)_36%,hsl(var(--background))_100%)] p-6 md:p-10 text-center shadow-[0_24px_70px_-35px_hsl(var(--primary)/0.5)]">
        <div className="absolute inset-0 opacity-[0.1] pointer-events-none" style={{ backgroundImage: "radial-gradient(circle at 20% 20%, currentColor 1px, transparent 1px)", backgroundSize: "30px 30px" }} />
        <div className="absolute -top-12 left-6 h-36 w-36 rounded-full bg-primary/15 blur-3xl" />
        <div className="absolute -bottom-10 right-10 h-40 w-40 rounded-full bg-amber-400/20 blur-3xl" />
        <div className="relative space-y-6">
          <Badge className="bg-primary text-primary-foreground rounded-full px-4 py-1.5 gap-1.5 text-xs font-bold shadow-sm">
            <Sparkles className="h-3 w-3" /> إعلانات اليوم
          </Badge>
          <h1 className="text-4xl md:text-6xl font-black text-foreground tracking-tight leading-tight">
            أفضل عروض <span className="bg-gradient-to-l from-primary via-amber-500 to-orange-500 bg-clip-text text-transparent">سيت منيو</span>
          </h1>
          <p className="text-base md:text-lg text-muted-foreground max-w-2xl mx-auto leading-8">
            اكتشف أشهى الوجبات والعروض اليومية من أفضل المطاعم في مدينتك. فطور، غداء، وعشاء بأسعار لا تقاوم.
          </p>
        </div>
      </section>

      <section className="-mt-2">
        <div className="relative max-w-3xl mx-auto">
          <Search className="absolute right-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
          <Input
            placeholder="ابحث عن مطعم أو وجبة..."
            className="pl-4 pr-12 h-14 rounded-2xl text-base bg-background border-2 shadow-md focus-visible:ring-primary"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            data-testid="input-search"
          />
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex bg-background/85 backdrop-blur rounded-[1.4rem] p-1.5 max-w-md mx-auto border shadow-sm">
          <button onClick={() => setKind("restaurant")} data-testid="tab-restaurants" className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-[1rem] text-sm font-bold transition-all ${kind === "restaurant" ? "bg-primary text-primary-foreground shadow-md shadow-primary/20" : "text-muted-foreground hover:text-foreground"}`}>
            <UtensilsCrossed className="h-4 w-4" /> مطاعم
          </button>
          <button onClick={() => setKind("cafe")} data-testid="tab-cafes" className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-[1rem] text-sm font-bold transition-all ${kind === "cafe" ? "bg-primary text-primary-foreground shadow-md shadow-primary/20" : "text-muted-foreground hover:text-foreground"}`}>
            <Coffee className="h-4 w-4" /> كفيهات
          </button>
        </div>

        <div className="flex items-center justify-between mb-4 gap-2 flex-wrap">
          <Button variant={coords ? "default" : "outline"} className="rounded-full h-11 px-5 gap-2 shadow-sm border-2" onClick={() => (coords ? clearLocation() : requestLocation())} disabled={locating} data-testid="button-near-me">
            <Navigation className={`h-4 w-4 ${locating ? "animate-pulse" : ""}`} />
            <span className="font-bold">{locating ? "جاري التحديد..." : coords ? "ترتيب: الأقرب لي" : "الأقرب لي"}</span>
            {coords && <X className="h-4 w-4 mr-1 opacity-70" />}
          </Button>
          <div className="flex items-center gap-2 flex-wrap">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="rounded-full h-11 px-5 gap-2 shadow-sm border-2" data-testid="button-city-selector">
                  <MapPin className="h-5 w-5 text-primary" />
                  <span className="font-bold">{cityId ? cities?.find((c) => c.id === cityId)?.nameAr ?? "المدينة" : "كل المدن"}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                <DropdownMenuLabel>اختر المدينة</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setCityId(undefined)} className="justify-between cursor-pointer">
                  كل المدن
                  {!cityId && <Check className="h-4 w-4 text-primary" />}
                </DropdownMenuItem>
                {!isLoadingCities && cities?.map((city) => (
                  <DropdownMenuItem key={city.id} onClick={() => setCityId(city.id)} className="justify-between cursor-pointer" data-testid={`menu-item-city-${city.id}`}>
                    {city.nameAr}
                    {cityId === city.id && <Check className="h-4 w-4 text-primary" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="rounded-full h-11 px-5 gap-2 shadow-sm border-2" data-testid="button-nationality-selector">
                  <Filter className="h-5 w-5 text-primary" />
                  <span className="font-bold">{nationalityFilters.find((item) => item.value === nationality)?.label}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                <DropdownMenuLabel>فلترة حسب النوع</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {nationalityFilters.map((item) => (
                  <DropdownMenuItem key={item.value} onClick={() => setNationality(item.value)} className="justify-between cursor-pointer">
                    {item.label}
                    {nationality === item.value && <Check className="h-4 w-4 text-primary" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {isLoadingRestaurants ? (
            Array.from({ length: 8 }).map((_, i) => <Card key={i} className="animate-pulse bg-muted h-[340px] rounded-[1.5rem] border-none shadow-sm" />)
          ) : restaurants?.length === 0 ? (
            <div className="col-span-full py-20 text-center text-muted-foreground">
              {isCafe ? "لا توجد كفيهات مطابقة لبحثك. جرب مدينة أخرى أو كلمات بحث مختلفة." : "لا توجد مطاعم مطابقة لبحثك. جرب مدينة أخرى أو كلمات بحث مختلفة."}
            </div>
          ) : (
            sortedRestaurants?.map((restaurant) => {
              const fav = isFavorite(restaurant.id);
              const distance = (restaurant as { _distance?: number })._distance;
              return (
                <Card key={restaurant.id} className="group overflow-hidden rounded-[1.5rem] border-border/60 shadow-sm hover:shadow-2xl transition-all duration-300 hover:-translate-y-1.5 bg-card/95 backdrop-blur">
                  <CardContent className="p-5 space-y-4">
                    <div className="flex items-start gap-4">
                      <Link href={`/restaurant/${restaurant.id}`} className="shrink-0">
                        {restaurant.logoUrl ? <img src={restaurant.logoUrl} alt={restaurant.name} className="h-16 w-16 rounded-2xl object-cover shadow-sm ring-1 ring-border/60" /> : <div className="h-16 w-16 rounded-2xl flex items-center justify-center bg-secondary/50 text-muted-foreground"><Store className="h-7 w-7 opacity-40" /></div>}
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link href={`/restaurant/${restaurant.id}`} className="hover:text-primary transition-colors">
                          <h3 className="font-black text-xl line-clamp-1 tracking-tight">{restaurant.name}</h3>
                        </Link>
                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                          <div className="flex items-center gap-1 text-xs font-bold bg-amber-100 text-amber-700 rounded-full px-2.5 py-1">
                            <Star className="h-3 w-3 fill-current" />
                            {parseFloat(restaurant.rating).toFixed(1)}
                          </div>
                          {distance !== undefined && Number.isFinite(distance) && <div className="flex items-center gap-1 text-xs text-primary font-bold"><Navigation className="h-3 w-3" />{distance < 1 ? `${Math.round(distance * 1000)} م` : `${distance.toFixed(1)} كم`}</div>}
                        </div>
                        <p className="text-sm text-muted-foreground line-clamp-2 mt-2 leading-7">{restaurant.summary}</p>
                      </div>
                      <Button size="icon" variant="secondary" className={`h-9 w-9 shrink-0 rounded-full shadow-sm bg-background hover:bg-background ${fav ? 'text-destructive' : 'text-muted-foreground'}`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleFavorite(restaurant.id); }}>
                        <Heart className="h-5 w-5" fill={fav ? "currentColor" : "none"} />
                      </Button>
                    </div>

                    <div className={`grid gap-3 ${isCafe ? "grid-cols-2" : "grid-cols-3"}`}>
                      {(isCafe ? (["breakfast", "evening"] as const) : (["breakfast", "lunch", "dinner"] as const)).map((mealType) => {
                        const pkg = restaurant.packages?.find((item) => item.mealType === mealType);
                        const labelMap = { breakfast: "فطور", lunch: "غداء", dinner: "عشاء", evening: "قهوة مساء" } as const;
                        const label = labelMap[mealType];
                        return (
                          <Link key={mealType} href={`/restaurant/${restaurant.id}`} className="block">
                            <div className="rounded-2xl border bg-gradient-to-b from-muted/30 to-background overflow-hidden hover:border-primary/60 hover:shadow-sm transition-all">
                              <div className="aspect-[4/3] bg-muted relative">
                                {pkg?.imageUrl ? <img src={pkg.imageUrl} alt={pkg.title} className="h-full w-full object-cover" /> : <div className="h-full w-full flex items-center justify-center text-xs text-muted-foreground">{label}</div>}
                                {!pkg?.isActive && <div className="absolute inset-0 bg-background/75 flex items-center justify-center text-[10px] font-bold text-muted-foreground">غير متاح</div>}
                              </div>
                              <div className="p-3 text-center">
                                <div className="text-xs font-bold">{label}</div>
                                <div className="text-[11px] text-primary font-bold mt-1">{pkg ? `${pkg.price} ريال` : "قريباً"}</div>
                              </div>
                            </div>
                          </Link>
                        );
                      })}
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
