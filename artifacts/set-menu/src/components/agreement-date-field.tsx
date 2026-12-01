import { IsoDateInput } from "@/components/iso-date-input";
import { useLanguage } from "@/lib/i18n";

/** Explicit date/time text avoids browser-locale placeholders and clipped native date segments. */
export function AgreementDateField({
  value, onChange, withTime = false,
}: {
  value: string; onChange: (value: string) => void; withTime?: boolean;
}) {
  const { language } = useLanguage();
  const en = language === "en";
  const [date = "", time = ""] = value.split("T");
  const label = withTime ? (en ? "Signing date" : "تاريخ التوقيع") : (en ? "Start date" : "تاريخ البداية");
  return (
    <div className="min-w-0 space-y-1.5" data-no-translate translate="no">
      <p className="text-xs font-bold text-muted-foreground">{label}{!withTime && <span className="text-destructive mx-1">*</span>}</p>
      <div className="flex min-w-0 flex-wrap items-start gap-2" dir="ltr">
        <div className="min-w-[150px] flex-1">
          <IsoDateInput value={date} reportDraft
            onChange={next => onChange(withTime && next ? `${next}T${time || "00:00"}` : next)}
            ariaLabel={label} testId={withTime ? "input-agreement-signing-date" : "input-agreement-start-date"}
            className="border font-mono text-sm"
          />
        </div>
        {withTime && (
          <input type="text" inputMode="numeric" lang="en" dir="ltr" autoComplete="off"
            data-no-translate translate="no" data-testid="input-agreement-signing-time"
            aria-label={en ? "Signing time (24-hour)" : "وقت التوقيع (24 ساعة)"}
            title={en ? "24-hour time: HH:mm" : "وقت بنظام 24 ساعة: HH:mm"}
            placeholder="HH:mm" maxLength={5} value={time} disabled={!date}
            onChange={event => {
              const digits = event.target.value.replace(/[٠-٩۰-۹]/g, char => String((char.charCodeAt(0) & 15) % 10)).replace(/\D/g, "").slice(0, 4);
              const next = digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
              onChange(`${date}T${next}`);
            }}
            className="h-10 w-[84px] shrink-0 rounded-xl border bg-background px-2 text-center font-mono text-sm tabular-nums outline-none focus:ring-2 focus:ring-primary disabled:opacity-50"
          />
        )}
      </div>
    </div>
  );
}
