import { CheckCircle2, Info, MapPin, Megaphone, Sparkles, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { computeEstimatedAdPrice, useAdPricing } from "@/lib/ad-pricing";

interface AdSlotPricingGuideProps {
  placement: "priority" | "page" | "map";
  selectedSlot?: 1 | 2 | 3 | null;
  onSelectSlot?: (slot: 1 | 2 | 3) => void;
  startDate?: string;
  endDate?: string;
  openSlotsToday?: number[];
  en?: boolean;
  readOnly?: boolean;
  className?: string;
}

export function AdSlotPricingGuide({
  placement,
  selectedSlot = 1,
  onSelectSlot,
  startDate,
  endDate,
  openSlotsToday,
  en = false,
  readOnly = false,
  className,
}: AdSlotPricingGuideProps) {
  const { data: pricing, isLoading } = useAdPricing();

  if (isLoading || !pricing) {
    return (
      <div className={cn("rounded-2xl border bg-muted/20 p-4 animate-pulse space-y-2", className)}>
        <div className="h-4 w-44 rounded bg-muted" />
        <div className="grid grid-cols-3 gap-2">
          <div className="h-16 rounded-xl bg-muted" />
          <div className="h-16 rounded-xl bg-muted" />
          <div className="h-16 rounded-xl bg-muted" />
        </div>
      </div>
    );
  }

  const estimate = computeEstimatedAdPrice(pricing, placement, startDate, endDate, selectedSlot);

  if (placement === "map") {
    return (
      <div
        data-testid="ad-pricing-guide-map"
        className={cn(
          "rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50/70 via-background to-orange-50/40 p-4 space-y-3",
          className,
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <MapPin className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-black text-foreground">
                {en ? "Map Ad Pricing & Details" : "أسعار وتفاصيل إعلان الخريطة"}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {en ? pricing.map.noteEn : pricing.map.noteAr}
              </p>
            </div>
          </div>
          <div
            dir="ltr"
            data-no-translate
            className="rounded-xl bg-primary/10 border border-primary/20 px-3 py-1.5 text-center"
          >
            <span className="text-base font-black text-primary">{pricing.map.dailyPrice}</span>
            <span className="text-[11px] font-bold text-primary/80 ml-1">
              {en ? "SAR / day" : "SAR / يوم"}
            </span>
          </div>
        </div>
        {estimate.days > 0 && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-background/80 border px-3 py-2 text-xs">
            <span className="text-muted-foreground font-semibold">
              {en
                ? `Estimated total (${estimate.days} days × ${estimate.dailyPrice} SAR)`
                : `التكلفة التقديرية (${estimate.days} يوم × ${estimate.dailyPrice} SAR)`}
            </span>
            <span dir="ltr" data-no-translate className="font-black text-primary">
              {estimate.total} SAR
            </span>
          </div>
        )}
      </div>
    );
  }

  const isPriority = placement === "priority";
  const tier = isPriority ? pricing.priority : pricing.page;
  const slots: Array<{
    num: 1 | 2 | 3;
    titleAr: string;
    titleEn: string;
    descAr: string;
    descEn: string;
    price: number;
  }> = [
    {
      num: 1,
      titleAr: "الخانة #1",
      titleEn: "Slot #1",
      descAr: isPriority ? "الصدارة الأولى في القائمة" : "البانر الأول في الصفحة",
      descEn: isPriority ? "1st top spot in listing" : "1st banner on page",
      price: tier.slot1,
    },
    {
      num: 2,
      titleAr: "الخانة #2",
      titleEn: "Slot #2",
      descAr: isPriority ? "المرتبة الثانية في القائمة" : "البانر الثاني في الصفحة",
      descEn: isPriority ? "2nd top spot in listing" : "2nd banner on page",
      price: tier.slot2,
    },
    {
      num: 3,
      titleAr: "الخانة #3",
      titleEn: "Slot #3",
      descAr: isPriority ? "المرتبة الثالثة في القائمة" : "البانر الثالث في الصفحة",
      descEn: isPriority ? "3rd top spot in listing" : "3rd banner on page",
      price: tier.slot3,
    },
  ];

  const Icon = isPriority ? Star : Megaphone;

  return (
    <div
      data-testid={`ad-pricing-guide-${placement}`}
      className={cn(
        "rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/[0.04] via-background to-amber-50/40 p-4 space-y-3",
        className,
      )}
    >
      <div className="flex items-start gap-2.5">
        <span className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-black text-foreground">
              {isPriority
                ? en
                  ? "First Appearance — Slot Tiers & Pricing"
                  : "تفاصيل وأسعار خانات الظهور الأول"
                : en
                  ? "Page Ad — Slot Tiers & Pricing"
                  : "تفاصيل وأسعار خانات إعلان الصفحة"}
            </p>
            {!readOnly && onSelectSlot && (
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary px-2.5 py-0.5 text-[10px] font-black">
                <Sparkles className="h-3 w-3" />
                {en ? "Choose your preferred slot" : "اختر الخانة المطلوبة"}
              </span>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            {en ? tier.noteEn : tier.noteAr}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {slots.map((slot) => {
          const isSelected = !readOnly && selectedSlot === slot.num;
          const availabilityKnown = Array.isArray(openSlotsToday);
          const isOpenToday = availabilityKnown ? openSlotsToday.includes(slot.num) : true;
          const InteractiveTag = !readOnly && onSelectSlot ? "button" : "div";

          return (
            <InteractiveTag
              key={slot.num}
              {...(!readOnly && onSelectSlot
                ? { type: "button" as const, onClick: () => onSelectSlot(slot.num) }
                : {})}
              data-testid={`slot-tier-${placement}-${slot.num}`}
              className={cn(
                "rounded-xl border p-3 text-start transition-all relative space-y-1.5",
                !readOnly && onSelectSlot && "cursor-pointer hover:border-primary/60 hover:bg-primary/[0.04]",
                isSelected
                  ? "border-primary bg-primary/[0.07] ring-2 ring-primary/25 shadow-sm"
                  : "border-border/80 bg-background/90",
              )}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-xs font-black text-foreground">
                  {en ? slot.titleEn : slot.titleAr}
                </span>
                {isSelected ? (
                  <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                ) : availabilityKnown ? (
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[9px] font-bold",
                      isOpenToday
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800",
                    )}
                  >
                    {isOpenToday
                      ? en
                        ? "Open"
                        : "متاحة"
                      : en
                        ? "Waitlist"
                        : "قائمة انتظار"}
                  </span>
                ) : null}
              </div>
              <p className="text-[10px] text-muted-foreground">
                {en ? slot.descEn : slot.descAr}
              </p>
              <div dir="ltr" data-no-translate className="pt-1 flex items-baseline gap-1">
                <span className="text-base font-black text-primary tabular-nums">{slot.price}</span>
                <span className="text-[10px] font-bold text-muted-foreground">
                  {en ? "SAR / day" : "SAR / يوم"}
                </span>
              </div>
            </InteractiveTag>
          );
        })}
      </div>

      {!readOnly && estimate.days > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-background/90 border px-3 py-2 text-xs">
          <span className="text-muted-foreground font-semibold flex items-center gap-1.5">
            <Info className="h-3.5 w-3.5 text-primary shrink-0" />
            {en
              ? `Estimated total for Slot #${selectedSlot ?? 1} (${estimate.days} days × ${estimate.dailyPrice} SAR)`
              : `التكلفة التقديرية للخانة #${selectedSlot ?? 1} (${estimate.days} يوم × ${estimate.dailyPrice} SAR)`}
          </span>
          <span dir="ltr" data-no-translate className="font-black text-primary tabular-nums">
            {estimate.total} SAR
          </span>
        </div>
      )}
    </div>
  );
}
