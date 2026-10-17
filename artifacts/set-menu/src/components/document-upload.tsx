import { useId, useState } from "react";
import { FileText, Loader2, Upload, X } from "lucide-react";

const MAX_BYTES = 5 * 1024 * 1024;

const LABELS = {
  commercial_register: { doc: "ملف السجل التجاري", upload: "ارفع ملف السجل التجاري PDF" },
  shop_license: { doc: "رخصة المحل (البلدية)", upload: "ارفع رخصة المحل PDF" },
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
  const labels = LABELS[purpose];
  const isLegacyImage = !!existingUrl && !filename && /\.(png|jpe?g|webp|gif)(\?|$)/i.test(existingUrl);

  async function upload(file: File) {
    setError("");
    if (!/\.pdf$/i.test(file.name) || (file.type && file.type !== "application/pdf")) {
      setError("اختر ملف PDF فقط، وليس صورة.");
      return;
    }
    if (!file.size || file.size > MAX_BYTES) {
      setError("حجم ملف PDF يجب ألا يتجاوز 5 ميجابايت.");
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
      if (!response.ok || !result.objectPath) throw new Error(result.error ?? "تعذّر رفع ملف PDF.");
      setFilename(file.name);
      onUploaded(`/api/storage${result.objectPath}`);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "تعذّر رفع الملف. حاول مرة أخرى.");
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
            {filename || (isLegacyImage ? `عرض ${labels.doc} الحالي (صورة سابقة)` : `عرض ${labels.doc} PDF`)}
          </a>
          <button type="button" disabled={uploading} aria-label={`إزالة ${labels.doc}`}
            onClick={() => { onRemove(); setFilename(""); setError(""); }}
            className="rounded-lg p-2 text-muted-foreground hover:bg-muted">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      <label htmlFor={inputId} data-testid={testId}
        className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed p-5 text-sm font-bold focus-within:ring-2 ${uploading ? "pointer-events-none opacity-60" : "hover:border-primary hover:bg-primary/5"}`}>
        {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5 text-primary" />}
        {uploading ? "جارٍ رفع ملف PDF..." : existingUrl ? "استبدال ملف PDF" : labels.upload}
      </label>
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
