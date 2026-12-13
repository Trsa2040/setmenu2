import { useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { Ad, MealPackage } from "@workspace/api-client-react";
import { useLanguage } from "@/lib/i18n";
import { useCurrency } from "@/lib/currency-context";
import { noTranslate } from "@/lib/branch-locale";
import { clampIndex, isPopulatedPackage, keyStep, packageText, swipeStep, visitorText } from "@/lib/visitor-packages";
import { cn } from "@/lib/utils";
import { VisitorImage } from "@/components/visitor-image";

export type PackageGroupSelection = {
  packages: MealPackage[];
  index: number;
  mealType: string;
  venueId: number;
  venueName: string;
};

/** Full-screen accessible viewer for a venue's packages in one category. Radix handles focus trap, restore and scroll lock. */
export function PackageViewer({ selection, onClose }: { selection: PackageGroupSelection | null; onClose: () => void }) {
  const { language } = useLanguage();
  const { formatPrice } = useCurrency();
  if (!selection) return null;
  const images = selection.packages.map((pkg) => {
    const text = packageText(pkg, language);
    return { id: pkg.id, url: pkg.imageUrl, alt: text.title, description: text.description, components: text.components, displayPrice: formatPrice(Number(pkg.price), pkg.currencyCode) };
  });
  return <PhotoViewer key={`${selection.venueId}-${selection.mealType}-${selection.index}`} images={images} initialIndex={selection.index} onClose={onClose} />;
}

type ViewerImage = { id: number; url: string; alt: string; description?: string; components?: string; displayPrice?: string };

/** Image-only zoom: never embeds a venue page or navigates away from the current page. */
function PhotoViewer({ images, initialIndex = 0, onClose }: { images: ViewerImage[]; initialIndex?: number; onClose: () => void }) {
  const { language, direction } = useLanguage();
  const [index, setIndex] = useState(() => clampIndex(initialIndex, images.length));
  const [aspectRatio, setAspectRatio] = useState(1);
  // This dialog has multiple external launch buttons rather than one Radix Trigger.
  const opener = useRef(typeof document !== "undefined" ? document.activeElement as HTMLElement | null : null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const dir: "rtl" | "ltr" = direction === "ltr" ? "ltr" : "rtl";

  const image = images[clampIndex(index, images.length)];
  if (!image) return null;
  const en = language === "en";
  const go = (step: number) => setIndex((i) => clampIndex(i + step, images.length));
  const hasPrev = index > 0;
  const hasNext = index < images.length - 1;
  const PrevIcon = dir === "rtl" ? ChevronRight : ChevronLeft;
  const NextIcon = dir === "rtl" ? ChevronLeft : ChevronRight;

  return (
    <DialogPrimitive.Root open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[60] bg-black/95" />
        <DialogPrimitive.Content
          dir={dir}
          data-testid="dialog-package-viewer"
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => { event.preventDefault(); if (opener.current?.isConnected) opener.current.focus(); }}
          onKeyDown={(e) => { const s = keyStep(e.key, dir); if (s) { e.preventDefault(); go(s); } }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-transparent outline-none pointer-events-none"
        >
          <DialogPrimitive.Title className="sr-only" {...noTranslate}>{image.alt || (en ? "Enlarged image" : "الصورة المكبرة")}</DialogPrimitive.Title>
            <div
              data-testid="package-viewer-frame"
              className="relative shrink-0 select-none pointer-events-auto overflow-hidden rounded-xl"
              style={{ aspectRatio, width: `min(calc(100vw - 24px), calc((100dvh - 24px) * ${aspectRatio}), 1100px)`, maxHeight: "calc(100dvh - 24px)" }}
              onTouchStart={(e) => { const p = e.touches[0]; touch.current = { x: p.clientX, y: p.clientY }; }}
              onTouchEnd={(e) => {
                const s = touch.current; touch.current = null;
                if (!s) return;
                const p = e.changedTouches[0];
                const step = swipeStep(p.clientX - s.x, p.clientY - s.y, dir);
                if (step) go(step);
              }}
            >
              <VisitorImage data-testid={`img-package-full-${image.id}`} src={image.url} alt={image.alt} frameClassName="absolute inset-0" onLoad={(event) => { const img = event.currentTarget; if (img.naturalWidth > 0 && img.naturalHeight > 0) setAspectRatio(img.naturalWidth / img.naturalHeight); }} className="object-contain" overlay={<div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[65%] bg-gradient-to-t from-black/90 via-black/45 to-transparent" />} />
              <DialogPrimitive.Close data-testid="button-close-package-viewer" aria-label={en ? "Close" : "إغلاق"} className="absolute z-10 top-3 end-3 h-11 w-11 rounded-full bg-white/90 flex items-center justify-center hover:bg-white">
                <X className="h-5 w-5 text-gray-800" />
              </DialogPrimitive.Close>
              {images.length > 1 && <span data-testid="text-package-counter" className={cn("absolute z-10 top-4 rounded-full bg-black/60 px-3 py-1 text-sm font-bold text-white tabular-nums", dir === "rtl" ? "right-4" : "left-4")} dir="ltr">{index + 1} / {images.length}</span>}
              <div data-testid="zoom-image-details" tabIndex={0} aria-label={en ? "Package details" : "تفاصيل الباقة"} className="absolute bottom-0 inset-x-0 max-h-[45%] overflow-y-auto overscroll-contain px-5 py-4 sm:px-7 sm:py-6 text-white [scrollbar-width:thin] [text-shadow:0_1px_3px_black] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white focus-visible:-outline-offset-2" dir={dir} {...noTranslate}>
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                  <p className="min-w-0 font-black text-2xl sm:text-3xl break-words">{image.alt}</p>
                  {image.displayPrice && <span dir="ltr" className="shrink-0 whitespace-nowrap text-2xl sm:text-3xl font-black tabular-nums">{image.displayPrice}</span>}
                </div>
                {image.description && <p className="mt-1 whitespace-pre-line break-words text-xl sm:text-2xl leading-relaxed">{image.description}</p>}
                {image.components && <p className="mt-1 whitespace-pre-line break-words text-xl sm:text-2xl leading-relaxed">{image.components}</p>}
              </div>
              {images.length > 1 && (
                <>
                  <button data-testid="button-package-prev" type="button" onClick={() => go(-1)} disabled={!hasPrev} aria-label={en ? "Previous package" : "الباقة السابقة"}
                    className="absolute top-1/2 start-3 -translate-y-1/2 h-11 w-11 rounded-full bg-white/90 flex items-center justify-center shadow disabled:opacity-30">
                    <PrevIcon className="h-5 w-5 text-gray-800" />
                  </button>
                  <button data-testid="button-package-next" type="button" onClick={() => go(1)} disabled={!hasNext} aria-label={en ? "Next package" : "الباقة التالية"}
                    className="absolute top-1/2 end-3 -translate-y-1/2 h-11 w-11 rounded-full bg-white/90 flex items-center justify-center shadow disabled:opacity-30">
                    <NextIcon className="h-5 w-5 text-gray-800" />
                  </button>
                </>
              )}
            </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** Keep the original photo frame; details stay on the photo, never in a separate strip. */
export function PackageCardRow({ packages, mealType, onOpen, labelMode = "meal", responsive = false }: { packages: MealPackage[]; mealType: string; onOpen: (index: number) => void; labelMode?: "meal" | "title"; responsive?: boolean }) {
  const { language } = useLanguage();
  const { formatPrice } = useCurrency();
  const categoryPackages = packages.filter((pkg) => pkg.mealType === mealType && isPopulatedPackage(pkg));
  const packageCount = categoryPackages.length;
  const countLabel = `${packageCount} ${language === "en" ? "packages" : "باقات"}`;
  const pkg = categoryPackages[0];
  if (!pkg) return null;
  const text = packageText(pkg, language);
  const summary = [text.description, text.components].filter(Boolean).join(" · ");
  const overlayLabel = text.title;
  const backCards = categoryPackages.slice(1, 3);
  const stackOffset = backCards.length * 6;
  const cardScrim = "linear-gradient(to top, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.65) 22%, rgba(0,0,0,0.25) 48%, transparent 72%)";
  return (
    <div data-testid={`package-stack-${mealType}`} dir={language === "en" ? "ltr" : "rtl"} className={cn("relative snap-start shrink-0 self-start", responsive && "w-[200px] aspect-[3/4] md:w-full")} style={responsive ? undefined : { width: 200 + stackOffset, height: 200 * 4 / 3 + stackOffset }}>
      {backCards.map((back, index) => (
        <div key={back.id} data-testid="package-stack-back" aria-hidden="true" className={cn("absolute overflow-hidden border border-black/15 bg-neutral-900 shadow-sm pointer-events-none", labelMode === "title" ? "rounded-[1.5rem]" : "rounded-[1.25rem]")} style={{ width: 200, aspectRatio: "3/4", insetInlineStart: (index + 1) * 6, top: (index + 1) * 6, zIndex: 2 - index }}>
          <img src={back.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover brightness-90" />
          <div aria-hidden="true" className="absolute inset-0 pointer-events-none" style={{ background: cardScrim }} />
        </div>
      ))}
          <button
            key={pkg.id}
            type="button"
            data-testid={`card-package-${pkg.id}`}
            onClick={(event) => { event.currentTarget.focus(); onOpen(packages.indexOf(pkg)); }}
            aria-label={`${text.title}${packageCount > 1 ? ` — ${countLabel}` : ""}`}
            aria-haspopup="dialog"
            className={cn("absolute top-0 start-0 z-10 overflow-hidden text-start align-top focus:outline-none focus-visible:ring-2 focus-visible:ring-primary", labelMode === "title" ? "rounded-[1.5rem] shadow-lg" : "rounded-[1.25rem]")}
            style={{ width: responsive ? "100%" : 200, aspectRatio: "3/4" }}
          >
              <VisitorImage
                src={pkg.imageUrl}
                alt={overlayLabel}
                frameClassName="absolute inset-0"
                className="object-cover"
                overlay={<div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none"
                  data-testid={`package-card-scrim-${pkg.id}`}
                  style={{ background: cardScrim }}
                />}
              />
              {packageCount > 1 && (
                <span
                  data-testid={`badge-package-count-${pkg.id}`}
                  dir={language === "en" ? "ltr" : "rtl"}
                  className="pointer-events-none absolute top-3 start-3 z-10 max-w-[calc(100%-1.5rem)] rounded-md bg-black/50 px-2 py-1 whitespace-nowrap text-xs font-semibold text-white [text-shadow:0_1px_3px_black,0_0_4px_black]"
                  {...noTranslate}
                >
                  <span className="whitespace-nowrap"><bdi dir="ltr" className="tabular-nums">{packageCount}</bdi> {language === "en" ? "packages" : "باقات"}</span>
                </span>
              )}
              <div data-testid={`package-image-overlay-${pkg.id}`} className="absolute bottom-0 left-0 right-0 flex flex-col gap-1 px-4 pb-3 pt-2 [text-shadow:0_1px_3px_rgba(0,0,0,0.95)]" dir={language === "en" ? "ltr" : "rtl"}>
                <div data-testid={`package-card-details-${pkg.id}`} className="min-h-0 space-y-1">
                  <p className="font-bold text-white text-sm leading-snug drop-shadow-md break-words line-clamp-2" {...noTranslate}>{overlayLabel}</p>
                  {summary && <p data-testid={`package-card-summary-${pkg.id}`} className="text-white/95 text-[11px] leading-relaxed break-words line-clamp-2" {...noTranslate}>{summary}</p>}
                </div>
                <p data-testid={`text-package-card-price-${pkg.id}`} dir="ltr" className={cn("shrink-0 pt-1 font-bold text-white text-sm leading-snug drop-shadow whitespace-nowrap", language === "en" ? "text-right" : "text-left")}>{formatPrice(Number(pkg.price), pkg.currencyCode)}</p>
              </div>
          </button>
    </div>
  );
}

/** Localized ad details overlay the original image frame without a separate information strip. */
export function VisitorAdCard({ ad, accent = "primary", venueDetail = false }: { ad: Ad; accent?: "primary" | "amber"; venueDetail?: boolean }) {
  const { language } = useLanguage();
  const title = visitorText(ad.title, ad.titleEn, language);
  const description = visitorText(ad.description, ad.descriptionEn, language);
  return (
    <article
      data-testid={`card-ad-${ad.id}`}
      className={cn("block w-full text-start shrink-0 snap-start overflow-hidden bg-white", venueDetail ? "rounded-[1.5rem] shadow-sm border border-gray-200" : "rounded-2xl border border-gray-100 shadow-md md:w-[calc(100%-2rem)] md:rounded-[1.25rem]")}
    >
      <div className={cn("relative w-full overflow-hidden", venueDetail ? "h-40" : "aspect-[16/7] md:aspect-[406/136]")}>
        {ad.imageUrl ? (
          <VisitorImage src={ad.imageUrl} alt={title} className="object-cover" overlay={<div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />} />
        ) : (
          <div className={cn("w-full h-full flex items-center px-5", accent === "amber" ? "bg-gradient-to-l from-primary/90 to-primary/70" : "bg-gradient-to-l from-primary/80 to-primary/60")}>
          </div>
        )}
        {!ad.imageUrl && <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />}
      <div data-testid={`ad-image-overlay-${ad.id}`} className="absolute bottom-0 inset-x-0 max-h-[85%] overflow-y-auto overscroll-contain flex flex-col gap-1 px-4 py-3 text-white [scrollbar-width:none] [text-shadow:0_1px_3px_rgba(0,0,0,0.95)]" dir={language === "en" ? "ltr" : "rtl"} {...noTranslate}>
        <div className="flex items-start justify-between gap-3">
          <p data-testid={`text-ad-title-${ad.id}`} className="min-w-0 font-bold text-base leading-snug break-words">{title}</p>
        </div>
        {description && <p data-testid={`text-ad-description-${ad.id}`} className="whitespace-pre-line break-words text-sm leading-relaxed text-white/95">{description}</p>}
      </div>
      </div>
    </article>
  );
}
