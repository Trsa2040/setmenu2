import { useGetRestaurant, useRecordRestaurantEvent } from "@workspace/api-client-react";
import { useParams } from "wouter";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Heart, MapPin, Phone, Share2, Info, CheckCircle2, Star, UtensilsCrossed, Sun, Moon, Coffee, ImageIcon } from "lucide-react";
import { useFavorites } from "@/hooks/use-favorites";
import { useToast } from "@/hooks/use-toast";

const MEAL_META: Record<string, { label: string; icon: typeof Sun; color: string }> = {
  breakfast: { label: "فطور", icon: Sun, color: "text-amber-600 bg-amber-100" },
  lunch: { label: "غداء", icon: UtensilsCrossed, color: "text-orange-600 bg-orange-100" },
  dinner: { label: "عشاء", icon: Moon, color: "text-indigo-600 bg-indigo-100" },
  evening: { label: "قهوة مساء", icon: Coffee, color: "text-rose-600 bg-rose-100" },
  coffee: { label: "قهوة", icon: Coffee, color: "text-amber-700 bg-amber-100" },
  offer: { label: "عرض", icon: Star, color: "text-primary bg-primary/10" },
};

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
  const isCafe = restaurant.kind === "cafe";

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

  const mealOrder = isCafe
    ? (["breakfast", "evening"] as const)
    : (["breakfast", "lunch", "dinner"] as const);

  const mealsByType = mealOrder.map((mealType) => ({
    mealType,
    meta: MEAL_META[mealType],
    packages: restaurant.packages?.filter((p) => p.mealType === mealType && p.isActive) || [],
  }));

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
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
            <div className="flex-1 space-y-2">
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="text-3xl font-bold">{restaurant.name}</h1>
                <div className="flex items-center gap-1 text-sm font-bold bg-amber-100 text-amber-700 rounded-full px-3 py-1">
                  <Star className="h-4 w-4 fill-current" />
                  {parseFloat(restaurant.rating).toFixed(1)}
                  <span className="text-amber-600/70 font-normal">({restaurant.ratingCount} تقييم)</span>
                </div>
              </div>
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
            <Button onClick={() => handleAction("call")} size="lg" className="rounded-xl h-14 text-lg gap-2 shadow-sm font-bold bg-green-600 hover:bg-green-700 text-white" data-testid="button-detail-call">
              <Phone className="w-5 h-5" /> اتصال
            </Button>
            <Button onClick={() => handleAction("location")} variant="outline" size="lg" className="rounded-xl h-14 text-lg gap-2 border-2 hover:bg-muted font-bold" data-testid="button-detail-location">
              <MapPin className="w-5 h-5" /> الموقع
            </Button>
          </div>
        </div>
      </div>

      <section className="space-y-6">
        <h2 className="text-2xl font-extrabold flex items-center gap-2">
          <UtensilsCrossed className="h-6 w-6 text-primary" />
          الوجبات والعروض
        </h2>

        {mealsByType.map(({ mealType, meta, packages }) => {
          const Icon = meta.icon;
          return (
            <div key={mealType} className="space-y-3" data-testid={`section-meal-${mealType}`}>
              <div className="flex items-center gap-3">
                <div className={`h-10 w-10 rounded-xl flex items-center justify-center ${meta.color}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-xl font-bold">{meta.label}</h3>
                  <p className="text-xs text-muted-foreground">
                    {packages.length > 0 ? `${packages.length} عرض متاح` : "لا يوجد عرض حالياً"}
                  </p>
                </div>
              </div>

              {packages.length === 0 ? (
                <div className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                  لم يضف المطعم عرض {meta.label} اليوم
                </div>
              ) : (
                <div className="space-y-3">
                  {packages.map((pkg) => (
                    <PackageRow key={pkg.id} pkg={pkg} />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-extrabold flex items-center gap-2">
          <ImageIcon className="h-6 w-6 text-primary" />
          المنيو والتسعيرة
        </h2>
        {restaurant.menuGallery?.length ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {restaurant.menuGallery.map((img) => (
              <div key={img.id} className="rounded-2xl overflow-hidden border shadow-sm aspect-[3/4] bg-muted">
                <img src={img.url} alt={img.alt} className="w-full h-full object-cover hover:scale-105 transition-transform duration-500" loading="lazy" />
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed p-8 text-center text-muted-foreground">
            لا توجد صور للمنيو حالياً. الأسعار ظاهرة بجانب كل وجبة في الأعلى.
          </div>
        )}
      </section>
    </div>
  );
}

function PackageRow({ pkg }: { pkg: { id: number; title: string; imageUrl: string; price: number; shortDescription: string } }) {
  return (
    <div className="flex flex-col sm:flex-row gap-4 p-4 rounded-2xl border bg-card shadow-sm hover:border-primary/40 transition-colors">
      <div className="w-full sm:w-32 h-40 sm:h-32 rounded-xl bg-muted overflow-hidden shrink-0">
        {pkg.imageUrl ? (
          <img src={pkg.imageUrl} alt={pkg.title} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-secondary text-muted-foreground">صورة الوجبة</div>
        )}
      </div>
      <div className="flex-1 flex flex-col justify-center min-w-0">
        <div className="flex justify-between items-start gap-3">
          <h4 className="font-bold text-lg line-clamp-1">{pkg.title}</h4>
          <Badge variant="secondary" className="text-base font-bold px-3 py-1 bg-primary/10 text-primary border-none whitespace-nowrap">
            {pkg.price} ريال
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground mt-2 line-clamp-3 leading-relaxed">{pkg.shortDescription}</p>
        <div className="mt-3 flex items-center gap-2 text-xs font-bold text-emerald-600">
          <CheckCircle2 className="w-4 h-4" /> متاح اليوم
        </div>
      </div>
    </div>
  );
}
