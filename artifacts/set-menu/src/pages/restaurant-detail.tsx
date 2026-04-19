import { useGetRestaurant, useRecordRestaurantEvent } from "@workspace/api-client-react";
import { useParams } from "wouter";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Heart, MapPin, Phone, Share2, Info, Clock, CheckCircle2 } from "lucide-react";
import { useFavorites } from "@/hooks/use-favorites";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";

export default function RestaurantDetail() {
  const { id } = useParams();
  const restaurantId = parseInt(id || "0", 10);
  const { data: restaurant, isLoading } = useGetRestaurant(restaurantId, { query: { enabled: !!restaurantId } });
  const { toggleFavorite, isFavorite } = useFavorites();
  const recordEvent = useRecordRestaurantEvent();
  const { toast } = useToast();

  if (isLoading) {
    return <div className="h-[50vh] flex items-center justify-center animate-pulse"><div className="w-16 h-16 rounded-full bg-muted"></div></div>;
  }

  if (!restaurant) {
    return <div className="text-center py-20 text-muted-foreground">المطعم غير موجود.</div>;
  }

  const fav = isFavorite(restaurant.id);

  const handleAction = (type: "call" | "location" | "share") => {
    recordEvent.mutate({ restaurantId: restaurant.id, data: { eventType: type } });
    
    if (type === "call" && restaurant.phone) {
      window.location.href = `tel:${restaurant.phone}`;
    } else if (type === "location" && restaurant.googleMapsUrl) {
      window.open(restaurant.googleMapsUrl, "_blank");
    } else if (type === "share") {
      if (navigator.share) {
        navigator.share({
          title: restaurant.name,
          text: `شاهد عروض سيت منيو في ${restaurant.name}`,
          url: window.location.href,
        }).catch(console.error);
      } else {
        navigator.clipboard.writeText(window.location.href);
        toast({ title: "تم نسخ الرابط", description: "يمكنك الآن مشاركته مع أصدقائك" });
      }
    }
  };

  const breakfastPackages = restaurant.packages?.filter(p => p.mealType === 'breakfast' && p.isActive) || [];
  const lunchPackages = restaurant.packages?.filter(p => p.mealType === 'lunch' && p.isActive) || [];
  const dinnerPackages = restaurant.packages?.filter(p => p.mealType === 'dinner' && p.isActive) || [];

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Header Profile */}
      <div className="relative rounded-3xl overflow-hidden bg-card border shadow-sm">
        <div className="h-48 md:h-64 bg-muted relative">
          {restaurant.venueGallery?.[0] ? (
            <img src={restaurant.venueGallery[0].url} alt="Cover" className="w-full h-full object-cover" />
          ) : restaurant.logoUrl ? (
             <img src={restaurant.logoUrl} alt="Cover fallback" className="w-full h-full object-cover blur-sm opacity-50" />
          ) : null}
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
        </div>
        
        <div className="px-6 pb-6 relative">
          <div className="flex flex-col sm:flex-row gap-6 items-start sm:items-end -mt-16 relative z-10">
            <div className="h-32 w-32 rounded-2xl border-4 border-background bg-card shadow-lg overflow-hidden shrink-0">
              {restaurant.logoUrl ? (
                <img src={restaurant.logoUrl} alt={restaurant.name} className="w-full h-full object-cover bg-white" />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-primary/10 text-primary font-bold text-2xl">
                  {restaurant.name.charAt(0)}
                </div>
              )}
            </div>
            <div className="flex-1 space-y-1">
              <h1 className="text-3xl font-bold">{restaurant.name}</h1>
              <p className="text-muted-foreground flex items-center gap-1"><Info className="w-4 h-4" /> {restaurant.summary}</p>
            </div>
            
            <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto mt-4 sm:mt-0 w-full sm:w-auto">
              <Button variant="outline" size="icon" onClick={() => toggleFavorite(restaurant.id)} className={`rounded-full h-12 w-12 shrink-0 ${fav ? 'text-destructive border-destructive/20 bg-destructive/5' : ''}`}>
                <Heart fill={fav ? "currentColor" : "none"} className="w-5 h-5" />
              </Button>
              <Button onClick={() => handleAction("share")} variant="secondary" className="flex-1 sm:flex-none rounded-full h-12 px-6 shadow-sm gap-2">
                <Share2 className="w-4 h-4" /> مشاركة
              </Button>
            </div>
          </div>
          
          <div className="grid grid-cols-2 gap-4 mt-8">
            <Button onClick={() => handleAction("call")} size="lg" className="rounded-xl h-14 text-lg gap-2 shadow-sm font-bold bg-green-600 hover:bg-green-700 text-white">
              <Phone className="w-5 h-5" /> اتصال
            </Button>
            <Button onClick={() => handleAction("location")} variant="outline" size="lg" className="rounded-xl h-14 text-lg gap-2 border-2 hover:bg-muted font-bold">
              <MapPin className="w-5 h-5" /> الموقع
            </Button>
          </div>
        </div>
      </div>

      {/* Packages Tab */}
      <Tabs defaultValue={breakfastPackages.length > 0 ? "breakfast" : lunchPackages.length > 0 ? "lunch" : dinnerPackages.length > 0 ? "dinner" : "gallery"} className="w-full">
        <TabsList className="w-full flex h-14 p-1 rounded-2xl bg-muted/50">
          <TabsTrigger value="breakfast" disabled={breakfastPackages.length === 0} className="flex-1 rounded-xl text-base data-[state=active]:bg-background data-[state=active]:shadow-sm">فطور ({breakfastPackages.length})</TabsTrigger>
          <TabsTrigger value="lunch" disabled={lunchPackages.length === 0} className="flex-1 rounded-xl text-base data-[state=active]:bg-background data-[state=active]:shadow-sm">غداء ({lunchPackages.length})</TabsTrigger>
          <TabsTrigger value="dinner" disabled={dinnerPackages.length === 0} className="flex-1 rounded-xl text-base data-[state=active]:bg-background data-[state=active]:shadow-sm">عشاء ({dinnerPackages.length})</TabsTrigger>
          <TabsTrigger value="gallery" className="flex-1 rounded-xl text-base data-[state=active]:bg-background data-[state=active]:shadow-sm">المنيو</TabsTrigger>
        </TabsList>
        
        <div className="mt-6 space-y-4">
          <TabsContent value="breakfast" className="space-y-4 mt-0 focus-visible:ring-0 focus-visible:outline-none">
            {breakfastPackages.map((pkg) => (
              <PackageCard key={pkg.id} pkg={pkg} />
            ))}
          </TabsContent>
          <TabsContent value="lunch" className="space-y-4 mt-0 focus-visible:ring-0 focus-visible:outline-none">
            {lunchPackages.map((pkg) => (
              <PackageCard key={pkg.id} pkg={pkg} />
            ))}
          </TabsContent>
          <TabsContent value="dinner" className="space-y-4 mt-0 focus-visible:ring-0 focus-visible:outline-none">
            {dinnerPackages.map((pkg) => (
              <PackageCard key={pkg.id} pkg={pkg} />
            ))}
          </TabsContent>
          <TabsContent value="gallery" className="mt-0 focus-visible:ring-0 focus-visible:outline-none">
            {restaurant.menuGallery?.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {restaurant.menuGallery.map(img => (
                  <div key={img.id} className="rounded-2xl overflow-hidden border shadow-sm aspect-[3/4] bg-muted">
                    <img src={img.url} alt={img.alt} className="w-full h-full object-cover hover:scale-105 transition-transform duration-500" loading="lazy" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-12 text-muted-foreground border rounded-2xl border-dashed">
                لا توجد صور للمنيو حالياً
              </div>
            )}
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}

function PackageCard({ pkg }: { pkg: any }) {
  return (
    <div className="flex flex-col sm:flex-row gap-4 p-4 rounded-2xl border bg-card shadow-sm hover:border-primary/30 transition-colors">
      <div className="w-full sm:w-32 h-48 sm:h-32 rounded-xl bg-muted overflow-hidden shrink-0">
        {pkg.imageUrl ? (
          <img src={pkg.imageUrl} alt={pkg.title} className="w-full h-full object-cover" />
        ) : (
           <div className="w-full h-full flex items-center justify-center bg-secondary text-muted-foreground">صورة الوجبة</div>
        )}
      </div>
      <div className="flex-1 flex flex-col justify-center">
        <div className="flex justify-between items-start">
          <h3 className="font-bold text-xl">{pkg.title}</h3>
          <Badge variant="secondary" className="text-lg font-bold px-3 py-1 bg-primary/10 text-primary border-none">
            {pkg.price} ريال
          </Badge>
        </div>
        <p className="text-muted-foreground mt-2 line-clamp-3">{pkg.shortDescription}</p>
        <div className="mt-4 flex items-center gap-2 text-sm font-medium text-emerald-600">
           <CheckCircle2 className="w-4 h-4" /> متاح اليوم
        </div>
      </div>
    </div>
  );
}
