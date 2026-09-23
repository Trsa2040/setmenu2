import { useContext, useEffect, useMemo, useState } from "react";
import {
  type VisitorCurrencyCountry,
  getGetVisitorCurrencyOptionsQueryKey,
  useGetVisitorCurrencyOptions,
} from "@workspace/api-client-react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n";
import { CurrencyContext, type CurrencyContextValue } from "@/lib/currency-context";

const STORAGE_KEY = "set-menu-currency-country";
const DEFAULT_COUNTRY: VisitorCurrencyCountry = {
  id: 0,
  isoCode: "SA",
  nameAr: "السعودية",
  nameEn: "Saudi Arabia",
  currencyCode: "SAR",
  currencySymbol: "ر.س",
  flagEmoji: "🇸🇦",
  rateFromUsd: 3.75,
};

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const { language } = useLanguage();
  const { data } = useGetVisitorCurrencyOptions({
    query: {
      queryKey: getGetVisitorCurrencyOptionsQueryKey(),
      staleTime: 6 * 60 * 60 * 1000,
      retry: 1,
    },
  });
  const [selectedIsoCode, setSelectedIsoCode] = useState<string | null>(() =>
    localStorage.getItem(STORAGE_KEY),
  );

  useEffect(() => {
    if (!data?.countries.length) return;
    const storedIsAvailable = selectedIsoCode
      ? data.countries.some((country) => country.isoCode === selectedIsoCode)
      : false;
    if (storedIsAvailable) return;
    const detectedIsAvailable = data.countries.some(
      (country) => country.isoCode === data.detectedCountryCode,
    );
    setSelectedIsoCode(detectedIsAvailable ? data.detectedCountryCode : "SA");
  }, [data, selectedIsoCode]);

  const countries = data?.countries ?? [DEFAULT_COUNTRY];
  const country = countries.find((item) => item.isoCode === selectedIsoCode)
    ?? countries.find((item) => item.isoCode === data?.detectedCountryCode)
    ?? DEFAULT_COUNTRY;

  const value = useMemo<CurrencyContextValue>(() => ({
    country,
    countries,
    setCountry: (isoCode) => {
      if (!countries.some((item) => item.isoCode === isoCode)) return;
      localStorage.setItem(STORAGE_KEY, isoCode);
      setSelectedIsoCode(isoCode);
    },
    formatPrice: (usdAmount) => {
      if (!Number.isFinite(usdAmount)) return "—";
      const converted = usdAmount * country.rateFromUsd;
      return new Intl.NumberFormat(language === "ar" ? "ar-SA" : "en-US", {
        style: "currency",
        currency: country.currencyCode,
        currencyDisplay: "symbol",
        minimumFractionDigits: 0,
        maximumFractionDigits: ["KWD", "BHD", "OMR", "JOD"].includes(country.currencyCode) ? 3 : 2,
      }).format(converted);
    },
  }), [countries, country, language]);

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function CurrencySwitcher({ compact = false, className }: { compact?: boolean; className?: string }) {
  const { country, countries, setCountry } = useContext(CurrencyContext)!;
  const { language } = useLanguage();

  return (
    <details className={cn("relative inline-block group", className)}>
      <summary
        className={cn(
          "list-none appearance-none cursor-pointer bg-white border border-gray-200 shadow-sm hover:bg-gray-50 transition-colors flex items-center justify-center rounded-lg [&::-webkit-details-marker]:hidden [&::marker]:hidden",
          compact ? "h-8 w-16 px-1.5 gap-1 shrink-0" : "h-9 w-20 px-2 gap-1.5 shrink-0",
        )}
        aria-label={language === "ar" ? "تغيير العملة" : "Change currency"}
      >
        <span className="text-sm leading-none">{country.flagEmoji}</span>
        <span className="text-[11px] font-black" dir="ltr">{country.currencyCode}</span>
        {!compact && <ChevronDown className="h-3 w-3 text-muted-foreground transition-transform group-open:rotate-180" />}
      </summary>
      <div
        className={cn(
          "absolute top-12 z-[90] w-64 max-h-80 overflow-y-auto rounded-2xl border bg-white p-2 shadow-2xl",
          language === "ar" ? "left-0" : "right-0",
        )}
        dir={language === "ar" ? "rtl" : "ltr"}
      >
        <p className="px-3 py-2 text-xs font-bold text-muted-foreground">
          {language === "ar" ? "اختر العملة" : "Choose currency"}
        </p>
        {countries.map((item) => (
          <button
            key={item.isoCode}
            type="button"
            onClick={(event) => {
              setCountry(item.isoCode);
              event.currentTarget.closest("details")?.removeAttribute("open");
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start hover:bg-muted"
          >
            <span className="text-xl">{item.flagEmoji}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold">
                {language === "ar" ? item.nameAr : item.nameEn}
              </span>
              <span className="block text-xs text-muted-foreground" dir="ltr">
                {item.currencyCode} · {item.currencySymbol}
              </span>
            </span>
            {item.isoCode === country.isoCode && <Check className="h-4 w-4 text-primary" />}
          </button>
        ))}
      </div>
    </details>
  );
}