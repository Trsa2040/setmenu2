import { and, eq } from "drizzle-orm";
import { countriesTable, db } from "@workspace/db";

/** SAR is always supported; USD is retained for legacy records. Country visibility must not disable SAR billing. */
export async function validatePriceCurrency(code: string, price?: number): Promise<string | null> {
  if (!/^[A-Z]{3}$/.test(code)) return "رمز العملة غير صالح";
  if (code !== "USD" && code !== "SAR") {
    const [country] = await db.select({ id: countriesTable.id }).from(countriesTable)
      .where(and(eq(countriesTable.currencyCode, code), eq(countriesTable.isActive, true))).limit(1);
    if (!country) return "العملة غير متاحة على المنصة";
  }
  if (price !== undefined) {
    if (!Number.isFinite(price) || price < 0 || price > 99999) return "السعر يجب أن يكون بين 0 و99,999";
    const digits = new Intl.NumberFormat("en-US", { style: "currency", currency: code })
      .resolvedOptions().maximumFractionDigits ?? 2;
    if (Math.abs(price - Number(price.toFixed(digits))) > 1e-9) return "عدد الخانات العشرية لا يتوافق مع العملة المختارة";
  }
  return null;
}
