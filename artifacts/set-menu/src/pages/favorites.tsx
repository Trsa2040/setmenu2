import { useFavorites } from "@/hooks/use-favorites";
import { useListRestaurants } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import { Heart, Store, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export default function Favorites() {
  const { favorites, toggleFavorite } = useFavorites();
  const { data: restaurants, isLoading } = useListRestaurants();

  const favoriteRestaurants = restaurants?.filter((r) => favorites.includes(r.id)) || [];

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-20 md:pb-0">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">المطاعم المفضلة</h1>
        <p className="text-muted-foreground mt-2">عروض المطاعم التي قمت بحفظها</p>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i} className="animate-pulse bg-muted h-[320px] rounded-2xl border-none" />
          ))}
        </div>
      ) : favoriteRestaurants.length === 0 ? (
        <div className="text-center py-20 bg-muted/30 rounded-3xl border border-dashed">
          <Heart className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
          <h2 className="text-xl font-bold mb-2">لا توجد مطاعم في المفضلة</h2>
          <p className="text-muted-foreground mb-6">قم بتصفح المطاعم وإضافة عروضك المفضلة هنا للوصول السريع</p>
          <Link href="/">
            <Button className="rounded-full px-8">تصفح المطاعم</Button>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {favoriteRestaurants.map((restaurant) => {
            const cheapestPackage = restaurant.packages?.length 
              ? Math.min(...restaurant.packages.map(p => p.price)) 
              : null;

            return (
              <Card key={restaurant.id} className="group overflow-hidden rounded-2xl border-border/50 shadow-sm hover:shadow-md transition-all duration-300">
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
                      className="h-9 w-9 rounded-full shadow-sm backdrop-blur-md bg-background/80 hover:bg-background text-destructive"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        toggleFavorite(restaurant.id);
                      }}
                    >
                      <Heart className="h-5 w-5" fill="currentColor" />
                    </Button>
                  </div>
                  {cheapestPackage && (
                    <Badge className="absolute bottom-3 right-3 bg-primary text-primary-foreground font-bold px-3 py-1 shadow-md">
                      تبدأ من {cheapestPackage} ريال
                    </Badge>
                  )}
                </div>
                
                <CardContent className="p-5">
                  <div className="mb-2">
                    <Link href={`/restaurant/${restaurant.id}`} className="hover:text-primary transition-colors">
                      <h3 className="font-bold text-lg line-clamp-1">{restaurant.name}</h3>
                    </Link>
                    <p className="text-sm text-muted-foreground line-clamp-2 mt-1">{restaurant.summary}</p>
                  </div>
                  
                  <div className="mt-4 pt-4 border-t border-border/50">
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
          })}
        </div>
      )}
    </div>
  );
}
