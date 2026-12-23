import { CheckCircle2, Info, MapPin, Megaphone, Sparkles, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { computeEstimatedAdPrice, getSlotDailyPrice, PAGE_MAX_SLOTS, PRIORITY_MAX_SLOTS, useAdPricing } from "@/lib/ad-pricing";

interface AdSlotPricingGuideProps {
  placement: "priority" | "page" | "map";
  selectedSlot?: number | null;
  onSelectSlot?: (slot: number) => void;
  startDate?: string;
  endDate?: string;
  openSlotsToday?: number[];
  en?: boolean;
  readOnly?: boolean;
  className?: string;
}

const PRIORITY_DESCRIPTIONS: ReadonlyArray<{ ar: string; en: string }> = [
  { ar: "الصدارة الأولى في القائمة", en: "1st top spot in listing" },
  { ar: "المرتبة الثانية في القائمة", en: "2nd top spot in listing" },
  { ar: "المرتبة الثالثة في القائمة", en: "3rd top spot in listing" },
  { ar: "المرتبة الرابعة في القائمة", en: "4th top spot in listing" },
  { ar: "المرتبة الخامسة في القائمة", en: "5th top spot in listing" },
];

const PAGE_DESCRIPTIONS: ReadonlyArray<{ ar: string; en: string }> = [
  { ar: "البانر الأول في الصفحة", en: "1st banner on page" },
  { ar: "البانر الثاني في الصفحة", en: "2nd banner on page" },
  { ar: "البانر الثالث في الصفحة", en: "3rd banner on page" },
  { ar: "البانر الرابع في الصفحة", en: "4th banner on page" },
  { ar: "البانر الخامس في الصفحة", en: "5th banner on page" },
  { ar: "البانر السادس في الصفحة", en: "6th banner on page" },
  { ar: "البانر السابع في الصفحة", en: "7th banner on page" },
  { ar: "البانر الثامن في الصفحة", en: "8th banner on page" },
];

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
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="h-16 rounded-xl bg-muted" />
          <div className="h-16 rounded-xl bg-muted" />
          <div className="h-16 rounded-xl bg-muted" />
          <div className="h-16 rounded-xl bg-muted" />
        </div>
      </div>
    );
  }

  const maxSlots = placement === "priority" ? PRIORITY_MAX_SLOTS : placement === "page" ? PAGE_MAX_SLOTS : 0;
  const effectiveSlot =
    placement === "map"
      ? null
      : selectedSlot && selectedSlot >= 1 && selectedSlot <= maxSlots
        ? selectedSlot
        : 1;

  const estimate = computeEstimatedAdPrice(pricing, placement, startDate, endDate, effectiveSlot);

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
  const descriptions = isPriority ? PRIORITY_DESCRIPTIONS : PAGE_DESCRIPTIONS;

  const slots = Array.from({ length: maxSlots }, (_, idx) => {
    const num = idx + 1;
    return {
      num,
      titleAr: `الخانة #${num}`,
      titleEn: `Slot #${num}`,
      descAr: descriptions[idx]?.ar ?? `المرتبة #${num}`,
      descEn: descriptions[idx]?.en ?? `Position #${num}`,
      price: getSlotDailyPrice(pricing, placement, num),
    };
  });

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
                  ? `First Appearance — ${PRIORITY_MAX_SLOTS} Slots & Pricing`
                  : `تفاصيل وأسعار خانات الظهور الأول (${PRIORITY_MAX_SLOTS} خانات)`
                : en
                  ? `Page Ad — ${PAGE_MAX_SLOTS} Slots & Pricing`
                  : `تفاصيل وأسعار خانات إعلان الصفحة (${PAGE_MAX_SLOTS} خانات)`}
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

      <div
        className={cn(
          "grid gap-2",
          isPriority ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5" : "grid-cols-2 sm:grid-cols-4",
        )}
      >
        {slots.map((slot) => {
          const isSelected = !readOnly && effectiveSlot === slot.num;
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
                "rounded-xl border p-2.5 text-start transition-all relative space-y-1",
                !readOnly && onSelectSlot && "cursor-pointer hover:border-primary/60 hover:bg-primary/[0.04]",
                isSelected
                  ? "border-primary bg-primary/[0.07] ring-2 ring-primary/25 shadow-sm"
                  : "border-border/80 bg-background/90",
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-black text-foreground">
                  {en ? slot.titleEn : slot.titleAr}
                </span>
                {isSelected ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-primary shrink-0" />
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
                        : "انتظار"}
                  </span>
                ) : null}
              </div>
              <p className="text-[10px] text-muted-foreground leading-snug">
                {en ? slot.descEn : slot.descAr}
              </p>
              <div dir="ltr" data-no-translate className="pt-0.5 flex items-baseline gap-1">
                <span className="text-sm font-black text-primary tabular-nums">{slot.price}</span>
                <span className="text-[10px] font-bold text-muted-foreground">
                  {en ? "SAR/d" : "SAR / يوم"}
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
              ? `Estimated total for Slot #${effectiveSlot ?? 1} (${estimate.days} days × ${estimate.dailyPrice} SAR)`
              : `التكلفة التقديرية للخانة #${effectiveSlot ?? 1} (${estimate.days} يوم × ${estimate.dailyPrice} SAR)`}
          </span>
          <span dir="ltr" data-no-translate className="font-black text-primary tabular-nums">
            {estimate.total} SAR
          </span>
        </div>
      )}
    </div>
  );
}
