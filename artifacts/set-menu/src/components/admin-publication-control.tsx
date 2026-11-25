import { useEffect, useState } from "react";
import { useGetAdminBranchBilling } from "@workspace/api-client-react";
import { useLanguage } from "@/lib/i18n";
import { pick, usd } from "@/lib/billing-format";
import { vendorBillingDate, vendorDate } from "@/lib/vendor-format";
import { IsoDateInput } from "@/components/iso-date-input";

export function AdminPublicationControl({ branchId, savedDate, busy, onApprove }: {
  branchId: number; savedDate?: string | null; busy: boolean; onApprove: (date: string) => void;
}) {
  const { language } = useLanguage();
  const text = (ar: string, en: string) => pick(language, ar, en);
  const today = vendorBillingDate();
  const [date, setDate] = useState(savedDate ?? today);
  useEffect(() => setDate(savedDate ?? vendorBillingDate()), [branchId, savedDate]);
  const { data: billing, isFetching } = useGetAdminBranchBilling(branchId);
  const running = !!billing?.currentPricingKind;
  const scheduled = !!billing?.scheduledStartsOn;
  const approve = () => {
    const message = text(
      `اعتماد المنشأة ونشرها وبدء الاشتراك بتاريخ ${date} بتوقيت الرياض؟ للتفعيل الجديد: ${usd(billing?.dailyRate, billing?.currency)} لكل يوم، شامل الضريبة. لا رسوم قبل تاريخ البدء، وتبقى الفترات والفواتير السابقة دون تغيير.`,
      `Approve this venue with publication and subscription starting ${date} (Asia/Riyadh)? New activations cost ${usd(billing?.dailyRate, billing?.currency)} per day, tax inclusive. No charges before the start date. Existing sessions and invoices remain unchanged.`,
    );
    if (window.confirm(message)) onApprove(date);
  };
  return (
    <div className="space-y-3 mb-4" dir={language === "en" ? "ltr" : "rtl"} data-testid="publication-control">
      <div className="max-w-sm text-sm font-bold">
        <label htmlFor="publication-start-date" className="block mb-2">{text("تاريخ البدء", "Start Date")} <span className="text-destructive">*</span></label>
        <fieldset disabled={busy || running} className="disabled:opacity-70">
          <IsoDateInput value={date} onChange={setDate} reportDraft min={running ? undefined : today} max="9998-12-31"
            testId="publication-start-date" ariaLabel={text("تاريخ البدء", "Start Date")} className="h-11" />
        </fieldset>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {text("يبدأ النشر واحتساب رسوم الاشتراك في هذا اليوم بتوقيت الرياض. تبقى المنشأة مخفية قبل الموعد، ولا تُضاف رسوم إليه بأثر رجعي.", "Publication and subscription charges begin on this day in Asia/Riyadh. The venue stays hidden before then; new charges cannot be backdated.")}
      </p>
      {savedDate && <p className="text-xs font-bold" data-testid="saved-publication-date">
        {scheduled ? text("النشر والاشتراك مجدولان: ", "Publication and subscription scheduled: ") : text("تاريخ البدء المحفوظ: ", "Saved start date: ")}
        <bdi dir="ltr" data-no-translate>{vendorDate(savedDate)}</bdi>
      </p>}
      {running && <p className="text-xs text-amber-800">{text("بدأ الاشتراك بالفعل؛ أوقفه أولاً إذا أردت جدولة تاريخ جديد. إعادة الاعتماد لا تغيّر رسومه أو امتيازاته الحالية.", "The subscription has started. Stop it before scheduling a new date. Reapproval preserves its current charges and benefits.")}</p>}
      <button type="button" data-testid="approve-and-publish" disabled={busy || !/^\d{4}-\d{2}-\d{2}$/.test(date) || (!running && date < today) || !billing || isFetching}
        onClick={approve} className="h-11 px-5 rounded-xl text-sm font-black bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50">
        {busy ? text("جارٍ الحفظ…", "Saving…") : text("اعتماد ونشر", "Approve & Publish")}
      </button>
    </div>
  );
}
