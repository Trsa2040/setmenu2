import { useRef, useState, useCallback } from "react";
import { useSecureImageUpload } from "@/hooks/use-secure-image-upload";
import { Upload, X, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { processImageForUpload } from "@/lib/image-process";
import type { ImageUploadPurpose } from "@/hooks/use-secure-image-upload";
import { PreviewImage } from "@/components/image-preview";
import { ImageGuidance } from "@/components/image-guidance";
import { useLanguage } from "@/lib/i18n";

export function ImageUploadButton({
  onUploaded,
  existingUrl,
  onRemove,
  onUploadStart,
  label,
  required,
  compact,
  aspectRatio,
  maxWidth = 1200,
  maxHeight = 1200,
  fit = "contain",
  purpose = "logo",
}: {
  onUploaded: (url: string) => void;
  existingUrl?: string;
  onRemove?: () => void;
  onUploadStart?: () => void;
  label?: string;
  required?: boolean;
  compact?: boolean;
  aspectRatio?: number;
  maxWidth?: number;
  maxHeight?: number;
  fit?: "cover" | "contain";
  purpose?: ImageUploadPurpose;
}) {
  const { t } = useLanguage();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const { uploadFile, isUploading, progress } = useSecureImageUpload();
  const { toast } = useToast();

  const handleFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith("image/")) {
        toast({ title: "يرجى رفع صورة فقط", variant: "destructive" });
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast({ title: t("حجم الصورة كبير جداً"), description: t("الحد الأقصى لحجم الصورة 5 ميجابايت"), variant: "destructive" });
        return;
      }
      try {
        onUploadStart?.();
        const processed = await processImageForUpload(file, { maxWidth, maxHeight });
        const res = await uploadFile(processed, purpose);
        if (res) onUploaded(`/api/storage/objects${res.objectPath.replace(/^\/objects/, "")}`);
        else toast({ title: "فشل رفع الصورة، حاول مرة أخرى", variant: "destructive" });
      } catch {
        toast({ title: "فشل معالجة الصورة", variant: "destructive" });
      }
    },
    [uploadFile, onUploaded, onUploadStart, toast, maxWidth, maxHeight, purpose, t]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const file = e.dataTransfer.files?.[0];
      if (file) void handleFile(file);
    },
    [handleFile]
  );

  if (existingUrl) {
    return (
      <div className={compact ? "max-w-48 space-y-2" : "space-y-2"}>
      <div className={cn("relative rounded-xl overflow-hidden border", compact ? "h-24 w-24" : "h-36 w-full")} style={aspectRatio ? { aspectRatio } : undefined}>
        {existingUrl.endsWith(".pdf") ? (
          <a href={existingUrl} target="_blank" rel="noopener noreferrer"
            className="flex h-full items-center justify-center p-3 text-sm font-bold text-primary underline">
            تحميل ملف السجل التجاري PDF
          </a>
        ) : <PreviewImage
          src={existingUrl}
          alt="uploaded"
          className={cn(
            "w-full h-full",
            fit === "contain" ? "object-contain bg-white p-3" : "object-cover",
          )}
        />}
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="absolute top-1 left-1 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>
      <ImageGuidance />
      </div>
    );
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFile(f);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        disabled={isUploading}
        className={cn(
          "relative flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed transition-all overflow-hidden",
          compact ? "h-24 w-24" : "w-full h-36",
          isDragging
            ? "border-primary bg-primary/10 scale-[1.02]"
            : "border-border/60 bg-muted/30 hover:border-primary/50 hover:bg-primary/5",
          "disabled:opacity-60"
        )}
      >
        {/* Progress bar */}
        {isUploading && (
          <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-primary/20">
            <div
              className="h-full bg-primary transition-all duration-500 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}

        {isUploading ? (
          <>
            <Loader2 className="h-5 w-5 text-primary animate-spin" />
            <span className="text-xs text-primary font-bold">{progress}%</span>
          </>
        ) : isDragging ? (
          <>
            <Upload className="h-6 w-6 text-primary" />
            <span className="text-xs text-primary font-bold">أفلت الصورة هنا</span>
          </>
        ) : (
          <>
            <Upload className="h-5 w-5 text-muted-foreground" />
            {label && (
              <span className="text-xs text-muted-foreground text-center px-2">
                {label}
                {required && " *"}
              </span>
            )}
            {!compact && (
              <span className="text-[10px] text-muted-foreground/50">أو اسحب وأفلت</span>
            )}
          </>
        )}
      </button>
      <ImageGuidance />
    </>
  );
}

export function MultiImageUpload({
  urls,
  onChange,
  label,
  required,
  aspectRatio,
  maxWidth,
  maxHeight,
}: {
  urls: string[];
  onChange: (urls: string[]) => void;
  label?: string;
  required?: boolean;
  aspectRatio?: number;
  maxWidth?: number;
  maxHeight?: number;
}) {
  return (
    <div className="space-y-2">
      {label && (
        <label className="text-xs font-bold text-muted-foreground">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        {urls.map((url, i) => (
          <ImageUploadButton
            key={i}
            existingUrl={url}
            onUploaded={() => {}}
            onRemove={() => onChange(urls.filter((_, j) => j !== i))}
            compact
            aspectRatio={aspectRatio}
            maxWidth={maxWidth}
            maxHeight={maxHeight}
          />
        ))}
        <ImageUploadButton
          onUploaded={(url) => onChange([...urls, url])}
          compact
          label="إضافة"
          aspectRatio={aspectRatio}
          maxWidth={maxWidth}
          maxHeight={maxHeight}
        />
      </div>
      {urls.length === 0 && required && (
        <p className="text-xs text-muted-foreground">يجب رفع صورة واحدة على الأقل</p>
      )}
    </div>
  );
}
