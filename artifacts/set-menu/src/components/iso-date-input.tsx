import { useEffect, useId, useRef, useState } from "react";
import { CalendarDays } from "lucide-react";
import { ar, enUS } from "react-day-picker/locale";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { useLanguage } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const AR_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/g;

function parseIsoDate(v: string): Date | null {
  const m = ISO_RE.exec(v);
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  const date = new Date(y, mo - 1, d);
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d ? date : null;
}

function toIsoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Normalises any digits to Western and auto-inserts hyphens as YYYY-MM-DD. */
function normalise(raw: string): string {
  const digits = raw
    .replace(AR_DIGITS, (c) => String((c.charCodeAt(0) & 0xf) % 10))
    .replace(/\D/g, "")
    .slice(0, 8);
  if (digits.length <= 4) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
}

/**
 * Locale-independent date field. Always shows YYYY-MM-DD with Western digits, so the
 * browser never injects localized placeholder glyphs. By default emits only "" or a valid in-range date.
 */
export function IsoDateInput({
  value, onChange, min, max, testId, ariaLabel, className, invalid, inlineCalendar, reportDraft,
}: {
  value: string; onChange: (v: string) => void;
  min?: string; max?: string; testId?: string; ariaLabel?: string; className?: string; invalid?: boolean;
  inlineCalendar?: { open: boolean; onOpenChange: (open: boolean) => void };
  reportDraft?: boolean;
}) {
  const { language, direction } = useLanguage();
  const en = language === "en";
  const [text, setText] = useState(value);
  const [open, setOpen] = useState(false);
  const calendarId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const inlineOpen = inlineCalendar?.open ?? false;
  useEffect(() => { setText(value); }, [value]);
  useEffect(() => {
    if (inlineOpen) panelRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [inlineOpen]);

  const minD = min ? parseIsoDate(min) : null;
  const maxD = max ? parseIsoDate(max) : null;
  const check = (v: string): "ok" | "format" | "range" => {
    const d = parseIsoDate(v);
    if (!d) return "format";
    if ((minD && d < minD) || (maxD && d > maxD)) return "range";
    return "ok";
  };
  const status = text === "" ? "ok" : text.length < 10 ? "partial" : check(text);
  const bad = invalid || status === "format" || status === "range";

  const commit = (v: string) => {
    setText(v);
    if (reportDraft || v === "") onChange(v);
    else if (v.length === 10 && check(v) === "ok") onChange(v);
  };

  const selected = parseIsoDate(value) ?? undefined;
  const calendarLabel = en ? "Open calendar" : "فتح التقويم";
  const calendar = (
    <Calendar
      mode="single"
      dir={direction} lang={language} locale={en ? enUS : ar} numerals="latn"
      selected={selected}
      defaultMonth={selected ?? minD ?? undefined}
      disabled={[...(minD ? [{ before: minD }] : []), ...(maxD ? [{ after: maxD }] : [])]}
      onSelect={(d) => {
        if (!d) return;
        commit(toIsoDate(d));
        if (inlineCalendar) {
          inlineCalendar.onOpenChange(false);
          triggerRef.current?.focus({ preventScroll: true });
        } else setOpen(false);
      }}
    />
  );
  const trigger = (
    <button ref={triggerRef} id={testId ? `${testId}-calendar-trigger` : undefined}
      type="button" className="h-full shrink-0 rounded-e-[inherit] border-s px-2.5 text-muted-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
      aria-label={ariaLabel ? `${calendarLabel}: ${ariaLabel}` : calendarLabel}
      data-testid={testId ? `${testId}-calendar` : undefined}
      aria-expanded={inlineCalendar ? inlineOpen : undefined}
      aria-controls={inlineOpen ? calendarId : undefined}
      onClick={inlineCalendar ? () => inlineCalendar.onOpenChange(!inlineOpen) : undefined}
    >
      <CalendarDays className="h-4 w-4" />
    </button>
  );
  return (
    <div className="space-y-1">
      <div className={cn("flex h-10 items-center rounded-xl border-2 bg-background focus-within:ring-2 focus-within:ring-primary/30", bad && "border-destructive/60", className)} dir="ltr">
        <input
          type="text" inputMode="numeric" lang="en" dir="ltr" autoComplete="off" data-no-translate
          placeholder="YYYY-MM-DD" maxLength={10} value={text}
          id={testId} aria-label={ariaLabel} aria-invalid={bad || undefined} data-testid={testId}
          onChange={(e) => commit(normalise(e.target.value))}
          onBlur={() => { if (!reportDraft && status === "partial") setText(value); }}
          className="h-full w-[7.5rem] min-w-0 flex-1 bg-transparent px-3 text-sm font-bold tabular-nums outline-none placeholder:font-medium placeholder:text-muted-foreground/60"
        />
        {inlineCalendar ? trigger : <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>{trigger}</PopoverTrigger>
          <PopoverContent className="w-72 max-w-[calc(100vw-1rem)] overflow-hidden rounded-xl p-0" align="end" sideOffset={8} collisionPadding={8} dir={direction}>
            {calendar}
          </PopoverContent>
        </Popover>}
      </div>
      {status === "format" && <p className="text-[11px] font-bold text-destructive">{en ? "Invalid date. Use YYYY-MM-DD." : "تاريخ غير صالح. استخدم الصيغة YYYY-MM-DD."}</p>}
      {status === "range" && <p className="text-[11px] font-bold text-destructive">{en ? "Date is outside the allowed range." : "التاريخ خارج النطاق المسموح."}</p>}
      {inlineOpen && (
        <div ref={panelRef} id={calendarId} dir={direction} role="region" aria-label={ariaLabel ? `${calendarLabel}: ${ariaLabel}` : calendarLabel}
          data-testid={testId ? `${testId}-calendar-panel` : undefined}
          className="relative z-50 mt-2 w-72 max-w-full overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-lg">
          {calendar}
        </div>
      )}
    </div>
  );
}
