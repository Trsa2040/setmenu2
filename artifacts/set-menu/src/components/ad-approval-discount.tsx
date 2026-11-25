import { normalizeDigits, pick, usd, type Lang } from "@/lib/billing-format";
import { calculateDiscountDraft, type DiscountDraft } from "@/lib/discount-draft";

export function AdApprovalDiscount({ subtotal, draft, onChange, language, disabled, currency = "SAR" }: {
  subtotal: number; draft: DiscountDraft; onChange: (draft: DiscountDraft) => void; language: Lang; disabled: boolean; currency?: string;
}) {
  const result = calculateDiscountDraft(subtotal, draft);
  const text = (ar: string, en: string) => pick(language, ar, en);
  return (
    <fieldset disabled={disabled} dir={language === "ar" ? "rtl" : "ltr"} data-no-translate
      className="rounded-xl border p-3 space-y-3" data-testid="ad-approval-discount">
      <label className="flex items-center gap-2 text-sm font-bold">
        <input type="checkbox" checked={draft !== null} onChange={e => onChange(e.target.checked ? { method: "fixed", value: "" } : null)} />
        <span aria-hidden="true">%</span>{text("إضافة خصم قبل الموافقة", "Add discount before approval")}
      </label>
      {draft && <div className="grid grid-cols-2 gap-2">
        <label className="grid gap-1 text-xs font-bold">{text("نوع الخصم", "Discount method")}
          <select value={draft.method} onChange={e => onChange({ ...draft, method: e.target.value as "fixed" | "percentage" })}
            className="h-10 w-full rounded-lg border bg-background px-2">
            <option value="fixed">{text(`مبلغ ثابت (${currency})`, `Fixed amount (${currency})`)}</option>
            <option value="percentage">{text("نسبة مئوية (%)", "Percentage (%)")}</option>
          </select>
        </label>
        <label className="grid gap-1 text-xs font-bold">{text("قيمة الخصم", "Discount value")}
          <input value={draft.value} data-testid="ad-approval-discount-value" dir="ltr" lang="en" inputMode="decimal" maxLength={13}
            onChange={e => onChange({ ...draft, value: normalizeDigits(e.target.value).replace(/[\u066b,]/g, ".") })}
            placeholder="0.00" className="h-10 min-w-0 w-full rounded-lg border bg-background px-2" />
        </label>
      </div>}
      {draft && !result.valid && <p role="alert" className="text-xs text-destructive">{text("أدخل خصمًا صحيحًا لا يتجاوز المبلغ أو 100%.", "Enter a valid discount no greater than the amount or 100%.")}</p>}
      <dl className="text-xs space-y-2">
        <div className="flex justify-between gap-2"><dt>{text("الخصم", "Discount")}</dt><dd dir="ltr">{usd(result.deducted, currency)}</dd></div>
        <div className="flex justify-between gap-2 border-t pt-2 font-black"><dt>{text("الإجمالي بعد الخصم", "Total after discount")}</dt>
          <dd dir="ltr" data-testid="ad-approval-total">{result.total === null ? "—" : usd(result.total, currency)}</dd></div>
      </dl>
    </fieldset>
  );
}
