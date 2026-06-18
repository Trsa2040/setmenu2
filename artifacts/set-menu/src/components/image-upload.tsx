import { useRef } from "react";
import { useUpload } from "@workspace/object-storage-web";
import { Upload, X, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

export function ImageUploadButton({
  onUploaded,
  existingUrl,
  onRemove,
  label,
  required,
  compact,
}: {
  onUploaded: (url: string) => void;
  existingUrl?: string;
  onRemove?: () => void;
  label?: string;
  required?: boolean;
  compact?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { uploadFile, isUploading, progress } = useUpload();
  const { toast } = useToast();

  const handleFile = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast({ title: "يرجى رفع صورة فقط", variant: "destructive" });
      return;
    }
    const res = await uploadFile(file);
    if (res) onUploaded(`/api/storage/objects${res.objectPath.replace(/^\/objects/, "")}`);
    else toast({ title: "فشل رفع الصورة، حاول مرة أخرى", variant: "destructive" });
  };

  if (existingUrl) {
    return (
      <div className={cn("relative rounded-xl overflow-hidden border", compact ? "h-24 w-24" : "h-36 w-full")}>
        <img src={existingUrl} alt="uploaded" className="w-full h-full object-cover" />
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
        disabled={isUploading}
        className={cn(
          "flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed transition-all",
          compact ? "h-24 w-24" : "w-full h-36",
          "border-border/60 bg-muted/30 hover:border-primary/50 hover:bg-primary/5 disabled:opacity-60"
        )}
      >
        {isUploading ? (
          <>
            <Loader2 className="h-5 w-5 text-primary animate-spin" />
            <span className="text-xs text-muted-foreground">{progress}%</span>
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
          </>
        )}
      </button>
    </>
  );
}

export function MultiImageUpload({
  urls,
  onChange,
  label,
  required,
}: {
  urls: string[];
  onChange: (urls: string[]) => void;
  label?: string;
  required?: boolean;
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
          />
        ))}
        <ImageUploadButton
          onUploaded={(url) => onChange([...urls, url])}
          compact
          label="إضافة"
        />
      </div>
      {urls.length === 0 && required && (
        <p className="text-xs text-muted-foreground">يجب رفع صورة واحدة على الأقل</p>
      )}
    </div>
  );
}
