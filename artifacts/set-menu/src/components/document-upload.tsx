import { useId, useState } from "react";
import { FileText, Loader2, Upload, X } from "lucide-react";
import { useLanguage } from "@/lib/i18n";

const MAX_BYTES = 5 * 1024 * 1024;

const LABELS = {
  commercial_register: {
    ar: { doc: "ملف السجل التجاري", upload: "ارفع ملف السجل التجاري PDF" },
    en: { doc: "commercial registration", upload: "Upload commercial registration PDF" },
  },
  shop_license: {
    ar: { doc: "رخصة المحل (البلدية)", upload: "ارفع رخصة المحل PDF" },
    en: { doc: "shop license", upload: "Upload shop license PDF" },
  },
  agreement: {
    ar: { doc: "ملف الاتفاقية", upload: "ارفع ملف الاتفاقية PDF" },
    en: { doc: "agreement", upload: "Upload agreement PDF" },
  },
} as const;

const TEXT = {
  ar: { pdfOnly: "اختر ملف PDF فقط، وليس صورة.", tooBig: "حجم ملف PDF يجب ألا يتجاوز 5 ميجابايت.", failed: "تعذّر رفع ملف PDF.", retry: "تعذّر رفع الملف. حاول مرة أخرى.", uploading: "جارٍ رفع ملف PDF...", replace: "استبدال ملف PDF", view: (d: string) => `عرض ${d} PDF`, legacy: (d: string) => `عرض ${d} الحالي (صورة سابقة)`, remove: (d: string) => `إزالة ${d}` },
  en: { pdfOnly: "Choose a PDF file only, not an image.", tooBig: "The PDF must not exceed 5 MB.", failed: "Could not upload the PDF.", retry: "Upload failed. Please try again.", uploading: "Uploading PDF...", replace: "Replace PDF", view: (d: string) => `View ${d} PDF`, legacy: (d: string) => `View current ${d} (legacy image)`, remove: (d: string) => `Remove ${d}` },
} as const;

export type DocumentPurpose = keyof typeof LABELS;

export function DocumentUploadButton({
  existingUrl, onUploaded, onRemove, onUploadingChange, purpose = "commercial_register", testId,
}: {
  purpose?: DocumentPurpose;
  testId?: string;
  existingUrl: string;
  onUploaded: (url: string) => void;
  onRemove: () => void;
  onUploadingChange: (uploading: boolean) => void;
}) {
  const inputId = useId();
  const [uploading, setUploading] = useState(false);
  const [filename, setFilename] = useState("");
  const [error, setError] = useState("");
  const { language } = useLanguage();
  const lang = language === "en" ? "en" : "ar";
  const labels = LABELS[purpose][lang];
  const tx = TEXT[lang];
  const isLegacyImage = !!existingUrl && !filename && /\.(png|jpe?g|webp|gif)(\?|$)/i.test(existingUrl);

  async function upload(file: File) {
    setError("");
    if (!/\.pdf$/i.test(file.name) || (file.type && file.type !== "application/pdf")) {
      setError(tx.pdfOnly);
      return;
    }
    if (!file.size || file.size > MAX_BYTES) {
      setError(tx.tooBig);
      return;
    }
    setUploading(true);
    onUploadingChange(true);
    try {
      const response = await fetch("/api/storage/uploads/document", {
        method: "POST",
        headers: { "Content-Type": "application/pdf" },
        body: file,
      });
      const result = await response.json() as { objectPath?: string; error?: string };
      if (!response.ok || !result.objectPath) throw new Error(result.error ?? tx.failed);
      setFilename(file.name);
      onUploaded(`/api/storage${result.objectPath}`);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : tx.retry);
    } finally {
      setUploading(false);
      onUploadingChange(false);
    }
  }

  return (
    <div className="space-y-2">
      <input
        id={inputId}
        type="file"
        accept=".pdf,application/pdf"
        className="sr-only"
        disabled={uploading}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void upload(file);
        }}
      />
      {existingUrl && (
        <div className="flex items-center gap-3 rounded-xl border bg-primary/5 p-3">
          <FileText className="h-6 w-6 shrink-0 text-primary" />
          <a href={existingUrl} target="_blank" rel="noopener noreferrer"
            className="min-w-0 flex-1 break-all text-sm font-bold text-primary hover:underline">
            <span data-no-translate>{filename || (isLegacyImage ? tx.legacy(labels.doc) : tx.view(labels.doc))}</span>
          </a>
          <button type="button" disabled={uploading} aria-label={tx.remove(labels.doc)}
            onClick={() => { onRemove(); setFilename(""); setError(""); }}
            className="rounded-lg p-2 text-muted-foreground hover:bg-muted">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      <label htmlFor={inputId} data-testid={testId}
        className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed p-5 text-sm font-bold focus-within:ring-2 ${uploading ? "pointer-events-none opacity-60" : "hover:border-primary hover:bg-primary/5"}`}>
        {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5 text-primary" />}
        {uploading ? tx.uploading : existingUrl ? tx.replace : labels.upload}
      </label>
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
