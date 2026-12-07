import { useCallback, useState, type ImgHTMLAttributes, type ReactNode } from "react";
import { ImageIcon, ImageOff } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type VisitorImageProps = ImgHTMLAttributes<HTMLImageElement> & {
  frameClassName?: string;
  overlay?: ReactNode;
  compact?: boolean;
};

/** A source change starts a fresh loading state, including when React reuses a card. */
export function VisitorImage(props: VisitorImageProps) {
  return <ImageFrame key={props.src} {...props} />;
}

function ImageFrame({ frameClassName, overlay, compact = false, className, onLoad, onError, src, alt = "", loading = "lazy", ...props }: VisitorImageProps) {
  const { language } = useLanguage();
  const [state, setState] = useState<"loading" | "ready" | "error">(src ? "loading" : "error");
  const imageRef = useCallback((image: HTMLImageElement | null) => {
    // Cached images may have completed before React attaches load listeners.
    if (image?.complete) setState(image.naturalWidth > 0 ? "ready" : "error");
  }, []);
  const failed = state === "error";
  const label = language === "en"
    ? failed ? "Image unavailable" : "Loading image"
    : failed ? "تعذر تحميل الصورة" : "جارٍ تحميل الصورة";
  const Icon = failed ? ImageOff : ImageIcon;

  return (
    <div data-visitor-image-state={state} className={cn("relative h-full w-full overflow-hidden", frameClassName)}>
      <img
        {...props}
        ref={imageRef}
        src={src}
        alt={alt}
        loading={loading}
        className={cn("h-full w-full", className)}
        onLoad={(event) => { setState("ready"); onLoad?.(event); }}
        onError={(event) => { setState("error"); onError?.(event); }}
      />
      {state !== "ready" && (
        <div
          role="status"
          aria-label={label}
          className={cn("pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 px-2 text-center", compact ? "bg-gray-100 text-gray-600" : "bg-gray-800 text-white")}
        >
          <Icon aria-hidden="true" className={compact ? "h-5 w-5" : "h-7 w-7"} />
          {!compact && <span className="text-xs font-medium">{label}</span>}
        </div>
      )}
      {state === "ready" && overlay}
    </div>
  );
}
