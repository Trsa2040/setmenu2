import { useState } from "react";
import { Link } from "wouter";
import { Menu, X, Heart, LifeBuoy, Globe, Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { useFavorites } from "@/hooks/use-favorites";
import { LanguageToggle, useLanguage } from "@/lib/i18n";
import { CurrencySwitcher } from "@/lib/currency";

interface CountryItem {
  id: number;
  nameAr: string;
  nameEn: string;
}

interface MobileVisitorMenuProps {
  showCountries: boolean;
  visibleCountries: CountryItem[];
  countryId: number | undefined;
  selectedCountryLabel: string;
  onSelectCountry: (id: number | undefined) => void;
  onOpenChange?: (open: boolean) => void;
}

export function MobileVisitorMenu({
  showCountries,
  visibleCountries,
  countryId,
  selectedCountryLabel,
  onSelectCountry,
  onOpenChange,
}: MobileVisitorMenuProps) {
  const [open, setOpen] = useState(false);
  const [countriesExpanded, setCountriesExpanded] = useState(false);
  const { favorites } = useFavorites();
  const { language, direction, t } = useLanguage();
  const favCount = favorites?.length ?? 0;

  const toggleOpen = (next: boolean) => {
    setOpen(next);
    if (!next) setCountriesExpanded(false);
    onOpenChange?.(next);
  };

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        data-testid="button-mobile-visitor-menu"
        data-has-countries={String(showCountries)}
        aria-label={language === "en" ? "Menu" : "القائمة"}
        aria-expanded={open}
        onClick={() => toggleOpen(!open)}
        className={cn(
          "relative flex h-7 w-7 items-center justify-center rounded-full border shadow-sm backdrop-blur-sm transition-colors",
          open
            ? "border-primary/40 bg-primary/10 text-primary"
            : "border-gray-200/80 bg-white/95 text-foreground hover:border-primary/35 hover:text-primary",
        )}
      >
        {open ? <X className="h-3.5 w-3.5" /> : <Menu className="h-3.5 w-3.5" />}
        {!open && favCount > 0 && (
          <span className="absolute -top-0.5 -left-0.5 h-2 w-2 rounded-full bg-primary ring-2 ring-white" />
        )}
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40"
            aria-hidden="true"
            onClick={() => toggleOpen(false)}
          />
          <div
            data-testid="mobile-visitor-menu-popover"
            dir={direction}
            className="absolute top-full right-0 z-50 mt-1.5 w-60 rounded-2xl border border-gray-100 bg-white p-2 shadow-xl"
          >
            <Link
              href="/favorites"
              onClick={() => toggleOpen(false)}
              className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs font-bold text-foreground transition-colors hover:bg-gray-50"
            >
              <span className="flex items-center gap-2.5">
                <Heart className="h-4 w-4 text-primary" />
                <span>{t("المفضلة")}</span>
              </span>
              {favCount > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary/15 px-1.5 text-[10px] font-black text-primary">
                  {favCount > 9 ? "9+" : favCount}
                </span>
              )}
            </Link>

            <Link
              href="/contact"
              onClick={() => toggleOpen(false)}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-foreground transition-colors hover:bg-gray-50"
            >
              <LifeBuoy className="h-4 w-4 text-primary" />
              <span>{t("اتصل بنا")}</span>
            </Link>

            <div className="my-1.5 h-px bg-gray-100" />

            <div className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-bold text-foreground">
              <span className="flex items-center gap-2.5">
                <Globe className="h-4 w-4 text-gray-500" />
                <span>{language === "en" ? "Language" : "اللغة"}</span>
              </span>
              <LanguageToggle
                compact
                className="h-7 rounded-lg border border-gray-200 bg-gray-50 px-2.5 text-xs font-extrabold text-foreground hover:border-primary/40 hover:bg-primary/5"
              />
            </div>

            {showCountries && (
              <div className="mt-0.5">
                <button
                  type="button"
                  data-testid="button-country-select-mobile"
                  onClick={() => setCountriesExpanded(!countriesExpanded)}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-bold text-foreground transition-colors hover:bg-gray-50"
                >
                  <span>{language === "en" ? "Country" : "الدولة"}</span>
                  <span className="flex items-center gap-1 text-[11px] font-extrabold text-primary">
                    <span className="max-w-[100px] truncate">{selectedCountryLabel}</span>
                    <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", countriesExpanded && "rotate-180")} />
                  </span>
                </button>
                {countriesExpanded && (
                  <div className="mt-1 max-h-44 overflow-y-auto rounded-xl border border-gray-100 bg-gray-50/70 p-1">
                    <button
                      type="button"
                      onClick={() => { onSelectCountry(undefined); toggleOpen(false); }}
                      className={cn(
                        "flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-bold transition-colors hover:bg-white",
                        countryId === undefined && "bg-primary/10 text-primary",
                      )}
                    >
                      <span>{language === "en" ? "All countries" : "كل الدول"}</span>
                      {countryId === undefined && <Check className="h-3.5 w-3.5" />}
                    </button>
                    {visibleCountries.map((country) => (
                      <button
                        type="button"
                        key={country.id}
                        onClick={() => { onSelectCountry(country.id); toggleOpen(false); }}
                        className={cn(
                          "flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-bold transition-colors hover:bg-white",
                          countryId === country.id && "bg-primary/10 text-primary",
                        )}
                      >
                        <span>{language === "en" ? country.nameEn : country.nameAr}</span>
                        {countryId === country.id && <Check className="h-3.5 w-3.5" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <CurrencySwitcher
              compact
              className="mt-0.5 block w-full [&>summary]:flex [&>summary]:w-full [&>summary]:h-9 [&>summary]:items-center [&>summary]:justify-between [&>summary]:rounded-xl [&>summary]:px-3 [&>summary]:text-xs [&>summary]:font-bold [&>summary]:text-foreground [&>summary]:hover:bg-gray-50 [&>div]:top-10 [&>div]:left-0 [&>div]:right-0 [&>div]:w-full"
            />
          </div>
        </>
      )}
    </div>
  );
}
