import { jsPDF } from "jspdf";
import { billingAsset } from "./billing-assets";

export interface InvoicePdfData {
  number: string; branchName: string; amount: number; status: string;
  issueDate: string; dueDate: string; periodStart?: string | null; periodEnd?: string | null;
  usageDays?: number | null; dailyRateUsd?: number | null; notes: string | null;
}
let fontBytes: Promise<Buffer> | undefined;
export async function createInvoicePdf(data: InvoicePdfData, language: "ar" | "en"): Promise<Uint8Array> {
  const ar = language === "ar";
  const pdf = new jsPDF({ unit: "pt", format: "a4", compress: true });
  pdf.addFileToVFS("Amiri.ttf", (await (fontBytes ??= billingAsset("fonts/Amiri-Regular.ttf"))).toString("base64"));
  pdf.addFont("Amiri.ttf", "Amiri", "normal");
  pdf.setFont("Amiri");
  pdf.setProperties({ title: `${data.number} — Set Menu`, author: "Set Menu" });
  const dark = "#26292e", muted = "#666b73", orange = "#ef921f";
  const text = (value: string, y: number, size = 13, right = ar, color = dark) => {
    pdf.setFontSize(size);
    pdf.setTextColor(color);
    // jsPDF's Arabic plugin handles shaping and bidi; forcing R2L reverses it twice.
    pdf.setR2L(false);
    pdf.text(value, right ? 559 : 36, 842 - y, { align: right ? "right" : "left", maxWidth: 523 });
    pdf.setR2L(false);
  };
  pdf.setFillColor(orange);
  pdf.rect(0, 0, 595, 76, "F");
  text(ar ? "سيت منيو — فاتورة" : "SET MENU — INVOICE", 793, 23, ar, "#ffffff");
  text(data.number, 732, 17, false);
  text(data.branchName.slice(0, 100), 697, 16);
  const date = (value: string) => value.replaceAll("-", "/");
  let y = 656;
  const row = (label: string, value: string) => {
    text(label, y, 13, ar, muted);
    // Numeric values have their own left-to-right run, never locale digit shaping.
    text(value, y - 23, 15, ar);
    y -= 62;
  };
  row(ar ? "تاريخ الإصدار" : "Issue date", date(data.issueDate));
  row(ar ? "تاريخ الاستحقاق" : "Due date", date(data.dueDate));
  if (data.periodStart && data.periodEnd) row(ar ? "فترة الاستخدام" : "Usage period", `${date(data.periodStart)} — ${date(data.periodEnd)}`);
  if (data.usageDays != null) row(ar ? "تفاصيل الاحتساب — الأيام × سعر اليوم" : "Calculation — days × daily rate", `${data.usageDays} × ${data.dailyRateUsd ?? 10} USD = ${data.amount.toFixed(2)} USD`);
  const states: Record<string, string> = ar ? { paid: "مدفوعة", pending: "غير مدفوعة", cancelled: "ملغاة", overdue: "متأخرة" } : { paid: "Paid", pending: "Unpaid", cancelled: "Cancelled", overdue: "Overdue" };
  row(ar ? "حالة الفاتورة" : "Invoice status", states[data.status] ?? data.status);
  pdf.setDrawColor(orange);
  pdf.line(36, 842 - y - 10, 559, 842 - y - 10);
  y -= 12;
  row(ar ? "الإجمالي بالدولار الأمريكي" : "Total USD", `${data.amount.toFixed(2)} USD`);
  text(ar ? "الفوترة عن الاستخدام الفعلي للشهر السابق للفواتير الدورية." : "Recurring invoices cover actual usage in the previous calendar month.", 54, 10, ar, muted);
  return new Uint8Array(pdf.output("arraybuffer"));
}
