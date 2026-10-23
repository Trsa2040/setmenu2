// Subscriptions are free. Historical invoice amounts remain unchanged.
export const DAILY_RATE_USD = 0;
export type UsageSession = {
  startsOn: string;
  plannedEndsOn: string | null;
  stoppedOn: string | null;
  dailyRateUsd: number;
};

export function businessDate(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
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
/** A calendar day is charged once, including stop day, even after same-day restart. */
export function usageForPeriod(sessions: UsageSession[], from: string, until: string) {
  const days = new Map<string, number>();
  for (const session of sessions) {
    const start = session.startsOn > from ? session.startsOn : from;
    const end = sessionEnd(session, until);
    for (let day = start; day <= end; day = addDays(day, 1)) {
      days.set(day, Math.max(days.get(day) ?? 0, session.dailyRateUsd));
    }
  }
  return { days: days.size, amount: [...days.values()].reduce((sum, rate) => sum + rate, 0) };
}
