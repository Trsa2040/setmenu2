import { useEffect, useState } from "react";

const riyadhDateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Riyadh", calendar: "gregory", numberingSystem: "latn",
  year: "numeric", month: "2-digit", day: "2-digit",
});

export function adBusinessDate(now = new Date()) {
  const parts = riyadhDateFormat.formatToParts(now);
  const byType = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${byType.year}-${byType.month}-${byType.day}`;
}

/** Recompute even if an owner or visitor leaves the page open overnight. */
export function useAdBusinessDate() {
  const [today, setToday] = useState(() => adBusinessDate());
  useEffect(() => {
    let timer: number;
    const refresh = () => {
      window.clearTimeout(timer);
      const now = new Date();
      const day = adBusinessDate(now);
      setToday(day);
      const nextMidnight = Date.parse(`${day}T00:00:00+03:00`) + 86_400_000;
      timer = window.setTimeout(refresh, Math.max(1, nextMidnight - now.getTime()));
    };
    refresh();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return today;
}

export function adDay(value: string) {
  return value.slice(0, 10);
}

export function adStatusAt(ad: { status: string; endDate: string }, today: string) {
  return ad.status !== "deleted" && adDay(ad.endDate) < today ? "ended" : ad.status;
}

export function isPublicAdOn(ad: { status: string; isActive: boolean; startDate: string; endDate: string }, today: string) {
  const start = adDay(ad.startDate);
  const end = adDay(ad.endDate);
  return ad.status === "active" && ad.isActive
    && /^\d{4}-\d{2}-\d{2}$/.test(start) && /^\d{4}-\d{2}-\d{2}$/.test(end)
    && start <= today && end >= today;
}

export function adStatusMeta(status: string, en: boolean) {
  switch (status) {
    case "active": return { label: en ? "Active" : "نشط", cls: "bg-emerald-100 text-emerald-700" };
    case "paused": return { label: en ? "Paused" : "موقوف", cls: "bg-slate-200 text-slate-700" };
    case "ended": return { label: en ? "Expired" : "منتهي", cls: "bg-muted text-muted-foreground" };
    case "rejected": return { label: en ? "Rejected" : "مرفوض", cls: "bg-red-100 text-red-700" };
    default: return { label: en ? "Pending review" : "قيد المراجعة", cls: "bg-amber-100 text-amber-700" };
  }
}

export type AdDateRange = { startDate: string; endDate: string };
function isIsoDay(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === day;
}

export function validAdRenewal(range: AdDateRange, today: string) {
  return isIsoDay(range.startDate) && isIsoDay(range.endDate)
    && range.startDate >= today && range.endDate >= range.startDate;
}

export function adDatePayload(range: AdDateRange) {
  return {
    startDate: `${range.startDate}T00:00:00.000Z`,
    endDate: `${range.endDate}T00:00:00.000Z`,
  };
}
