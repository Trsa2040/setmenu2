import { useState } from "react";
import { getGetAdminBranchBillingQueryKey, useGetAdminBranchBilling } from "@workspace/api-client-react";
import { useLanguage } from "@/lib/i18n";
import { pick, usd } from "@/lib/billing-format";
import { vendorDate } from "@/lib/vendor-format";

type Tier = "standard" | "free";

export function AdminBranchBilling({ branchId, approved, canGrantFree, busy, onChange }: {
  branchId: number; approved: boolean; canGrantFree: boolean; busy: boolean;
  onChange: (status: "active" | "expired", pricing?: Tier, endsOn?: string) => void;
}) {
  const { language } = useLanguage();
  const text = (ar: string, en: string) => pick(language, ar, en);
  const [end, setEnd] = useState("");
  const query = useGetAdminBranchBilling(branchId, { query: { queryKey: getGetAdminBranchBillingQueryKey(branchId) } });
  const billing = query.data;
  const kind = billing?.currentPricingKind;
  const tier = billing?.scheduledStartsOn ? text("اشتراك مجدول", "Scheduled subscription")
    : kind === "standard" ? text("اشتراك عادي", "Standard subscription")
    : kind === "free" ? text("اشتراك مجاني", "Free subscription")
    : kind === "legacy" ? text("اشتراك سابق دون رسوم جديدة", "Legacy subscription — no new charges")
    : text("لا يوجد اشتراك نشط", "No active subscription");
  const rows = [
    [text("نوع الاشتراك", "Subscription type"), tier],
    [text("تاريخ البدء", "Start date"), billing?.activeSession ? vendorDate(billing.activeSession.startsOn) : billing?.scheduledStartsOn ? vendorDate(billing.scheduledStartsOn) : "—"],
    [text("تاريخ الانتهاء", "End date"), billing?.currentEndsOn ? vendorDate(billing.currentEndsOn) : kind || billing?.scheduledStartsOn ? text("حتى الإيقاف", "Until stopped") : "—"],
    [text("رسوم هذا الشهر حتى اليوم", "Charges this month to date"), billing ?
      (billing.currentMonthAmounts?.map(total => usd(total.amount, total.currency)).join(" + ") || usd(0, billing.currentMonthCurrency)) : "—"],
    [text("الفاتورة القادمة", "Next invoice"), billing?.nextInvoiceOn ? vendorDate(billing.nextInvoiceOn) : text("لا توجد", "None scheduled")],
  ];
  return (
    <section dir={language === "ar" ? "rtl" : "ltr"} data-no-translate className="rounded-2xl border bg-muted/20 p-4 space-y-3">
      <h3 className="font-black text-sm">{text("الاشتراك والفوترة", "Subscription and billing")}</h3>
      {query.isError ? <button type="button" className="text-sm underline" onClick={() => void query.refetch()}>{text("تعذّر تحميل الفوترة. إعادة المحاولة", "Could not load billing. Retry")}</button>
        : query.isLoading ? <p className="text-sm text-muted-foreground">{text("جارٍ التحميل…", "Loading…")}</p>
        : <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 text-xs rounded-xl border bg-card p-3">
          {rows.map(([label, value]) => <div className="contents" key={label}><dt className="text-muted-foreground">{label}</dt><dd className="font-bold text-end"><bdi>{value}</bdi></dd></div>)}
        </dl>}
      {approved && billing && <>
        <label className="flex flex-wrap items-center gap-2 text-xs font-bold">
          {text("تاريخ انتهاء اختياري", "Optional end date")}
          <input type="date" lang="en" dir="ltr" value={end} onChange={(event) => setEnd(event.target.value)} className="rounded-lg border bg-background p-2 font-normal" />
        </label>
        <p className="text-xs text-muted-foreground">{text("بدون تاريخ انتهاء يستمر الاشتراك حتى الإيقاف. عند تغيير النوع، تُحسب رسوم يوم التغيير حسب نوع الاشتراك عند أول استخدام في ذلك اليوم.", "Without an end date, service runs until stopped. When the type changes, the first subscription used that Riyadh day determines that day’s charge.")}</p>
      </>}
      <div className="flex flex-wrap gap-2">
        <button type="button" data-testid="admin-activate-standard" disabled={!approved || !billing || busy || kind === "standard"} onClick={() => onChange("active", "standard", end || undefined)}
          className="rounded-lg bg-primary px-3 py-2 text-xs font-black text-primary-foreground disabled:opacity-50">
          {text(`تفعيل عادي — ${usd(billing?.dailyRate ?? null, billing?.currency)} يوميًا`, `Activate standard — ${usd(billing?.dailyRate ?? null, billing?.currency)}/day`)}
        </button>
        {canGrantFree && <button type="button" data-testid="admin-activate-free" disabled={!approved || !billing || busy || kind === "free"} onClick={() => onChange("active", "free", end || undefined)}
          className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-black text-emerald-800 disabled:opacity-50">{text("التفعيل المجاني", "Free activation")}</button>}
        {(kind || billing?.scheduledStartsOn) && <button type="button" disabled={busy} onClick={() => onChange("expired")}
          className="rounded-lg border px-3 py-2 text-xs font-bold text-destructive disabled:opacity-50">{billing?.scheduledStartsOn ? text("إلغاء الاشتراك المجدول", "Cancel scheduled subscription") : text("إيقاف الاشتراك", "Stop subscription")}</button>}
      </div>
      {billing?.taxInclusive && <p className="text-xs text-muted-foreground">{text("السعر شامل الضريبة؛ لا تُضاف ضريبة على الإجمالي.", "Price includes tax; no additional tax is added to the total.")}</p>}
    </section>
  );
}
