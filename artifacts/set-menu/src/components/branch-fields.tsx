import { useState, type ReactNode } from "react";
import { Check, ChevronsUpDown, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n";

export const CUISINE_OPTIONS = [
  "عالمي",
  "سعودي", "إماراتي", "كويتي", "قطري", "بحريني", "عُماني",
  "سوري", "لبناني", "أردني", "فلسطيني", "عراقي",
  "يمني", "مصري", "مغربي", "تونسي", "جزائري", "ليبي", "سوداني", "موريتاني", "صومالي",
  "تركي", "إيراني", "أفغاني", "هندي", "باكستاني", "بنغلاديشي", "سريلانكي", "نيبالي",
  "آسيوي", "صيني", "ياباني", "كوري", "تايلندي", "فيتنامي",
  "إندونيسي", "ماليزي", "فلبيني", "سنغافوري", "منغولي", "أوزبكي",
  "إيطالي", "فرنسي", "إسباني", "يوناني", "بريطاني", "ألماني", "روسي",
  "برتغالي", "هولندي", "سويسري", "بولندي", "أوكراني", "صربي", "بلجيكي",
  "أمريكي", "مكسيكي", "برازيلي", "أرجنتيني", "كولومبي", "بيروفي", "كاريبي", "كندي",
  "إثيوبي", "نيجيري", "كيني", "جنوب أفريقي", "غاني",
  "أسترالي", "نيوزيلندي",
  "مأكولات بحرية", "مشويات", "بيتزا", "برجر", "ستيك", "سوشي",
  "حلويات", "معجنات", "قهوة مختصة", "فطور", "نباتي", "صحي",
] as const;

export const inputCls = "rounded-xl h-12 border-2 focus-visible:ring-primary";

/** Section wrapper used by the branch create + manage pages. */
export function FormSection({ index, title, description, children, id }: {
  index: string; title: string; description?: string; children: ReactNode; id?: string;
}) {
  const { t } = useLanguage();
  return (
    <section id={id} className="scroll-mt-24 rounded-[1.5rem] border border-border/60 bg-card shadow-sm overflow-hidden">
      <header className="flex items-start gap-3 px-5 md:px-6 py-4 border-b border-border/50 bg-muted/25">
        <span className="font-black text-xs tabular-nums text-primary bg-primary/10 rounded-lg w-8 h-8 flex items-center justify-center shrink-0" dir="ltr">{index}</span>
        <div className="min-w-0">
          <h2 className="font-black text-base md:text-lg leading-tight">{t(title)}</h2>
          {description && <p className="text-xs text-muted-foreground mt-0.5">{t(description)}</p>}
        </div>
      </header>
      <div className="p-5 md:p-6 space-y-5">{children}</div>
    </section>
  );
}

/**
 * Arabic + English side by side on desktop (Arabic on the reading-start side), stacked on phones.
 * When `required`, both languages are mandatory. English input is never machine-translated.
 */
export function BilingualRow({ label, required, hint, ar, en, testId }: {
  label: string; required?: boolean; hint?: ReactNode; ar: ReactNode; en: ReactNode; testId?: string;
}) {
  const { t } = useLanguage();
  return (
    <div className="space-y-2" data-testid={testId}>
      <p className="font-bold text-sm">
        {t(label)} {required && <span className="text-destructive">*</span>}
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-1" dir="rtl" lang="ar" data-no-translate>
          <span className="text-[11px] font-bold text-muted-foreground">العربية</span>
          {ar}
        </div>
        <div className="space-y-1" dir="ltr" lang="en" data-no-translate>
          <span className="text-[11px] font-bold text-muted-foreground flex items-center gap-1.5" data-no-translate translate="no">
            English {required ? <span className="text-destructive">*</span> : <span className="font-normal opacity-70">(optional)</span>}
          </span>
          {en}
        </div>
      </div>
      {hint && <div className="text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );
}

export function CuisinePicker({ value, onChange, invalid }: { value: string; onChange: (v: string) => void; invalid?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          data-testid="select-cuisine"
          className={cn(
            "w-full flex items-center justify-between rounded-xl h-12 px-3 border-2 text-sm bg-background focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none",
            invalid && "border-red-500 bg-red-50",
          )}
        >
          <span className={cn(!value && "text-muted-foreground")}>{value || "اختر نوع المطبخ / التخصص"}</span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
        <Command>
          <CommandInput placeholder="ابحث عن نوع المطبخ..." />
          <CommandList>
            <CommandEmpty>لا توجد نتائج</CommandEmpty>
            <CommandGroup>
              {CUISINE_OPTIONS.map((c) => (
                <CommandItem key={c} value={c} onSelect={(v) => { onChange(v); setOpen(false); }}>
                  <Check className={cn("h-4 w-4", value === c ? "opacity-100" : "opacity-0")} />
                  {c}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}


/** English cuisine labels, index-aligned one-to-one with CUISINE_OPTIONS. */
export const CUISINE_OPTIONS_EN = ["International", "Saudi", "Emirati", "Kuwaiti", "Qatari", "Bahraini", "Omani", "Syrian", "Lebanese", "Jordanian", "Palestinian", "Iraqi", "Yemeni", "Egyptian", "Moroccan", "Tunisian", "Algerian", "Libyan", "Sudanese", "Mauritanian", "Somali", "Turkish", "Iranian", "Afghan", "Indian", "Pakistani", "Bangladeshi", "Sri Lankan", "Nepali", "Asian", "Chinese", "Japanese", "Korean", "Thai", "Vietnamese", "Indonesian", "Malaysian", "Filipino", "Singaporean", "Mongolian", "Uzbek", "Italian", "French", "Spanish", "Greek", "British", "German", "Russian", "Portuguese", "Dutch", "Swiss", "Polish", "Ukrainian", "Serbian", "Belgian", "American", "Mexican", "Brazilian", "Argentine", "Colombian", "Peruvian", "Caribbean", "Canadian", "Ethiopian", "Nigerian", "Kenyan", "South African", "Ghanaian", "Australian", "New Zealand", "Seafood", "Grills", "Pizza", "Burgers", "Steak", "Sushi", "Desserts", "Pastries", "Specialty Coffee", "Breakfast", "Vegetarian", "Healthy"] as const;

/** English counterpart of an Arabic cuisine option (used only as a suggestion, never auto-applied). */
export function cuisineEnFor(ar: string): string | undefined {
  const i = (CUISINE_OPTIONS as readonly string[]).indexOf(ar);
  return i >= 0 ? CUISINE_OPTIONS_EN[i] : undefined;
}

/** English cuisine select. Optional; supports clearing and keeps legacy custom values visible. */
export function CuisineEnPicker({ value, onChange, testId = "select-cuisine-en" }: { value: string; onChange: (v: string) => void; testId?: string }) {
  const [open, setOpen] = useState(false);
  const isLegacy = !!value && !(CUISINE_OPTIONS_EN as readonly string[]).includes(value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div className="relative" dir="ltr" data-no-translate translate="no">
        <PopoverTrigger asChild>
          <button
            type="button" role="combobox" aria-expanded={open} data-testid={testId}
            className="w-full flex items-center justify-between rounded-xl h-12 pl-3 pr-3 border-2 text-sm bg-background text-left focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
          >
            <span className={cn("truncate", !value && "text-muted-foreground")}>{value || "Select cuisine (optional)"}</span>
            <ChevronsUpDown className={cn("h-4 w-4 shrink-0 opacity-50", value && "mr-7")} />
          </button>
        </PopoverTrigger>
        {value && (
          <button type="button" aria-label="Clear English cuisine" data-testid={`${testId}-clear`}
            onClick={() => onChange("")}
            className="absolute right-9 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start" dir="ltr" data-no-translate translate="no">
        <Command>
          <CommandInput placeholder="Search cuisine..." />
          <CommandList>
            <CommandEmpty>No results</CommandEmpty>
            {isLegacy && (
              <CommandGroup heading="Current value">
                <CommandItem value={`legacy ${value}`} onSelect={() => setOpen(false)}>
                  <Check className="h-4 w-4 opacity-100" />{value}
                </CommandItem>
              </CommandGroup>
            )}
            <CommandGroup>
              {CUISINE_OPTIONS_EN.map((c) => (
                <CommandItem key={c} value={c} onSelect={() => { onChange(c); setOpen(false); }}>
                  <Check className={cn("h-4 w-4", value === c ? "opacity-100" : "opacity-0")} />
                  {c}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export const PHONE_RE = /^(05\d{8}|\+9665\d{8})$/;
export const MAPS_RE = /^https:\/\/(maps\.google\.com|goo\.gl\/maps|maps\.app\.goo\.gl)/;
