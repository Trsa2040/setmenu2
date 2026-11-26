import { useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { Ad, MealPackage } from "@workspace/api-client-react";
import { useLanguage } from "@/lib/i18n";
import { useCurrency } from "@/lib/currency-context";
import { noTranslate } from "@/lib/branch-locale";
import { clampIndex, isPopulatedPackage, keyStep, packageText, swipeStep, visitorText } from "@/lib/visitor-packages";
import { cn } from "@/lib/utils";

const MEAL_LABELS: Record<string, string> = {
  breakfast: "فطور",
  lunch: "غداء",
  dinner: "عشاء",
  evening: "قهوة مساء",
  coffee: "قهوة",
  offer: "عروض خاصة",
};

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
        <DialogPrimitive.Overlay className="fixed inset-0 z-[60] bg-black/20 backdrop-blur-sm" />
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
              className="relative shrink-0 select-none pointer-events-auto"
              style={{ aspectRatio, width: `min(100vw, ${aspectRatio * 100}dvh)`, maxWidth: "100%", maxHeight: "100dvh" }}
              onTouchStart={(e) => { const p = e.touches[0]; touch.current = { x: p.clientX, y: p.clientY }; }}
              onTouchEnd={(e) => {
                const s = touch.current; touch.current = null;
                if (!s) return;
                const p = e.changedTouches[0];
                const step = swipeStep(p.clientX - s.x, p.clientY - s.y, dir);
                if (step) go(step);
              }}
            >
              <img data-testid={`img-package-full-${image.id}`} src={image.url} alt={image.alt} onLoad={(event) => { const img = event.currentTarget; if (img.naturalWidth > 0 && img.naturalHeight > 0) setAspectRatio(img.naturalWidth / img.naturalHeight); }} className="absolute inset-0 h-full w-full object-contain" />
              <DialogPrimitive.Close data-testid="button-close-package-viewer" aria-label={en ? "Close" : "إغلاق"} className="absolute z-10 top-3 end-3 h-11 w-11 rounded-full bg-white/90 flex items-center justify-center hover:bg-white">
                <X className="h-5 w-5 text-gray-800" />
              </DialogPrimitive.Close>
              {images.length > 1 && <span data-testid="text-package-counter" className="absolute z-10 top-4 start-4 text-sm font-bold text-white tabular-nums [text-shadow:0_1px_3px_black]" dir="ltr">{index + 1} / {images.length}</span>}
              <div data-testid="zoom-image-details" className="absolute bottom-0 inset-x-0 max-h-[45%] overflow-y-auto overscroll-contain px-5 py-3 text-white [scrollbar-width:none] [text-shadow:0_1px_3px_black,0_0_4px_black]" dir={dir} {...noTranslate}>
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 font-black text-2xl sm:text-3xl break-words">{image.alt}</p>
                  {image.displayPrice && <span className="shrink-0 whitespace-nowrap text-2xl sm:text-3xl font-black">{image.displayPrice}</span>}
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
export function PackageCardRow({ packages, mealType, onOpen, labelMode = "meal" }: { packages: MealPackage[]; mealType: string; onOpen: (index: number) => void; labelMode?: "meal" | "title" }) {
  const { language, t } = useLanguage();
  const { formatPrice } = useCurrency();
  const mealLabel = t(MEAL_LABELS[mealType] ?? mealType);
  const categoryPackages = packages.filter((pkg) => pkg.mealType === mealType && isPopulatedPackage(pkg));
  const packageCount = categoryPackages.length;
  const countLabel = `${packageCount} ${language === "en" ? "packages" : "باقات"}`;
  const pkg = categoryPackages[0];
  if (!pkg) return null;
  const text = packageText(pkg, language);
  const overlayLabel = labelMode === "title" ? text.title : mealLabel;
  const backCards = categoryPackages.slice(1, 3);
  const stackOffset = backCards.length * 6;
  return (
    <div data-testid={`package-stack-${mealType}`} dir={language === "en" ? "ltr" : "rtl"} className="relative snap-start shrink-0 self-start" style={{ width: 200 + stackOffset, height: 200 * 4 / 3 + stackOffset }}>
      {backCards.map((back, index) => (
        <div key={back.id} data-testid="package-stack-back" aria-hidden="true" className={cn("absolute overflow-hidden border border-gray-200 bg-white shadow-sm pointer-events-none", labelMode === "title" ? "rounded-[1.5rem]" : "rounded-[1.25rem]")} style={{ width: 200, aspectRatio: "3/4", insetInlineStart: (index + 1) * 6, top: (index + 1) * 6, zIndex: 2 - index }}>
          <img src={back.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover opacity-70" />
        </div>
      ))}
          <button
            key={pkg.id}
            type="button"
            data-testid={`card-package-${pkg.id}`}
            onClick={(event) => { event.currentTarget.focus(); onOpen(packages.indexOf(pkg)); }}
            aria-label={`${mealLabel}: ${text.title}${packageCount > 1 ? ` — ${countLabel}` : ""}`}
            aria-haspopup="dialog"
            className={cn("absolute top-0 start-0 z-10 overflow-hidden text-start align-top focus:outline-none focus-visible:ring-2 focus-visible:ring-primary", labelMode === "title" ? "rounded-[1.5rem] shadow-lg" : "rounded-[1.25rem]")}
            style={{ width: 200, aspectRatio: "3/4" }}
          >
              <img src={pkg.imageUrl} alt={overlayLabel} loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
              {packageCount > 1 && (
                <span
                  data-testid={`badge-package-count-${pkg.id}`}
                  dir={language === "en" ? "ltr" : "rtl"}
                  className="pointer-events-none absolute top-3 start-3 z-10 max-w-[calc(100%-1.5rem)] whitespace-nowrap text-xs font-semibold text-white [text-shadow:0_1px_3px_black,0_0_4px_black]"
                  {...noTranslate}
                >
                  <span className="whitespace-nowrap"><bdi dir="ltr" className="tabular-nums">{packageCount}</bdi> {language === "en" ? "packages" : "باقات"}</span>
                </span>
              )}
              <div
                className="absolute inset-0 pointer-events-none"
                style={{ background: labelMode === "title" ? "linear-gradient(to top, rgba(0,0,0,0.7) 0%, rgba(0,0,0,0.2) 50%, transparent 75%)" : "linear-gradient(to top, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.15) 45%, transparent 70%)" }}
              />
              <div data-testid={`package-image-overlay-${pkg.id}`} className="absolute bottom-0 left-0 right-0 max-h-[70%] space-y-1 overflow-y-auto overscroll-contain px-4 pb-3 [scrollbar-width:none] [text-shadow:0_1px_3px_rgba(0,0,0,0.95)]" dir={language === "en" ? "ltr" : "rtl"}>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="min-w-0 font-bold text-white text-sm leading-snug drop-shadow-md break-words" {...(labelMode === "title" ? noTranslate : {})}>{overlayLabel}</p>
                  <span className="font-bold text-white text-sm leading-snug drop-shadow whitespace-nowrap shrink-0">{formatPrice(Number(pkg.price), pkg.currencyCode)}</span>
                </div>
                {labelMode === "meal" && <p className="font-semibold text-white text-xs leading-relaxed break-words" {...noTranslate}>{text.title}</p>}
                {text.description && <p className="text-white/95 text-[11px] leading-relaxed whitespace-pre-line break-words drop-shadow" {...noTranslate}>{text.description}</p>}
                {text.components && <p className="text-white/90 text-[11px] leading-relaxed whitespace-pre-line break-words drop-shadow" {...noTranslate}>{text.components}</p>}
              </div>
          </button>
    </div>
  );
}

/** Localized ad details overlay the original image frame without a separate information strip. */
export function VisitorAdCard({ ad, accent = "primary", venueDetail = false }: { ad: Ad; accent?: "primary" | "amber"; venueDetail?: boolean }) {
  const { language } = useLanguage();
  const [zoomed, setZoomed] = useState(false);
  const title = visitorText(ad.title, ad.titleEn, language);
  const description = visitorText(ad.description, ad.descriptionEn, language);
  return (
    <>
    <button type="button"
      disabled={!ad.imageUrl}
      onClick={(event) => { event.currentTarget.focus(); setZoomed(true); }}
      aria-label={`${language === "en" ? "Enlarge image" : "تكبير الصورة"}: ${title}`}
      data-testid={`card-ad-${ad.id}`}
      className={cn("block w-full text-start shrink-0 snap-start cursor-pointer overflow-hidden bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary", venueDetail ? "rounded-[1.5rem] shadow-sm border border-amber-100" : "rounded-2xl border border-gray-100 shadow-md md:w-[calc(100%-2rem)] md:rounded-[1.25rem]")}
    >
      <div className={cn("relative w-full overflow-hidden", venueDetail ? "h-40" : "aspect-[16/7] md:aspect-[406/136]")}>
        {ad.imageUrl ? (
          <img src={ad.imageUrl} alt={title} loading="lazy" className={cn("w-full h-full object-cover", !venueDetail && "hover:scale-[1.02] transition-transform duration-300")} />
        ) : (
          <div className={cn("w-full h-full flex items-center px-5 hover:opacity-95 transition-opacity", accent === "amber" ? "bg-gradient-to-l from-amber-600/80 to-amber-400" : "bg-gradient-to-l from-primary/80 to-orange-400")}>
          </div>
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
      <div data-testid={`ad-image-overlay-${ad.id}`} className="absolute bottom-0 inset-x-0 max-h-[85%] overflow-y-auto overscroll-contain flex flex-col gap-1 px-4 py-3 text-white [scrollbar-width:none] [text-shadow:0_1px_3px_rgba(0,0,0,0.95)]" dir={language === "en" ? "ltr" : "rtl"} {...noTranslate}>
        <div className="flex items-start justify-between gap-3">
          <p data-testid={`text-ad-title-${ad.id}`} className="min-w-0 font-bold text-base leading-snug break-words">{title}</p>
        </div>
        {description && <p data-testid={`text-ad-description-${ad.id}`} className="whitespace-pre-line break-words text-sm leading-relaxed text-white/95">{description}</p>}
      </div>
      </div>
    </button>
    {zoomed && <PhotoViewer images={[{id: ad.id, url: ad.imageUrl || "", alt: title, description}]} onClose={() => setZoomed(false)} />}
    </>
  );
}
