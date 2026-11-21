import { useState } from "react";
import { IsoDateInput } from "@/components/iso-date-input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n";
import type { AdDateRange } from "@/lib/ad-schedule";

export function AdRenewalDates({ range, today, id, onChange }: {
  range: AdDateRange; today: string; id: string; onChange: (next: AdDateRange) => void;
}) {
  const { language } = useLanguage();
  const [calendar, setCalendar] = useState<"start" | "end" | null>(null);
  const en = language === "en";
  const startLabel = en ? "New start date" : "تاريخ البداية الجديد";
  const endLabel = en ? "New end date" : "تاريخ النهاية الجديد";
  return (
    <div className="space-y-2 rounded-xl border border-amber-200/60 bg-amber-50/40 p-3">
      <p className="text-xs text-muted-foreground">
        {en ? "Save a new date range to send this expired ad back for review." : "احفظ تاريخ بداية ونهاية جديدين لإعادة إرسال هذا الإعلان المنتهي للمراجعة."}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor={`${id}-start`} className="text-xs font-bold">{startLabel}</Label>
          <IsoDateInput testId={`${id}-start`} ariaLabel={startLabel} min={today} max={range.endDate || undefined}
            value={range.startDate} onChange={(startDate) => onChange({ ...range, startDate })} reportDraft
            inlineCalendar={{ open: calendar === "start", onOpenChange: (open) => setCalendar(open ? "start" : null) }} />
        </div>
        <div>
          <Label htmlFor={`${id}-end`} className="text-xs font-bold">{endLabel}</Label>
          <IsoDateInput testId={`${id}-end`} ariaLabel={endLabel} min={range.startDate || today}
            value={range.endDate} onChange={(endDate) => onChange({ ...range, endDate })} reportDraft
            inlineCalendar={{ open: calendar === "end", onOpenChange: (open) => setCalendar(open ? "end" : null) }} />
        </div>
      </div>
    </div>
  );
}
