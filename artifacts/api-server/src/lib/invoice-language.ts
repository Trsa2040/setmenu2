type InvoiceLanguage = "ar" | "en";
const arabicScript = /\p{Script=Arabic}/u;

export function invoiceDigits(value: string) {
  return value
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0));
}

/** Use authored English; legacy English-only ad copy may already be in the original field. */
export function invoiceAdText(original: string | null | undefined, english: string | null | undefined, language: InvoiceLanguage) {
  const local = invoiceDigits(original?.trim() ?? "");
  if (language === "ar") return local;
  return invoiceDigits(english?.trim() || (!arabicScript.test(local) ? local : ""));
}

export function invoiceNote(value: string | null, language: InvoiceLanguage, adTitle?: string | null, adTitleEn?: string | null) {
  const note = value?.trim();
  if (!note) return null;
  // Older ad invoices repeat the ad title in a generated note; it already appears on the line item.
  if (adTitle && note.replace(/^(?:فاتورة\s+إعلان|Advertising invoice|Ad invoice)\s*:\s*/i, "") === adTitle.trim()
    && /^(?:فاتورة\s+إعلان|Advertising invoice|Ad invoice)\s*:/i.test(note)) return null;
  const displayNote = invoiceDigits(note);
  if (language === "ar" || !arabicScript.test(displayNote)) return displayNote;
  const translated = displayNote
    .replaceAll(adTitle?.trim() || "\u0000", adTitleEn?.trim() || adTitle?.trim() || "\u0000")
    .replace(/^فاتورة\s+إعلان\s*:/, "Advertising invoice:")
    .replace(/^نوع الإعلان\s*:/m, "Ad type:")
    .replaceAll("إعلان الظهور الأول", "Top listing ad")
    .replaceAll("إعلان الخريطة", "Map ad")
    .replaceAll("إعلان الصفحة", "Page ad")
    .replaceAll("تفعيل مجاني معتمد من المشرف العام", "Complimentary activation approved by the Super Admin")
    .replace(/^فاتورة تلقائية عند اعتماد طلب التسجيل/, "Automatic invoice on registration approval")
    .replace(/^فاتورة تلقائية عند الاعتماد/, "Automatic invoice on approval")
    .replace(/^فاتورة تسجيل أولية/, "Initial registration invoice")
    .replace(/^فوترة الاستخدام الفعلي للشهر السابق/, "Billing for actual usage in the previous calendar month")
    .replaceAll("تاريخ الاعتماد:", "Approval date:")
    .replaceAll("تاريخ التعديل:", "Update date:")
    .replaceAll("إيقاف مبكر:", "Stopped early:")
    .replaceAll("الأيام المستخدمة:", "Days used:")
    .replaceAll("الفترة:", "Period:")
    .replaceAll("الأيام:", "Days:")
    .replaceAll("السعر اليومي:", "Daily rate:")
    .replaceAll("الإصدار:", "Issued:")
    .replaceAll("ينتهي:", "Ends:");
  // Custom notes have no stored translation; do not invent or silently mix their text into English.
  return arabicScript.test(translated) ? "The original note is available in Arabic." : translated;
}
