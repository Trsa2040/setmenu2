import { jsPDF } from "jspdf";
import { billingAsset } from "./billing-assets";
import { invoiceAdText, invoiceDigits, invoiceNote } from "./invoice-language";
import type { StoredInvoiceDiscount } from "@workspace/db";

export interface InvoicePdfData {
  number: string; branchName: string; amount: number; status: string;
  issueDate: string; dueDate: string; periodStart?: string | null; periodEnd?: string | null;
  usageDays?: number | null; dailyRateUsd?: number | null; notes: string | null;
  type?: "subscription" | "ad"; branchNameEn?: string | null;
  discount?: StoredInvoiceDiscount | null;
  currency?: string; dailyRate?: number | null; taxInclusive?: boolean;
  ad?: { title: string; titleEn: string | null; description: string; descriptionEn: string | null };
}
let fontBytes: Promise<Buffer> | undefined;
let logoBytes: Promise<Buffer> | undefined;
export async function createInvoicePdf(data: InvoicePdfData, language: "ar" | "en"): Promise<Uint8Array> {
  const ar = language === "ar";
  const currency = data.currency ?? "USD";
  const pdf = new jsPDF({ unit: "pt", format: "a4", compress: true });
  const [fontBuf, logoBuf] = await Promise.all([
    fontBytes ??= billingAsset("fonts/Amiri-Regular.ttf"),
    logoBytes ??= billingAsset("set-menu-logo.png"),
  ]);
  pdf.addFileToVFS("Amiri.ttf", fontBuf.toString("base64"));
  pdf.addFont("Amiri.ttf", "Amiri", "normal");
  pdf.setFont("Amiri");
  pdf.setProperties({ title: `${data.number} — Set Menu`, author: "Set Menu" });
  const dark = "#3B2414", muted = "#666b73", orange = "#F59E2D";
  const text = (value: string, y: number, size = 13, right = ar, color = dark, x = right ? 559 : 36) => {
    pdf.setFontSize(size);
    pdf.setTextColor(color);
    // jsPDF's Arabic plugin handles shaping and bidi; forcing R2L reverses it twice.
    pdf.setR2L(false);
    pdf.text(value, x, 842 - y, { align: right ? "right" : "left" });
    pdf.setR2L(false);
  };
  // High-resolution official Set Menu brand logo (1000x268 -> 194x52pt, ~371 DPI)
  // Always pinned to the physical right side of the page in both Arabic and English.
  const logoW = 194;
  const logoH = 52;
  const logoX = 559 - logoW;
  pdf.addImage(`data:image/png;base64,${logoBuf.toString("base64")}`, "PNG", logoX, 28, logoW, logoH, "set-menu-logo", "FAST");
  // Invoice label and number on the opposite (left) side of the header
  text(ar ? "فاتورة" : "INVOICE", 792, 22, false, dark);
  text(data.number, 768, 13, false, muted);
  pdf.setDrawColor(orange);
  pdf.setLineWidth(2);
  pdf.line(36, 94, 559, 94);
  pdf.setLineWidth(0.75);
  const type = data.type ?? "subscription";
  let y = 716;
  const paragraph = (value: string, size: number, color = dark) => {
    pdf.setFontSize(size);
    for (const line of pdf.splitTextToSize(value, 523) as string[]) {
      if (y < 55) { pdf.addPage(); y = 790; }
      text(line, y, size, ar, color);
      y -= size + 6;
    }
  };
  const name = invoiceDigits(data.branchName.trim());
  const nameEn = invoiceDigits(data.branchNameEn?.trim() ?? "");
  const hasSecondName = nameEn && name && nameEn !== name;
  const shapedWidth = (value: string) => pdf.getTextWidth(pdf.processArabic(value));
  pdf.setFontSize(16);
  const separator = " / ";
  const nameRun = shapedWidth(name) + shapedWidth(separator) + shapedWidth(nameEn ?? "");
  if (hasSecondName && nameRun <= 510) {
    // Lay out independent Arabic and Latin runs; mixing them in a single jsPDF run can scramble their order.
    const offset = shapedWidth(name);
    const gap = shapedWidth(separator);
    text(name, y, 16);
    text(separator, y, 16, ar, dark, ar ? 559 - offset : 36 + offset);
    text(nameEn, y, 16, ar, dark, ar ? 559 - offset - gap : 36 + offset + gap);
    y -= 22;
  } else {
    paragraph(name || nameEn || "", 16);
    if (hasSecondName) paragraph(nameEn, 16);
  }
  y -= 15;
  if (type === "ad") {
    const title = invoiceAdText(data.ad?.title, data.ad?.titleEn, language);
    const description = invoiceAdText(data.ad?.description, data.ad?.descriptionEn, language);
    paragraph(ar ? "فاتورة إعلان" : "Advertising invoice", 13, muted);
    if (title) paragraph(title, 15);
    if (description) paragraph(description, 12, muted);
    y -= 12;
  }
  const date = (value: string) => value.replaceAll("-", "/");
  const row = (label: string, value: string) => {
    if (y < 105) { pdf.addPage(); y = 790; }
    text(label, y, 13, ar, muted);
    // Numeric values have their own left-to-right run, never locale digit shaping.
    text(value, y - 23, 15, ar);
    y -= 62;
  };
  row(ar ? "تاريخ الإصدار" : "Issue date", date(data.issueDate));
  row(ar ? "تاريخ الاستحقاق" : "Due date", date(data.dueDate));
  if (data.periodStart && data.periodEnd) row(ar ? "فترة الاستخدام" : "Usage period", `${date(data.periodStart)} — ${date(data.periodEnd)}`);
  if (data.usageDays != null && (data.dailyRate ?? data.dailyRateUsd) != null) row(ar ? "تفاصيل الاحتساب — الأيام × سعر اليوم" : "Calculation — days × daily rate", `${data.usageDays} × ${data.dailyRate ?? data.dailyRateUsd} ${currency} = ${(data.discount?.subtotal ?? data.amount).toFixed(2)} ${currency}`);
  const pendingLabel = type === "ad" ? (ar ? "لم يدفع" : "Unpaid") : (ar ? "مستحقة" : "Due");
  const states: Record<string, string> = ar
    ? { paid: "مدفوعة", pending: pendingLabel, cancelled: "ملغاة", overdue: "متأخرة" }
    : { paid: "Paid", pending: pendingLabel, cancelled: "Cancelled", overdue: "Overdue" };
  row(ar ? "حالة الفاتورة" : "Invoice status", states[data.status] ?? data.status);
  if (data.discount) {
    row(ar ? "الإجمالي قبل الخصم" : "Subtotal", `${data.discount.subtotal.toFixed(2)} ${currency}`);
    const label = data.discount.method === "fixed" ? (ar ? "خصم بمبلغ ثابت" : "Fixed discount") : (ar ? "خصم بنسبة مئوية" : "Percentage discount");
    const percent = data.discount.method === "percentage" ? ` (${data.discount.value}%)` : "";
    row(label, `-${data.discount.deducted.toFixed(2)} ${currency}${percent}`);
  }
  pdf.setDrawColor(orange);
  pdf.line(36, 842 - y - 10, 559, 842 - y - 10);
  y -= 12;
  row(ar ? "الإجمالي النهائي" : "Final total", `${data.amount.toFixed(2)} ${currency}`);
  if (data.taxInclusive) paragraph(ar ? "الإجمالي شامل الضريبة؛ لا تضاف ضريبة أخرى." : "Total includes tax; no additional tax is added.", 12, muted);
  const note = invoiceNote(data.notes, language, data.ad?.title);
  if (note) paragraph(note, 11, muted);
  if (type === "subscription" && data.periodStart && data.periodEnd) {
    paragraph(ar ? "الفوترة عن الاستخدام الفعلي للشهر السابق للفواتير الدورية." : "Recurring invoices cover actual usage in the previous calendar month.", 10, muted);
  }
  return new Uint8Array(pdf.output("arraybuffer"));
}
