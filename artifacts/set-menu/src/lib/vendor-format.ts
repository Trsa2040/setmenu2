/** Use Gregorian dates and Western digits in both dashboard languages. */
export function vendorDate(value: string | Date): string {
  const raw = typeof value === "string" ? value : "";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (match) return `${match[1]}/${match[2]}/${match[3]}`;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")}`;
}

const riyadhDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Riyadh", calendar: "gregory", numberingSystem: "latn",
  year: "numeric", month: "2-digit", day: "2-digit",
});

export function vendorBillingDate(now = new Date()): string {
  const parts = Object.fromEntries(riyadhDate.formatToParts(now).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function subscriptionDaysLeft(endDate: string, now = new Date()): number {
  const end = /^(\d{4})-(\d{2})-(\d{2})/.exec(endDate);
  if (!end) return -1;
  const today = Date.parse(`${vendorBillingDate(now)}T00:00:00Z`);
  return Math.round((Date.UTC(Number(end[1]), Number(end[2]) - 1, Number(end[3])) - today) / 86400000);
}

export function remainingDaysLabel(days: number, language: "ar" | "en"): string {
  return language === "en"
    ? `${days} ${days === 1 ? "Day Remaining" : "Days Remaining"}`
    : `متبقي ${days} يوم`;
}
