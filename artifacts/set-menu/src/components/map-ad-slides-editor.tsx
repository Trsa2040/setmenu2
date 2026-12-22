import { Images, Plus, Trash2 } from "lucide-react";
import { ImageUploadButton } from "@/components/image-upload";

export interface MapAdSlideDraft {
  imageUrl: string;
  title: string;
  titleEn: string;
  description: string;
  descriptionEn: string;
}

interface MapAdSlidesEditorProps {
  slides: MapAdSlideDraft[];
  onChange: (next: MapAdSlideDraft[]) => void;
  en?: boolean;
}

export function MapAdSlidesEditor({ slides, onChange, en = false }: MapAdSlidesEditorProps) {
  const maxExtraSlides = 9; // + 1 main slide = 10 total

  const addSlide = () => {
    if (slides.length >= maxExtraSlides) return;
    onChange([...slides, { imageUrl: "", title: "", titleEn: "", description: "", descriptionEn: "" }]);
  };

  const updateSlide = (idx: number, patch: Partial<MapAdSlideDraft>) => {
    onChange(slides.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
  };

  const removeSlide = (idx: number) => {
    onChange(slides.filter((_, i) => i !== idx));
  };

  return (
    <div
      data-testid="map-ad-slides-editor"
      className="rounded-2xl border border-primary/20 bg-primary/[0.03] p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Images className="h-4 w-4 text-primary shrink-0" />
          <div>
            <p className="text-xs sm:text-sm font-black text-foreground">
              {en
                ? "Additional Slides for Map Ad (Optional)"
                : "إعلانات / صور إضافية داخل نفس إعلان الخريطة (اختياري)"}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {en
                ? "Add multiple images with their own descriptions inside one Map Ad (up to 10 slides total)."
                : "يمكنك إضافة أكثر من صورة مع وصف مستقل لكل صورة داخل إعلان الخريطة الواحد (حتى 10 شرائح إجمالاً)."}
            </p>
          </div>
        </div>
        <button
          type="button"
          data-testid="button-add-map-ad-slide"
          disabled={slides.length >= maxExtraSlides}
          onClick={addSlide}
          className="h-8 px-3 rounded-xl bg-primary text-primary-foreground text-xs font-black inline-flex items-center gap-1.5 hover:bg-primary/90 transition-colors disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" />
          {en ? "Add slide" : "إضافة صورة ووصف"}
        </button>
      </div>

      {slides.length > 0 && (
        <div className="space-y-3 pt-1">
          {slides.map((slide, idx) => (
            <div
              key={idx}
              data-testid={`map-ad-slide-${idx + 2}`}
              className="rounded-xl border bg-background p-3.5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-primary">
                  {en ? `Slide #${idx + 2}` : `شريحة الإعلان #${idx + 2}`}
                </span>
                <button
                  type="button"
                  onClick={() => removeSlide(idx)}
                  className="h-7 px-2 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 text-[11px] font-bold inline-flex items-center gap-1 transition-colors"
                >
                  <Trash2 className="h-3 w-3" />
                  {en ? "Remove" : "حذف"}
                </button>
              </div>

              <ImageUploadButton
                existingUrl={slide.imageUrl}
                onUploaded={(url) => updateSlide(idx, { imageUrl: url })}
                onRemove={() => updateSlide(idx, { imageUrl: "" })}
                label={en ? `Upload slide #${idx + 2} image` : `ارفع صورة الشريحة #${idx + 2}`}
                required
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  dir="rtl"
                  lang="ar"
                  maxLength={100}
                  value={slide.title}
                  onChange={(e) => updateSlide(idx, { title: e.target.value })}
                  placeholder={en ? "Slide title (Arabic, optional)" : "عنوان الشريحة (اختياري)"}
                  className="h-9 rounded-xl border bg-background px-3 text-xs"
                />
                <input
                  type="text"
                  dir="ltr"
                  lang="en"
                  maxLength={100}
                  value={slide.titleEn}
                  onChange={(e) => updateSlide(idx, { titleEn: e.target.value })}
                  placeholder="Slide title (English, optional)"
                  className="h-9 rounded-xl border bg-background px-3 text-xs"
                />
                <textarea
                  rows={2}
                  dir="rtl"
                  lang="ar"
                  maxLength={300}
                  value={slide.description}
                  onChange={(e) => updateSlide(idx, { description: e.target.value })}
                  placeholder={en ? "Description shown inside the image (Arabic)" : "وصف الإعلان الظاهر داخل الصورة (عربي)"}
                  className="rounded-xl border bg-background p-2.5 text-xs resize-none"
                />
                <textarea
                  rows={2}
                  dir="ltr"
                  lang="en"
                  maxLength={300}
                  value={slide.descriptionEn}
                  onChange={(e) => updateSlide(idx, { descriptionEn: e.target.value })}
                  placeholder="Description shown inside the image (English)"
                  className="rounded-xl border bg-background p-2.5 text-xs resize-none"
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
