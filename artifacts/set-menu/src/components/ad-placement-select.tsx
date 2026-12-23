import type { AdPlacement } from "@workspace/api-client-react";
import { AD_PLACEMENTS, adPlacementLabel } from "@/lib/ad-placement";
import { useLanguage } from "@/lib/i18n";

export function AdPlacementSelect({ value, onChange }: { value: AdPlacement; onChange: (value: AdPlacement) => void }) {
  const { language, direction } = useLanguage();
  return (
    <label className="block space-y-1.5 text-sm font-semibold" dir={direction}>
      <span>{language === "en" ? "Advertisement type" : "نوع الإعلان"}</span>
      <select data-testid="select-ad-placement" value={value}
        onChange={event => { const next = event.target.value; if (next === "page" || next === "map" || next === "priority") onChange(next); }}
        className="h-10 w-full min-w-0 rounded-xl border bg-background px-3 text-sm font-normal">
        {AD_PLACEMENTS.map(placement => <option key={placement} value={placement}>{adPlacementLabel(placement, language === "en")}</option>)}
      </select>
      {value === "priority" && <p className="text-xs font-normal text-muted-foreground">{language === "en" ? "Up to 5 venues (5 slots) per city and section during the same dates." : "بحد أقصى 5 خانات (5 منشآت) لكل مدينة وقسم خلال الفترة نفسها."}</p>}
      {value === "page" && <p className="text-xs font-normal text-muted-foreground">{language === "en" ? "Up to 8 ads (8 slots) per city and section during the same dates." : "بحد أقصى 8 خانات (8 إعلانات) لكل مدينة وقسم خلال الفترة نفسها."}</p>}
      {value === "map" && <p className="text-xs font-normal text-muted-foreground">{language === "en" ? "Requires accurate venue coordinates before approval." : "يتطلب إضافة إحداثيات صحيحة للمنشأة قبل الاعتماد."}</p>}
    </label>
  );
}
