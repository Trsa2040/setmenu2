import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useListOwnerProfileRequests, useReviewOwnerProfileRequest, getListOwnerProfileRequestsQueryKey, getListAdminOwnerAccountsQueryKey } from "@workspace/api-client-react";
import { useLanguage } from "@/lib/i18n";
import { useToast } from "@/hooks/use-toast";
import { apiErrorMessage } from "@/lib/branch-locale";
import { Button } from "@/components/ui/button";
import { RegulatoryDocPreview } from "@/components/regulatory-doc-preview";
import { CheckCircle2, AlertTriangle } from "lucide-react";

export function OwnerProfileReviews() {
  const { language } = useLanguage();
  const en = language === "en";
  const [open, setOpen] = useState(false);
  const { toast } = useToast();
  const client = useQueryClient();
  const query = useListOwnerProfileRequests({
    query: { queryKey: getListOwnerProfileRequestsQueryKey(), refetchInterval: 15_000, refetchOnWindowFocus: true },
  });
  const review = useReviewOwnerProfileRequest();
  const labels: Record<string, string> = {
    name: en ? "Company name" : "اسم الشركة",
    phone: en ? "Contact number" : "رقم التواصل",
    vatNumber: en ? "VAT number" : "الرقم الضريبي",
    commercialRegNumber: en ? "Commercial Register number" : "رقم السجل التجاري",
    commercialRegFileUrl: en ? "Commercial Register file" : "ملف السجل التجاري",
  };
  const formatAcceptedAt = (value: string) => new Intl.DateTimeFormat(
    en ? "en-GB" : "ar-SA-u-ca-gregory-nu-latn",
    { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Riyadh" },
  ).format(new Date(value));
  if (query.isError) return <div className="w-full min-h-[96px] flex flex-col justify-center rounded-2xl border border-red-300 bg-red-50/80 p-4 text-sm text-red-900 space-y-2" role="alert" data-no-translate>
    {en ? "Could not load account update requests." : "تعذر تحميل طلبات تعديل الحسابات."}
    <Button variant="outline" size="sm" className="border-red-300 text-red-800 hover:bg-red-100" onClick={() => void query.refetch()}>{en ? "Retry" : "إعادة المحاولة"}</Button>
  </div>;
  const requests = query.data ?? [];
  if (!requests.length) return null;
  return (
    <section className="w-full min-h-[96px] flex flex-col justify-center rounded-2xl border border-red-300 bg-red-50/80 p-4 md:p-5 space-y-4 text-red-950" dir={en ? "ltr" : "rtl"} data-no-translate data-testid="admin-profile-reviews">
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <p className="font-bold text-red-900">{en ? "Account updates pending approval" : "تعديلات حسابات بانتظار الموافقة"} <span className="rounded-full bg-red-100 px-2 tabular-nums text-red-900">{String(requests.length)}</span></p>
        <Button variant="outline" className="border-red-300 text-red-800 hover:bg-red-100" onClick={() => setOpen(!open)}>{open ? en ? "Collapse" : "إخفاء" : en ? "Review requests" : "مراجعة الطلبات"}</Button>
      </div>
      {open && requests.map((request) => (
        <article key={request.id} className="rounded-xl border bg-background p-4 space-y-3" data-testid={`profile-review-${request.id}`}>
          <h3 className="font-bold">{request.ownerName} <span className="text-muted-foreground text-xs">#{String(request.ownerId)}</span></h3>
          {request.acceptedTermsVersion && request.acceptedTermsText && request.acceptedAt ? (
            <section className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 space-y-2" data-testid={`profile-review-terms-${request.id}`}>
              <div className="flex items-start gap-2 text-emerald-900">
                <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
                <div>
                  <p className="font-black">{en ? "Owner agreed to the registration terms" : "أقرّ المالك بالموافقة على شروط الاتفاقية"}</p>
                  <p className="mt-0.5 text-xs text-emerald-800">
                    {en ? "Version" : "الإصدار"} <bdi dir="ltr">{request.acceptedTermsVersion}</bdi>
                    {" · "}
                    {formatAcceptedAt(request.acceptedAt)}
                  </p>
                </div>
              </div>
              <details className="rounded-lg border border-emerald-200/80 bg-white/70 p-2 text-sm">
                <summary className="cursor-pointer font-bold text-emerald-900">
                  {en ? "Preview accepted terms" : "معاينة نص الشروط المقبولة"}
                </summary>
                <p className="mt-2 whitespace-pre-wrap leading-6 text-foreground" dir="auto" data-no-translate>{request.acceptedTermsText}</p>
              </details>
            </section>
          ) : (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{en ? "No recorded agreement acceptance. The owner must resubmit after accepting the current terms." : "لا توجد موافقة موثقة على الشروط. يجب على المالك إعادة إرسال الطلب بعد الموافقة على الشروط الحالية."}</span>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-start">
              <thead><tr className="border-b"><th className="p-2 text-start">{en ? "Field" : "الحقل"}</th><th className="p-2 text-start">{en ? "Current" : "الحالي"}</th><th className="p-2 text-start">{en ? "Requested" : "المطلوب"}</th></tr></thead>
              <tbody>{Object.entries(request.changes).map(([field, value]) => <tr key={field} className="border-b last:border-0">
                <td className="p-2">{labels[field] ?? field}</td>
                {[request.previous[field], value].map((text, i) => <td className="p-2 max-w-64 break-words" key={i}>
                  {field === "commercialRegFileUrl" && text
                    ? <RegulatoryDocPreview url={text} label={en ? "View document" : "عرض المستند"} />
                    : text || "—"}
                </td>)}
              </tr>)}</tbody>
            </table>
          </div>
          <div className="flex gap-2">
            {(["approved", "rejected"] as const).map((decision) => <Button key={decision} disabled={review.isPending || (decision === "approved" && !(request.acceptedTermsVersion && request.acceptedTermsText && request.acceptedAt))}
              variant={decision === "approved" ? "default" : "outline"}
              onClick={() => {
                if (!window.confirm(en ? "Confirm this decision?" : "هل تؤكد هذا القرار؟")) return;
                review.mutate({ requestId: request.id, data: { decision } }, {
                  onSuccess: () => {
                    void client.invalidateQueries({ queryKey: getListOwnerProfileRequestsQueryKey() });
                    void client.invalidateQueries({ queryKey: getListAdminOwnerAccountsQueryKey() });
                    toast({ title: en ? "Decision saved" : "تم حفظ القرار" });
                  },
                  onError: (err) => toast({ variant: "destructive", title: en ? "Review failed" : "تعذرت المراجعة", description: apiErrorMessage(err, "") }),
                });
              }}>{decision === "approved" ? en ? "Approve" : "موافقة" : en ? "Reject" : "رفض"}</Button>)}
          </div>
        </article>
      ))}
    </section>
  );
}
