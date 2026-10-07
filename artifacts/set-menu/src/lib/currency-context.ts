import { createContext, useContext } from "react";
import type { VisitorCurrencyCountry } from "@workspace/api-client-react";

export type CurrencyContextValue = {
  country: VisitorCurrencyCountry;
  countries: VisitorCurrencyCountry[];
  setCountry: (isoCode: string) => void;
  formatPrice: (usdAmount: number) => string;
};

export const CurrencyContext = createContext<CurrencyContextValue | null>(null);

export function useCurrency(): CurrencyContextValue {
  const value = useContext(CurrencyContext);
  if (!value) throw new Error("useCurrency must be used inside CurrencyProvider");
  return value;
}