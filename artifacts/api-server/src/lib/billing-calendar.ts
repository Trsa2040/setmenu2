// Only new standard sessions snapshot this rate. Historical sessions and
// invoices must never be repriced from this constant.
export const DAILY_RATE_USD = 10;
export type UsageSession = {
  startsOn: string;
  plannedEndsOn: string | null;
  stoppedOn: string | null;
  dailyRateUsd: number;
  currency?: string;
};

const businessDateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Riyadh", calendar: "gregory", numberingSystem: "latn",
  year: "numeric", month: "2-digit", day: "2-digit",
});
export function businessDate(now = new Date()): string {
  const parts = businessDateFormat.formatToParts(now);
  const byType = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${byType.year}-${byType.month}-${byType.day}`;
}
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}
export function monthStart(date: string): string { return `${date.slice(0, 7)}-01`; }
export function nextMonth(date: string): string {
  const [year, month] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
}
export function monthEnd(date: string): string { return addDays(nextMonth(date), -1); }
export function sessionEnd(session: UsageSession, until: string): string {
  return [until, session.plannedEndsOn, session.stoppedOn].filter((v): v is string => !!v).sort()[0];
}
/** Sessions must be in activation order. The first session to use a day sets its rate. */
export function usageForPeriod(sessions: UsageSession[], from: string, until: string, currency?: string) {
  const days = new Map<string, { rate: number; currency: string }>();
  for (const session of sessions) {
    const start = session.startsOn > from ? session.startsOn : from;
    const end = sessionEnd(session, until);
    for (let day = start; day <= end; day = addDays(day, 1)) {
      if (!days.has(day)) days.set(day, { rate: session.dailyRateUsd, currency: session.currency ?? "USD" });
    }
  }
  const served = [...days.values()].filter(day => !currency || day.currency === currency);
  const rates = served.filter(day => day.rate > 0);
  return { days: served.length, billableDays: rates.length, amount: rates.reduce((sum, day) => sum + Math.round(day.rate * 100), 0) / 100 };
}
