import { useEffect, useRef, useState, type ImgHTMLAttributes } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useLanguage } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type PreviewSource = { url: string; alt: string };

/** Portal, focus trap, Escape dismissal and scroll locking are supplied by Radix. */
export function ImageLightbox({ images, startIdx = 0, onClose }: {
  images: PreviewSource[]; startIdx?: number; onClose: () => void;
}) {
  const { language } = useLanguage();
  const [index, setIndex] = useState(Math.min(startIdx, Math.max(0, images.length - 1)));
  const touchStart = useRef<number | null>(null);
  const move = (offset: number) => setIndex((i) => (i + offset + images.length) % images.length);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        setIndex((i) => (i + (event.key === "ArrowLeft" ? -1 : 1) + images.length) % images.length);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [images.length]);
  if (!images.length) return null;
  const image = images[index];
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent data-testid="image-lightbox" onClick={(event) => event.stopPropagation()} className="!fixed !inset-0 !translate-x-0 !translate-y-0 !max-w-none !w-screen !h-[100dvh] !rounded-none !border-0 bg-black/95 p-4 sm:p-12 text-white [&>button]:bg-white/20 [&>button]:text-white">
        <DialogTitle className="sr-only">{language === "en" ? "Full-size image preview" : "معاينة الصورة بالحجم الكامل"}</DialogTitle>
        <DialogDescription className="sr-only">{language === "en" ? "Press Escape to close. Use arrow keys or swipe to browse." : "اضغط Escape للإغلاق، واستخدم الأسهم أو اسحب للتنقل."}</DialogDescription>
        <div className="absolute inset-0 flex items-center justify-center p-4 sm:p-12" onClick={onClose}
          onTouchStart={(e) => { touchStart.current = e.touches[0]?.clientX ?? null; }}
          onTouchEnd={(e) => {
            if (touchStart.current !== null && images.length > 1) {
              const delta = (e.changedTouches[0]?.clientX ?? touchStart.current) - touchStart.current;
              if (Math.abs(delta) > 50) move(delta < 0 ? 1 : -1);
            }
            touchStart.current = null;
          }}>
          <img src={image.url} alt={image.alt} data-no-translate className="max-w-full max-h-full object-contain touch-pinch-zoom select-none" onClick={(e) => e.stopPropagation()} />
        </div>
        {images.length > 1 && <>
          <span className="absolute top-4 left-1/2 -translate-x-1/2" dir="ltr">{index + 1} / {images.length}</span>
          <button type="button" onClick={() => move(-1)} aria-label={language === "en" ? "Previous image" : "الصورة السابقة"} className="absolute left-2 top-1/2 rounded-full bg-black/60 p-3"><ChevronLeft /></button>
          <button type="button" onClick={() => move(1)} aria-label={language === "en" ? "Next image" : "الصورة التالية"} className="absolute right-2 top-1/2 rounded-full bg-black/60 p-3"><ChevronRight /></button>
        </>}
      </DialogContent>
    </Dialog>
  );
}

/** Keeps the image's layout; activation never navigates an enclosing venue card. */
export function PreviewImage({ className, src, alt = "", ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  const [open, setOpen] = useState(false);
  const { language } = useLanguage();
  const trigger = useRef<HTMLImageElement>(null);
  const close = () => {
    setOpen(false);
    requestAnimationFrame(() => trigger.current?.focus());
  };
  return <>
    <img {...props} ref={trigger} src={src} alt={alt} role="button" tabIndex={0}
      aria-label={language === "en" ? `Preview image: ${alt}` : `معاينة الصورة: ${alt}`}
      className={cn(className, "cursor-zoom-in focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary")}
      onClick={(event) => { event.preventDefault(); event.stopPropagation(); setOpen(true); }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault(); event.stopPropagation(); setOpen(true);
        }
      }} />
    {open && typeof src === "string" && <ImageLightbox images={[{ url: src, alt }]} onClose={close} />}
  </>;
}
