/** Use Gregorian dates and Western digits in both dashboard languages. */
export function vendorDate(value: string | Date): string {
  const raw = typeof value === "string" ? value : "";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (match) return `${match[1]}/${match[2]}/${match[3]}`;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")}`;
}

export function subscriptionDaysLeft(endDate: string, now = new Date()): number {
  const end = /^(\d{4})-(\d{2})-(\d{2})/.exec(endDate);
  if (!end) return -1;
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((Date.UTC(Number(end[1]), Number(end[2]) - 1, Number(end[3])) - today) / 86400000);
}

export function remainingDaysLabel(days: number, language: "ar" | "en"): string {
  return language === "en"
    ? `${days} ${days === 1 ? "Day Remaining" : "Days Remaining"}`
    : `متبقي ${days} يوم`;
}
