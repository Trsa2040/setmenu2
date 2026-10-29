import { useState, type ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { CurrencySwitcher } from "@/lib/currency";
import { useCurrency } from "@/lib/currency-context";
import { useLanguage } from "@/lib/i18n";
import { numericInputValue } from "@/lib/locale-format";
import { priceInputFromUsd, priceInputToUsd } from "@/lib/price-currency";

type Props = Omit<ComponentProps<typeof Input>, "value" | "onChange" | "type"> & {
  value: string;
  onValueChange: (usdValue: string) => void;
};

/** Parent drafts and API payloads remain USD; only this editing surface is converted. */
export function CurrencyPriceInput({ value, onValueChange, className, ...props }: Props) {
  const { country } = useCurrency();
  const { language } = useLanguage();
  const { currencyCode: code, currencySymbol: symbol, rateFromUsd: rate } = country;
  const [draft, setDraft] = useState<{ value: string; code: string; rate: number; text: string } | null>(null);
  const text = draft?.value === value && draft.code === code && draft.rate === rate
    ? draft.text
    : priceInputFromUsd(value, rate, code);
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
          const usd = priceInputToUsd(raw, rate);
          if (usd === null) return;
          setDraft({ value: usd, code, rate, text: raw });
          onValueChange(usd);
        }}
      />
      <span className="shrink-0 text-xs font-bold text-muted-foreground" title={code}>
        {symbol} <span>{code}</span>
      </span>
    </div>
  );
}

export function PricingCurrencyControl() {
  const { language } = useLanguage();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/20 p-3">
      <p className="text-xs text-muted-foreground" data-no-translate>
        {language === "ar"
          ? "الأسعار بالعملة المختارة. تغيير العملة لا يغيّر قيمة الأسعار المحفوظة."
          : "Prices use the selected currency. Switching currency does not change saved prices."}
      </p>
      <CurrencySwitcher />
    </div>
  );
}
