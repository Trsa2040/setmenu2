import { useState, type ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { CurrencySwitcher } from "@/lib/currency";
import { useCurrency } from "@/lib/currency-context";
import { useLanguage } from "@/lib/i18n";
import { numericInputValue } from "@/lib/locale-format";
import { parsePriceInput } from "@/lib/price-currency";

type Props = Omit<ComponentProps<typeof Input>, "value" | "onChange" | "type"> & {
  value: string;
  currencyCode: string;
  onValueChange: (value: string, currencyCode: string) => void;
};

/** Display conversion is separate from storage: edits retain the entered amount + selected code. */
export function CurrencyPriceInput({ value, currencyCode, onValueChange, className, ...props }: Props) {
  const { country, displayPrice } = useCurrency();
  const { language } = useLanguage();
  const { currencyCode: code, currencySymbol: symbol, rateFromUsd: rate } = country;
  const [draft, setDraft] = useState<{ value: string; code: string; text: string } | null>(null);
  const text = draft?.value === value && draft.code === code && currencyCode === code
    ? draft.text
    : displayPrice(value, currencyCode);
  return (
    <div className="flex min-w-0 items-center gap-2" dir="ltr" data-no-translate>
      <Input
        {...props}
        type="text" inputMode="decimal" lang="en" dir="ltr"
        aria-label={props["aria-label"] ?? (language === "ar" ? `السعر (${code})` : `Price (${code})`)}
        className={className}
        value={text}
        disabled={props.disabled || !Number.isFinite(rate) || rate <= 0}
        onBlur={(event) => {
          setDraft(null);
          props.onBlur?.(event);
        }}
        onChange={(event) => {
          const raw = numericInputValue(event.target.value);
          const amount = parsePriceInput(raw);
          if (amount === null) return;
          setDraft({ value: amount, code, text: raw });
          onValueChange(amount, code);
        }}
      />
      <span
        className="shrink-0 inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-muted/60 px-2 py-1 text-[11px] font-black leading-none text-muted-foreground"
        title={code} data-testid="badge-price-currency"
        aria-label={language === "ar" ? `العملة: ${code}` : `Currency: ${code}`}
      >
        {symbol && symbol !== code && (language === "ar" || !/[\u0600-\u06ff]/.test(symbol)) && <span aria-hidden>{symbol}</span>}
        <span lang="en">{code}</span>
      </span>
    </div>
  );
}

export function PricingCurrencyControl() {
  const { language } = useLanguage();
  return (
    <div dir="ltr" className="flex w-full items-center justify-start gap-2" data-testid="pricing-currency-control">
      <span className="text-xs text-muted-foreground" data-no-translate title={language === "ar"
        ? "يُحفظ السعر بالعملة المختارة دون تحويل إلى الدولار. تغيير عملة العرض لا يغيّر الأسعار المحفوظة."
        : "Prices are saved in the selected currency, not converted to USD. Display changes do not change saved prices."}>
        {language === "ar" ? "العملة" : "Currency"}
      </span>
      <CurrencySwitcher compact className="w-20 max-w-20 flex-none rounded-lg border bg-background [&>summary]:w-full [&>summary]:text-xs [&>div]:top-10 [&>div]:!left-0 [&>div]:!right-auto [&>div]:w-52 [&>div]:max-w-[calc(100vw-2rem)] [&>div]:rounded-xl [&>div_button]:gap-2 [&>div_button]:px-2 [&>div_button]:py-2 [&>div_button>span:first-child]:text-base" />
    </div>
  );
}
