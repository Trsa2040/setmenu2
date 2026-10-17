import { useState } from "react";
import { ExternalLink, FileText } from "lucide-react";

/**
 * Shows a regulatory document. PDFs (or anything that fails to render as an image)
 * get a clear open/download action; legacy image uploads keep their inline preview.
 */
export function RegulatoryDocPreview({ url, label, testId }: { url: string; label: string; testId?: string }) {
  const [notImage, setNotImage] = useState(() => /\.pdf(\?|#|$)/i.test(url));
  if (notImage) {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" data-testid={testId}
        className="flex items-center gap-3 rounded-xl border bg-white p-3 hover:border-primary/50 hover:bg-primary/5 transition-colors">
        <span className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
          <FileText className="h-5 w-5 text-primary" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold">{label}</span>
          <span className="block text-[11px] text-muted-foreground">ملف PDF</span>
        </span>
        <span className="flex items-center gap-1 text-xs font-bold text-primary shrink-0">
          فتح <ExternalLink className="h-3.5 w-3.5" />
        </span>
      </a>
    );
  }
  return (
    <div>
      <a href={url} target="_blank" rel="noopener noreferrer" data-testid={testId}>
        <img src={url} alt={label} onError={() => setNotImage(true)} className="w-full max-h-48 object-contain rounded-xl border bg-white" />
      </a>
      <a href={url} target="_blank" rel="noopener noreferrer"
        className="mt-2 flex items-center gap-1.5 text-xs text-primary font-bold underline underline-offset-2">
        <ExternalLink className="h-3.5 w-3.5" /> فتح {label} في تبويب جديد
      </a>
    </div>
  );
}
