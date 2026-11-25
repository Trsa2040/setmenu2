/** Arabic labels with Gregorian dates and Western digits throughout administration. */
export const ADMIN_LOCALE = "ar-SA-u-ca-gregory-nu-latn";

export function adminNumber(value: number | string, options?: Intl.NumberFormatOptions): string {
  const number = Number(value);
  return Number.isFinite(number) ? new Intl.NumberFormat("en-US", {
    ...options, numberingSystem: "latn",
    ...(options?.style === "currency" ? { currencyDisplay: "code" } : {}),
  }).format(number) : "—";
}

export function adminDate(
  value: string | Date | null | undefined,
  options?: Intl.DateTimeFormatOptions,
): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat(ADMIN_LOCALE, {
    year: "numeric", month: "2-digit", day: "2-digit",
    timeZone: "Asia/Riyadh", ...options, calendar: "gregory", numberingSystem: "latn",
  }).format(date);
}

export function adminDateTime(value: string | Date | null | undefined): string {
  return adminDate(value, { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
}
