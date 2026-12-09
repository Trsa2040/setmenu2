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
import { convertPriceInput, formatCurrencyPrice } from "@/lib/price-currency";
import { trackEvent } from "@/lib/analytics";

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
      staleTime: 15_000,
      refetchOnMount: "always",
      refetchOnWindowFocus: true,
      refetchInterval: 30_000,
      retry: 1,
    },
  });
  const [selectedIsoCode, setSelectedIsoCode] = useState<string | null>(() =>
    localStorage.getItem(STORAGE_KEY),
  );

  useEffect(() => {
    if (!data?.countries.length) return;
    const storedIsAvailable = selectedIsoCode
      ? data.countries.some((country) => country.isoCode === selectedIsoCode && (!data.availableCurrencyCodes || data.availableCurrencyCodes.includes(country.currencyCode)))
      : false;
    if (storedIsAvailable) return;
    const detectedIsAvailable = data.countries.some(
      (country) => country.isoCode === data.detectedCountryCode && (!data.availableCurrencyCodes || data.availableCurrencyCodes.includes(country.currencyCode)),
    );
    setSelectedIsoCode(detectedIsAvailable ? data.detectedCountryCode : "SA");
  }, [data, selectedIsoCode]);

  const countries = data?.countries ?? [DEFAULT_COUNTRY];
  const availableCurrencyCodes = data?.availableCurrencyCodes;
  const available = (item: VisitorCurrencyCountry) => !availableCurrencyCodes || availableCurrencyCodes.includes(item.currencyCode);
  const defaultCountry = countries.find(item => item.currencyCode === "SAR") ?? DEFAULT_COUNTRY;
  const selectorVisible = (data?.selectorVisible ?? false) && (!availableCurrencyCodes || availableCurrencyCodes.length > 0);
  const country = !selectorVisible ? defaultCountry
    : countries.find((item) => item.isoCode === selectedIsoCode && available(item))
      ?? countries.find((item) => item.isoCode === data?.detectedCountryCode && available(item))
      ?? defaultCountry;

  const value = useMemo<CurrencyContextValue>(() => ({
    country,
    countries,
    selectorVisible,
    availableCurrencyCodes,
    setCountry: (isoCode) => {
      const target = countries.find((item) => item.isoCode === isoCode);
      if (!target) return;
      trackEvent("currency_switched", { currency: target.currencyCode, country_iso: target.isoCode });
      localStorage.setItem(STORAGE_KEY, isoCode);
      setSelectedIsoCode(isoCode);
    },
    formatPrice: (amount, sourceCurrency = "USD") => {
      const sourceRate = sourceCurrency === "USD" ? 1 : countries.find((c) => c.currencyCode === sourceCurrency)?.rateFromUsd;
      // Never reinterpret an unavailable source currency as USD.
      if (!sourceRate) return formatCurrencyPrice(amount, 1, sourceCurrency, language);
      return formatCurrencyPrice(amount, country.rateFromUsd / sourceRate, country.currencyCode, language);
    },
    displayPrice: (amount, sourceCurrency) => {
      if (sourceCurrency === country.currencyCode) return amount;
      const sourceRate = sourceCurrency === "USD" ? 1 : countries.find((c) => c.currencyCode === sourceCurrency)?.rateFromUsd;
      return sourceRate ? convertPriceInput(amount, sourceRate, country.rateFromUsd, country.currencyCode) : "";
    },
  }), [countries, country, language, selectorVisible, availableCurrencyCodes]);

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function CurrencySwitcher({ compact = false, className }: { compact?: boolean; className?: string }) {
  const { country, countries, setCountry, selectorVisible = true, availableCurrencyCodes } = useContext(CurrencyContext)!;
  const { language } = useLanguage();
  if (!selectorVisible) return null;

  return (
    <details className={cn("relative inline-block group", className)}>
      <summary
        data-testid="button-visitor-currency"
        className={cn(
          "list-none appearance-none cursor-pointer bg-transparent border-0 shadow-none hover:text-primary transition-colors flex items-center justify-center rounded-lg [&::-webkit-details-marker]:hidden [&::marker]:hidden",
          compact ? "h-8 px-1.5 gap-1 text-sm font-black shrink-0" : "h-9 px-2 gap-1.5 text-sm font-black shrink-0",
        )}
        aria-label={language === "ar" ? "تغيير العملة" : "Change currency"}
      >
        <span dir="ltr">{country.currencyCode}</span>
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
        {countries.filter(item => !availableCurrencyCodes || availableCurrencyCodes.includes(item.currencyCode)).map((item) => (
          <button
            data-testid={`button-visitor-currency-${item.currencyCode}`}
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
                {item.currencyCode}
              </span>
            </span>
            {item.isoCode === country.isoCode && <Check className="h-4 w-4 text-primary" />}
          </button>
        ))}
      </div>
    </details>
  );
}