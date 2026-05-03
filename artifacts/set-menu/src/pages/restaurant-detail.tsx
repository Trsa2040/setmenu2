import { useGetRestaurant, useRecordRestaurantEvent } from "@workspace/api-client-react";
import { useParams } from "wouter";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Heart, MapPin, Phone, Share2, Info, CheckCircle2, Star, UtensilsCrossed, Sun, Moon, Coffee, BookOpen } from "lucide-react";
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
  const { data: restaurant, isLoading } = useGetRestaurant(restaurantId, { query: { enabled: !!restaurantId, queryKey: ["restaurant", restaurantId] } });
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
  const cuisineLabel = restaurant.cuisineType || (isCafe ? "مقهى" : "مطعم");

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

  const groupedMenu = (restaurant.menuItems || []).reduce<Record<string, typeof restaurant.menuItems>>((acc, item) => {
    const key = item.category || "أخرى";
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="relative rounded-[2rem] overflow-hidden bg-card border shadow-[0_24px_70px_-35px_hsl(var(--primary)/0.35)]">
        <div className="h-52 md:h-72 bg-muted relative">
          {restaurant.venueGallery?.[0] ? (
            <img src={restaurant.venueGallery[0].url} alt="Cover" className="w-full h-full object-cover" />
          ) : restaurant.logoUrl ? (
            <img src={restaurant.logoUrl} alt="Cover fallback" className="w-full h-full object-cover blur-sm opacity-50" />
          ) : null}
          <div className="absolute inset-0 bg-[linear-gradient(to_top,rgba(0,0,0,0.7),rgba(0,0,0,0.08)_55%,transparent)]" />
        </div>

        <div className="px-6 pb-6 relative">
          <div className="flex flex-col sm:flex-row gap-6 items-start sm:items-end -mt-16 relative z-10">
            <div className="h-32 w-32 rounded-[1.5rem] border-4 border-background bg-card shadow-xl overflow-hidden shrink-0 ring-1 ring-primary/10">
              {restaurant.logoUrl ? (
                <img src={restaurant.logoUrl} alt={restaurant.name} className="w-full h-full object-cover bg-white" />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-primary/10 text-primary font-bold text-2xl">
                  {restaurant.name.charAt(0)}
                </div>
              )}
            </div>
            <div className="flex-1 space-y-3">
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="text-4xl font-black tracking-tight bg-gradient-to-l from-foreground to-foreground/70 bg-clip-text text-transparent">{restaurant.name}</h1>
                <div className="flex items-center gap-1 text-sm font-bold bg-amber-100 text-amber-700 rounded-full px-3 py-1 shadow-sm">
                  <Star className="h-4 w-4 fill-current" />
                  {parseFloat(restaurant.rating).toFixed(1)}
                </div>
              </div>
              <Badge variant="secondary" className="w-fit rounded-full px-3 py-1 font-bold">{cuisineLabel}</Badge>
              <p className="text-muted-foreground flex items-center gap-1 leading-7"><Info className="w-4 h-4" /> {restaurant.summary}</p>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto mt-4 sm:mt-0 w-full sm:w-auto">
              <Button variant="outline" size="icon" onClick={() => toggleFavorite(restaurant.id)} className={`rounded-full h-12 w-12 shrink-0 border-2 ${fav ? 'text-destructive border-destructive/20 bg-destructive/5' : ''}`}>
                <Heart fill={fav ? "currentColor" : "none"} className="w-5 h-5" />
              </Button>
              <Button onClick={() => handleAction("share")} variant="secondary" className="flex-1 sm:flex-none rounded-full h-12 px-6 shadow-sm gap-2 bg-foreground text-background hover:bg-foreground/90">
                <Share2 className="w-4 h-4" /> مشاركة
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 mt-8">
            <Button onClick={() => handleAction("call")} size="lg" className="rounded-2xl h-14 text-lg gap-2 shadow-sm font-bold bg-gradient-to-l from-emerald-600 to-emerald-500 hover:from-emerald-700 hover:to-emerald-600 text-white" data-testid="button-detail-call">
              <Phone className="w-5 h-5" /> اتصال
            </Button>
            <Button onClick={() => handleAction("location")} variant="outline" size="lg" className="rounded-2xl h-14 text-lg gap-2 border-2 hover:bg-muted font-bold" data-testid="button-detail-location">
              <MapPin className="w-5 h-5" /> الموقع
            </Button>
          </div>
        </div>
      </div>

      <section className="space-y-6">
        <h2 className="text-2xl font-black flex items-center gap-2 tracking-tight">
          <UtensilsCrossed className="h-6 w-6 text-primary" />
          الوجبات والعروض
        </h2>

        {mealsByType.map(({ mealType, meta, packages }) => {
          const Icon = meta.icon;
          return (
            <div key={mealType} className="space-y-3" data-testid={`section-meal-${mealType}`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`h-11 w-11 rounded-2xl flex items-center justify-center shadow-sm ${meta.color}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-xl font-black">{meta.label}</h3>
                    <p className="text-xs text-muted-foreground">
                      {packages.length > 0 ? `${packages.length} عرض متاح` : "لا يوجد عرض حالياً"}
                    </p>
                  </div>
                </div>
                {packages.length > 1 && (
                  <span className="text-xs text-muted-foreground hidden sm:block">اسحب للجانب لتصفح المزيد</span>
                )}
              </div>

              {packages.length === 0 ? (
                <div className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                  لم يضف المطعم عرض {meta.label} اليوم
                </div>
              ) : (
                <div
                  dir="rtl"
                  className="flex gap-4 overflow-x-auto snap-x snap-mandatory pb-3 -mx-1 px-1 scroll-smooth"
                  style={{ scrollbarWidth: "thin" }}
                >
                  {packages.map((pkg) => (
                    <PackageCard key={pkg.id} pkg={pkg} />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-black flex items-center gap-2 tracking-tight">
          <BookOpen className="h-6 w-6 text-primary" />
          المنيو والتسعيرة
        </h2>
        {Object.keys(groupedMenu).length === 0 ? (
          <div className="rounded-2xl border border-dashed p-8 text-center text-muted-foreground">
            لم يضف المطعم منيو تفصيلي حالياً.
          </div>
        ) : (
          <div className="rounded-[1.75rem] border bg-card p-6 md:p-8 shadow-sm space-y-6">
            {Object.entries(groupedMenu).map(([category, items]) => (
              <div key={category} data-testid={`menu-category-${category}`}>
                <h3 className="text-lg font-black text-primary mb-3 pb-2 border-b border-primary/20">
                  {category}
                </h3>
                <ul className="space-y-2">
                  {items.map((item) => (
                    <li key={item.id} className="flex items-baseline gap-2 text-base">
                      <span className="font-bold text-foreground whitespace-nowrap">{item.name}</span>
                      <span
                        className="flex-1 border-b border-dotted border-muted-foreground/40 mb-1"
                        aria-hidden="true"
                      />
                      <span className="font-black text-primary whitespace-nowrap">{item.price} ريال</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function PackageCard({ pkg }: { pkg: { id: number; title: string; imageUrl: string; price: number; shortDescription: string } }) {
  return (
    <div className="snap-start shrink-0 w-72 rounded-[1.5rem] border bg-card shadow-sm hover:shadow-xl hover:border-primary/40 transition-all overflow-hidden">
      <div className="aspect-[4/3] bg-muted overflow-hidden">
        {pkg.imageUrl ? (
          <img src={pkg.imageUrl} alt={pkg.title} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-secondary text-muted-foreground">صورة الوجبة</div>
        )}
      </div>
      <div className="p-4 space-y-2">
        <div className="flex justify-between items-start gap-2">
          <h4 className="font-black text-base line-clamp-1">{pkg.title}</h4>
          <Badge variant="secondary" className="text-sm font-bold px-2.5 py-0.5 bg-primary/10 text-primary border-none whitespace-nowrap">
            {pkg.price} ريال
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground line-clamp-3 leading-relaxed min-h-[3.5rem]">{pkg.shortDescription}</p>
        <div className="flex items-center gap-1 text-xs font-bold text-emerald-600">
          <CheckCircle2 className="w-3.5 h-3.5" /> متاح اليوم
        </div>
      </div>
    </div>
  );
}
