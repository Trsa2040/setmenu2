import { normalizeDigits } from "./billing-format";

export { normalizeDigits };

const months: Record<string, string> = {
  يناير: "January", فبراير: "February", مارس: "March", أبريل: "April",
  مايو: "May", يونيو: "June", يوليو: "July", أغسطس: "August",
  سبتمبر: "September", أكتوبر: "October", نوفمبر: "November", ديسمبر: "December",
};

/** Dates already use the Gregorian calendar; translate month names, not authored prose. */
export function westernDisplayText(value: string, language: "ar" | "en"): string {
  const normalized = normalizeDigits(value);
  if (language !== "en" || !/\d/.test(normalized)) return normalized;
  return normalized.replace(/يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر/g, (month) => months[month]);
}

export function numericInputValue(value: string): string {
  return normalizeDigits(value).replace(/\u066b/g, ".").replace(/\u066c/g, "");
}
