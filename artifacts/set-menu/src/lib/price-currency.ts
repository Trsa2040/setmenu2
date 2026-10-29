import { numericInputValue } from "./locale-format";

export function currencyPrecision(code: string): number {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: code })
    .resolvedOptions().maximumFractionDigits ?? 2;
}

export function convertPriceInput(value: string, sourceRate: number, targetRate: number, code: string): string {
  if (value === "") return "";
  if (!Number.isFinite(sourceRate) || sourceRate <= 0 || !Number.isFinite(targetRate) || targetRate <= 0) return "";
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "";
  return String(Number((amount / sourceRate * targetRate).toFixed(currencyPrecision(code))));
}

/** null rejects malformed input; empty string represents an unfinished/empty price. */
export function parsePriceInput(raw: string): string | null {
  const text = numericInputValue(raw);
  if (!/^\d*(?:\.\d*)?$/.test(text)) return null;
  if (text === "" || text === ".") return "";
  const amount = Number(text);
  if (!Number.isFinite(amount)) return null;
  return String(amount);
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
