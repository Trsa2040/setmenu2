import { useListCities, useListRestaurants, ListRestaurantsParams } from "@workspace/api-client-react";
import { useState } from "react";
import { Link } from "wouter";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { MapPin, Search, Heart, Star, Phone } from "lucide-react";
import { useFavorites } from "@/hooks/use-favorites";
import { Badge } from "@/components/ui/badge";

export default function Home() {
  const [cityId, setCityId] = useState<number | undefined>(undefined);
  const [search, setSearch] = useState("");

  const { data: cities, isLoading: isLoadingCities } = useListCities();
  
  const params: ListRestaurantsParams = {};
  if (cityId) params.cityId = cityId;
  if (search) params.search = search;
  
  const { data: restaurants, isLoading: isLoadingRestaurants } = useListRestaurants(params);
  const { toggleFavorite, isFavorite } = useFavorites();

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
        <div className="flex items-center gap-2 mb-4 overflow-x-auto pb-2 scrollbar-hide">
          <Button
            variant={!cityId ? "default" : "outline"}
            className="rounded-full px-6 whitespace-nowrap shadow-sm"
            onClick={() => setCityId(undefined)}
          >
            كل المدن
          </Button>
          {!isLoadingCities && cities?.map((city) => (
            <Button
              key={city.id}
              variant={cityId === city.id ? "default" : "outline"}
              className="rounded-full px-6 whitespace-nowrap shadow-sm"
              onClick={() => setCityId(city.id)}
            >
              {city.nameAr}
            </Button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {isLoadingRestaurants ? (
            Array.from({ length: 8 }).map((_, i) => (
              <Card key={i} className="animate-pulse bg-muted h-[320px] rounded-2xl border-none shadow-sm" />
            ))
          ) : restaurants?.length === 0 ? (
            <div className="col-span-full py-20 text-center text-muted-foreground">
              لا توجد مطاعم مطابقة لبحثك. جرب مدينة أخرى أو كلمات بحث مختلفة.
            </div>
          ) : (
            restaurants?.map((restaurant) => {
              const fav = isFavorite(restaurant.id);
              const cheapestPackage = restaurant.packages?.length 
                ? Math.min(...restaurant.packages.map(p => p.price)) 
                : null;

              return (
                <Card key={restaurant.id} className="group overflow-hidden rounded-2xl border-border/50 shadow-sm hover:shadow-md transition-all duration-300 hover:-translate-y-1">
                  <div className="relative h-48 bg-muted overflow-hidden">
                    {restaurant.logoUrl ? (
                      <img 
                        src={restaurant.logoUrl} 
                        alt={restaurant.name} 
                        className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-secondary/50 text-muted-foreground">
                        <Store className="h-12 w-12 opacity-20" />
                      </div>
                    )}
                    <div className="absolute top-3 left-3 flex flex-col gap-2">
                      <Button
                        size="icon"
                        variant="secondary"
                        className={`h-9 w-9 rounded-full shadow-sm backdrop-blur-md bg-background/80 hover:bg-background ${fav ? 'text-destructive' : 'text-muted-foreground'}`}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          toggleFavorite(restaurant.id);
                        }}
                      >
                        <Heart className="h-5 w-5" fill={fav ? "currentColor" : "none"} />
                      </Button>
                    </div>
                    {cheapestPackage && (
                      <Badge className="absolute bottom-3 right-3 bg-primary text-primary-foreground font-bold px-3 py-1 shadow-md">
                        تبدأ من {cheapestPackage} ريال
                      </Badge>
                    )}
                  </div>
                  
                  <CardContent className="p-5">
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <Link href={`/restaurant/${restaurant.id}`} className="hover:text-primary transition-colors">
                          <h3 className="font-bold text-lg line-clamp-1">{restaurant.name}</h3>
                        </Link>
                        <p className="text-sm text-muted-foreground line-clamp-2 mt-1">{restaurant.summary}</p>
                      </div>
                    </div>
                    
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
