import { numericInputValue } from "./locale-format";

export function currencyPrecision(code: string): number {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: code })
    .resolvedOptions().maximumFractionDigits ?? 2;
}

export function priceInputFromUsd(value: string, rate: number, code: string): string {
  if (value === "") return "";
  if (!Number.isFinite(rate) || rate <= 0) return "";
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "";
  return String(Number((amount * rate).toFixed(currencyPrecision(code))));
}

/** null rejects malformed input; empty string represents an unfinished/empty price. */
export function priceInputToUsd(raw: string, rate: number): string | null {
  const text = numericInputValue(raw);
  if (!Number.isFinite(rate) || rate <= 0 || !/^\d*(?:\.\d*)?$/.test(text)) return null;
  if (text === "" || text === ".") return "";
  const amount = Number(text) / rate;
  if (!Number.isFinite(amount)) return null;
  return String(Number(amount.toFixed(12)));
}

export function formatCurrencyPrice(usd: number, rate: number, code: string, language: string): string {
  if (!Number.isFinite(usd) || !Number.isFinite(rate) || rate <= 0) return "—";
  return new Intl.NumberFormat(language === "ar" ? "ar-SA-u-nu-latn" : "en-US", {
    style: "currency",
    currency: code,
    currencyDisplay: "symbol",
    minimumFractionDigits: 0,
    maximumFractionDigits: currencyPrecision(code),
  }).format(usd * rate);
}
