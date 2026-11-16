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
      <span className="shrink-0 w-14 truncate text-center rounded-lg bg-muted/60 px-1.5 py-1 text-[11px] font-black text-muted-foreground" title={code}>
        {symbol} <span>{code}</span>
      </span>
    </div>
  );
}

export function PricingCurrencyControl() {
  const { language } = useLanguage();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/20 p-3">
      <p className="text-xs text-muted-foreground flex-1 min-w-0" data-no-translate>
        {language === "ar"
          ? "أدخل السعر بالعملة المختارة؛ يُحفظ المبلغ مع عملته دون تحويل إلى الدولار. تبديل العرض وحده لا يغيّر الأسعار المحفوظة."
          : "Enter prices in the selected currency; amounts are saved with that currency, not converted to USD. Switching display alone does not change saved prices."}
      </p>
      <CurrencySwitcher className="w-28 shrink-0 rounded-xl border-2 bg-background [&>summary]:w-full" />
    </div>
  );
}
