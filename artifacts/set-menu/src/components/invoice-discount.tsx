import { useState, type FormEvent } from "react";
import { useUpdateAdminInvoiceDiscount, type InvoiceDiscount } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { normalizeDigits, pick, usd, type Lang } from "@/lib/billing-format";

export type DiscountTarget = {
  id: number;
  type: "ad" | "subscription";
  amount: number;
  discount?: InvoiceDiscount;
  currency?: string;
};

export function invoiceTotalLines(amount: number, discount: InvoiceDiscount | undefined, lang: Lang, currency = "USD") {
  const lines: { label: string; value: string }[] = [];
  if (discount) {
    lines.push({ label: pick(lang, "الإجمالي قبل الخصم", "Subtotal"), value: usd(discount.subtotal, currency) });
    lines.push({
      label: discount.method === "fixed" ? pick(lang, "خصم بمبلغ ثابت", "Fixed discount") : pick(lang, "خصم بنسبة مئوية", "Percentage discount"),
      value: `−${usd(discount.deducted, currency)}${discount.method === "percentage" ? ` (${discount.value}%)` : ""}`,
    });
  }
  return [...lines, { label: pick(lang, "الإجمالي النهائي", "Final total"), value: usd(amount, currency) }];
}

export function InvoiceDiscountEditor({ invoice, lang, onClose, onSaved }: {
  invoice: DiscountTarget; lang: Lang; onClose: () => void; onSaved: (saved: { amount: number; discount?: InvoiceDiscount }) => void;
}) {
  const [method, setMethod] = useState<"fixed" | "percentage">(invoice.discount?.method ?? "fixed");
  const [value, setValue] = useState(invoice.discount ? String(invoice.discount.value) : "");
  const [error, setError] = useState("");
  const mutation = useUpdateAdminInvoiceDiscount();
  const subtotal = invoice.discount?.subtotal ?? invoice.amount;
  const subtotalMinor = Math.round(subtotal * 100);
  const parsed = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(value);
  const valueMinor = parsed ? Number(parsed[1]) * 100 + Number((parsed[2] ?? "").padEnd(2, "0")) : null;
  const valid = valueMinor != null && valueMinor <= (method === "fixed" ? subtotalMinor : 10000);
  const deducted = valid ? (method === "fixed" ? valueMinor : Math.floor((subtotalMinor * valueMinor + 5000) / 10000)) : null;
  const total = deducted == null ? null : (subtotalMinor - deducted) / 100;
  const save = async (remove = false) => {
    if (!remove && (!valid || valueMinor === null)) return;
    setError("");
    try {
      const saved = await mutation.mutateAsync({ invoiceType: invoice.type, invoiceId: invoice.id, data: remove ? { method: "remove" } : { method, value: valueMinor! / 100 } });
      onSaved(saved);
    } catch (error) {
      const status = (error as { status?: number }).status;
      setError(status === 409
        ? pick(lang, "لم تعد الفاتورة معلقة. أغلق النافذة وراجع حالتها.", "This invoice is no longer pending. Close this dialog and review its status.")
        : pick(lang, "تعذر حفظ الخصم. تحقق من القيمة وحاول مرة أخرى.", "Could not save the discount. Check the value and try again."));
    }
  };
  const submit = (event: FormEvent) => { event.preventDefault(); void save(); };
  const text = (ar: string, en: string) => pick(lang, ar, en);
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !mutation.isPending) onClose(); }}>
      <DialogContent dir={lang === "ar" ? "rtl" : "ltr"} className="sm:max-w-md" data-testid="invoice-discount-editor">
        <DialogHeader>
          <DialogTitle>{text("الخصم على الفاتورة", "Invoice discount")}</DialogTitle>
          <DialogDescription>{text("يُحسب الخصم دائماً من المبلغ الأصلي.", "The discount always uses the original subtotal.")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="grid min-w-0 gap-1.5 text-sm font-bold">
              {text("نوع الخصم", "Discount method")}
              <select value={method} onChange={(event) => { setMethod(event.target.value as typeof method); setError(""); }} className="h-10 rounded-lg border bg-background px-2 text-sm" disabled={mutation.isPending}>
                <option value="fixed">{text(`مبلغ ثابت (${invoice.currency ?? "USD"})`, `Fixed amount (${invoice.currency ?? "USD"})`)}</option>
                <option value="percentage">{text("نسبة مئوية (%)", "Percentage (%)")}</option>
              </select>
            </label>
            <label className="grid min-w-0 gap-1.5 text-sm font-bold">
              {text("قيمة الخصم", "Discount value")}
              <input data-testid="invoice-discount-value" autoComplete="off" dir="ltr" lang="en" data-no-translate inputMode="decimal" value={value} maxLength={13} disabled={mutation.isPending}
                onChange={(event) => { setValue(normalizeDigits(event.target.value).replace(/[\u066b,]/g, ".")); setError(""); }} placeholder="0.00" className="h-10 rounded-lg border bg-background px-2 text-sm tabular-nums" />
            </label>
          </div>
          <dl className="space-y-2 rounded-xl border bg-muted/30 p-3 text-sm">
            <div className="flex justify-between gap-3"><dt>{text("الإجمالي قبل الخصم", "Subtotal")}</dt><dd dir="ltr" data-no-translate>{usd(subtotal, invoice.currency)}</dd></div>
            <div className="flex justify-between gap-3"><dt>{text("مبلغ الخصم", "Deduction")}</dt><dd dir="ltr" data-no-translate>{deducted == null ? "—" : `−${usd(deducted / 100, invoice.currency)}`}</dd></div>
            <div className="flex justify-between gap-3 border-t pt-2 font-black"><dt>{text("الإجمالي النهائي", "Final total")}</dt><dd dir="ltr" data-no-translate data-testid="invoice-discount-total">{total == null ? "—" : usd(total, invoice.currency)}</dd></div>
          </dl>
          {value && !valid && <p className="text-sm text-destructive" role="alert">{text("أدخل قيمة لا تتجاوز الإجمالي أو 100% وبحد أقصى منزلتين عشريتين.", "Enter a value no greater than the subtotal or 100%, with up to two decimal places.")}</p>}
          {total === 0 && <p className="text-sm text-muted-foreground">{text("لا يوجد مبلغ مستحق. ستبقى الفاتورة معلقة حتى تسويتها من الإدارة.", "No payment is due. The invoice remains pending until an admin settles it.")}</p>}
          {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={onClose} disabled={mutation.isPending} className="h-9 rounded-lg border px-3 text-sm font-bold">{text("إغلاق", "Close")}</button>
            {invoice.discount && <button type="button" onClick={() => void save(true)} disabled={mutation.isPending} className="h-9 rounded-lg border px-3 text-sm font-bold text-destructive">{text("إزالة الخصم", "Remove discount")}</button>}
            <button type="submit" disabled={!valid || mutation.isPending} className="h-9 rounded-lg bg-primary px-3 text-sm font-bold text-primary-foreground disabled:opacity-50">{mutation.isPending ? text("جارٍ الحفظ…", "Saving…") : text("حفظ الخصم", "Save discount")}</button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
