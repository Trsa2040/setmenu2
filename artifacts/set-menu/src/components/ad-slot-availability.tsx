import { useQuery } from "@tanstack/react-query";
import { CalendarDays, CheckCircle2, Clock, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

export type DayState = "AVAILABLE" | "LIMITED" | "FULL";

export interface DayAvailability {
  date: string;
  maxSlots: number;
  bookedCount: number;
  availableCount: number;
  openSlots: number[];
  waitlistCount: number;
  state: DayState;
}

export interface AvailabilityResponse {
  placementType: "FIRST_APPEARANCE" | "PAGE";
  placementKey: string;
  canBookFullRange: boolean;
  days: DayAvailability[];
  suggestedSlots: number[];
}

export interface AdSlotSummary {
  todaySlot: number | null;
  nextSlot: number | null;
  confirmedDays: number;
  waitlistedDays: number;
  bookingStatus: "CONFIRMED" | "WAITLISTED" | "MIXED" | null;
}

interface AdSlotAvailabilityProps {
  placement: "page" | "map" | "priority";
  cityId: number | string | null | undefined;
  kind: "restaurant" | "cafe" | string | null | undefined;
  fromDate?: string;
  en?: boolean;
  className?: string;
}

export function AdSlotAvailability({
  placement,
  cityId,
  kind,
  fromDate,
  en = false,
  className,
}: AdSlotAvailabilityProps) {
  const numericCityId = Number(cityId);
  const validPlacement = placement === "priority" || placement === "page";
  const validKind = kind === "restaurant" || kind === "cafe";
  const enabled = validPlacement && Number.isInteger(numericCityId) && numericCityId > 0 && validKind;

  const { data, isLoading, isError } = useQuery<AvailabilityResponse>({
    queryKey: ["ad-slot-availability", placement, numericCityId, kind, fromDate || "today"],
    enabled,
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      const params = new URLSearchParams({
        placement,
        cityId: String(numericCityId),
        kind: String(kind),
      });
      if (fromDate && /^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
        params.set("fromDate", fromDate);
      }
      const base = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
      const res = await fetch(`${base}/api/ad-slots/availability?${params.toString()}`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to load slot availability");
      return (await res.json()) as AvailabilityResponse;
    },
  });

  if (!validPlacement) return null;

  if (!enabled) {
    return (
      <div
        data-testid="ad-slot-availability-hint"
        className={cn(
          "rounded-2xl border border-dashed border-muted-foreground/30 bg-muted/20 px-4 py-3 text-xs text-muted-foreground",
          className,
        )}
      >
        {en
          ? "Select the venue / city and section to preview 5-day slot availability."
          : "اختر المنشأة (المدينة والقسم) لمعاينة إتاحة الخانات للأيام الخمسة القادمة."}
      </div>
    );
  }

  if (isLoading) {
    return (
      <div
        data-testid="ad-slot-availability-loading"
        className={cn("rounded-2xl border bg-muted/20 p-4 space-y-2 animate-pulse", className)}
      >
        <div className="h-4 w-48 rounded bg-muted" />
        <div className="grid grid-cols-5 gap-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-16 rounded-xl bg-muted" />
          ))}
        </div>
      </div>
    );
  }

  if (isError || !data) return null;

  const firstDay = data.days[0];
  const maxSlots = firstDay?.maxSlots ?? (data.placementType === "FIRST_APPEARANCE" ? 5 : 8);
  const expectedSlot = firstDay?.openSlots[0] ?? data.suggestedSlots[0] ?? null;
  const placementTitle =
    data.placementType === "FIRST_APPEARANCE"
      ? en
        ? `First Appearance (${maxSlots} slots)`
        : `الظهور الأول (${maxSlots} خانات)`
      : en
        ? `Page Ad (${maxSlots} slots)`
        : `إعلان الصفحة (${maxSlots} خانات)`;

  return (
    <div
      data-testid="ad-slot-availability"
      className={cn(
        "rounded-2xl border border-primary/20 bg-primary/[0.03] p-4 space-y-3",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-primary shrink-0" />
          <p className="text-xs sm:text-sm font-black text-foreground">
            {en
              ? `5-Day Slot Availability — ${placementTitle}`
              : `إتاحة الخانات لـ 5 أيام قادمة — ${placementTitle}`}
          </p>
        </div>
        {expectedSlot !== null ? (
          <span
            data-testid="ad-slot-expected-badge"
            className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-[11px] font-black"
          >
            <CheckCircle2 className="h-3 w-3" />
            {en ? `Expected slot: #${expectedSlot}` : `الموقع المتوقع: الخانة #${expectedSlot}`}
          </span>
        ) : (
          <span
            data-testid="ad-slot-waitlist-badge"
            className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-[11px] font-black"
          >
            <Clock className="h-3 w-3" />
            {en ? "Auto-waitlist when full" : "قائمة انتظار تلقائية عند الاكتمال"}
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {data.days.map((day) => {
          const stateMeta =
            day.state === "AVAILABLE"
              ? {
                  label: en ? "Available" : "متاح بالكامل",
                  cls: "border-emerald-200 bg-emerald-50/70 text-emerald-800",
                  pill: "bg-emerald-100 text-emerald-800",
                }
              : day.state === "LIMITED"
                ? {
                    label: en ? "Limited" : "متاح جزئياً",
                    cls: "border-amber-200 bg-amber-50/70 text-amber-900",
                    pill: "bg-amber-100 text-amber-900",
                  }
                : {
                    label: en ? "Full" : "مكتمل",
                    cls: "border-rose-200 bg-rose-50/70 text-rose-800",
                    pill: "bg-rose-100 text-rose-800",
                  };

          return (
            <div
              key={day.date}
              data-testid={`ad-slot-day-${day.date}`}
              className={cn("rounded-xl border p-2.5 space-y-1.5 text-center", stateMeta.cls)}
            >
              <p dir="ltr" data-no-translate className="text-[11px] font-black tabular-nums">
                {day.date}
              </p>
              <span className={cn("inline-block rounded-full px-2 py-0.5 text-[10px] font-bold", stateMeta.pill)}>
                {stateMeta.label}
              </span>
              {day.openSlots.length > 0 ? (
                <p className="text-[10px] font-semibold opacity-90 leading-snug">
                  {en
                    ? `Open (${day.availableCount}/${day.maxSlots}): ${day.openSlots.map((s) => `#${s}`).join(", ")}`
                    : `الشاغر (${day.availableCount}/${day.maxSlots}): ${day.openSlots.map((s) => `#${s}`).join("، ")}`}
                </p>
              ) : (
                <p className="text-[10px] font-semibold opacity-90">
                  {en
                    ? `Waitlist: ${day.waitlistCount}`
                    : `قائمة الانتظار: ${day.waitlistCount}`}
                </p>
              )}
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-muted-foreground flex items-start gap-1.5 leading-relaxed">
        {data.canBookFullRange ? (
          <>
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              {en
                ? `All 5 days have open slots. Upon approval, the system automatically assigns the requested or lowest available slot (1–${maxSlots}) sequentially.`
                : `جميع الأيام الخمسة تحتوي على خانات شاغرة. عند الاعتماد يُسند النظام تلقائياً الخانة المطلوبة أو أقل خانة شاغرة (1 إلى ${maxSlots}) بدون أي تعارض.`}
            </span>
          </>
        ) : (
          <>
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
            <span>
              {en
                ? `Some days are full (${maxSlots}/${maxSlots}). Full days are placed on the waitlist automatically and promoted in order as soon as a slot opens.`
                : `بعض الأيام مكتملة (${maxSlots}/${maxSlots}). تُضاف الأيام المكتملة تلقائياً إلى قائمة الانتظار وتُرقّى بالترتيب فور شغور أو إلغاء أي إعلان.`}
            </span>
          </>
        )}
      </p>
    </div>
  );
}

export function AdSlotBadge({
  summary,
  placement,
  en = false,
}: {
  summary?: AdSlotSummary | null;
  placement?: string | null;
  en?: boolean;
}) {
  if (!summary || !summary.bookingStatus || placement === "map") return null;

  const slot = summary.todaySlot ?? summary.nextSlot;
  if (summary.bookingStatus === "WAITLISTED") {
    return (
      <span
        data-no-translate
        className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[10px] font-black whitespace-nowrap"
      >
        <Clock className="h-2.5 w-2.5" />
        {en
          ? `Waitlist (${summary.waitlistedDays}d)`
          : `قائمة انتظار (${summary.waitlistedDays} يوم)`}
      </span>
    );
  }

  if (summary.bookingStatus === "MIXED" && slot !== null) {
    return (
      <span
        data-no-translate
        className="inline-flex items-center gap-1 rounded-full bg-sky-100 text-sky-800 px-2 py-0.5 text-[10px] font-black whitespace-nowrap"
      >
        {en
          ? `Slot #${slot} + Waitlist (${summary.waitlistedDays}d)`
          : `الخانة #${slot} + انتظار (${summary.waitlistedDays} يوم)`}
      </span>
    );
  }

  if (slot !== null) {
    return (
      <span
        data-no-translate
        className="inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary px-2 py-0.5 text-[10px] font-black whitespace-nowrap"
      >
        {en ? `Slot #${slot}` : `الخانة #${slot}`}
      </span>
    );
  }

  return null;
}
