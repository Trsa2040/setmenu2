import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { MapPin, Megaphone, Save, Star } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { AD_PRICING_QUERY_KEY, getAdPricingApiBase, useAdPricing, type AdPricingConfig } from "@/lib/ad-pricing";
import { normalizeDigits } from "@/lib/billing-format";

interface AdPricingSettingsCardProps {
  en?: boolean;
}

export function AdPricingSettingsCard({ en = false }: AdPricingSettingsCardProps) {
  const { data, isLoading } = useAdPricing();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [form, setForm] = useState({
    prioritySlot1: "150",
    prioritySlot2: "120",
    prioritySlot3: "90",
    priorityNoteAr: "",
    priorityNoteEn: "",
    pageSlot1: "100",
    pageSlot2: "80",
    pageSlot3: "60",
    pageNoteAr: "",
    pageNoteEn: "",
    mapDailyPrice: "75",
    mapNoteAr: "",
    mapNoteEn: "",
  });

  useEffect(() => {
    if (!data) return;
    setForm({
      prioritySlot1: String(data.priority.slot1),
      prioritySlot2: String(data.priority.slot2),
      prioritySlot3: String(data.priority.slot3),
      priorityNoteAr: data.priority.noteAr,
      priorityNoteEn: data.priority.noteEn,
      pageSlot1: String(data.page.slot1),
      pageSlot2: String(data.page.slot2),
      pageSlot3: String(data.page.slot3),
      pageNoteAr: data.page.noteAr,
      pageNoteEn: data.page.noteEn,
      mapDailyPrice: String(data.map.dailyPrice),
      mapNoteAr: data.map.noteAr,
      mapNoteEn: data.map.noteEn,
    });
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const num = (v: string) => {
        const parsed = Number(normalizeDigits(v).trim());
        if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1_000_000) {
          throw new Error(en ? "Enter valid non-negative prices" : "يرجى إدخال أسعار صالحة (0 أو أكبر)");
        }
        return Math.round(parsed * 100) / 100;
      };
      const payload = {
        currency: "SAR",
        priority: {
          slot1: num(form.prioritySlot1),
          slot2: num(form.prioritySlot2),
          slot3: num(form.prioritySlot3),
          noteAr: form.priorityNoteAr.trim(),
          noteEn: form.priorityNoteEn.trim(),
        },
        page: {
          slot1: num(form.pageSlot1),
          slot2: num(form.pageSlot2),
          slot3: num(form.pageSlot3),
          noteAr: form.pageNoteAr.trim(),
          noteEn: form.pageNoteEn.trim(),
        },
        map: {
          dailyPrice: num(form.mapDailyPrice),
          noteAr: form.mapNoteAr.trim(),
          noteEn: form.mapNoteEn.trim(),
        },
      };
      const res = await fetch(`${getAdPricingApiBase()}/api/admin/ad-pricing`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || (en ? "Failed to save ad pricing" : "تعذّر حفظ أسعار الإعلانات"));
      }
      return (await res.json()) as AdPricingConfig;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(AD_PRICING_QUERY_KEY, updated);
      void queryClient.invalidateQueries({ queryKey: AD_PRICING_QUERY_KEY });
      toast({
        title: en ? "Ad pricing updated" : "تم تحديث أسعار الإعلانات والخانات",
        description: en
          ? "All pricing guides across Owner and Admin portals updated automatically."
          : "تم تحديث الأسعار تلقائياً في جميع شاشات التوضيح لدى المالك والإدارة.",
      });
    },
    onError: (err: Error) => {
      toast({
        variant: "destructive",
        title: en ? "Error" : "خطأ",
        description: err.message,
      });
    },
  });

  if (isLoading) {
    return (
      <div className="rounded-2xl border bg-card p-6 animate-pulse space-y-3">
        <div className="h-5 w-52 rounded bg-muted" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="h-40 rounded-xl bg-muted" />
          <div className="h-40 rounded-xl bg-muted" />
          <div className="h-40 rounded-xl bg-muted" />
        </div>
      </div>
    );
  }

  return (
    <div data-testid="card-ad-pricing-settings" className="rounded-2xl border bg-card p-5 space-y-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <div>
          <h3 className="font-black text-base text-foreground flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-primary" />
            {en ? "Advertising Slot Tiers & Pricing (Super Admin)" : "أسعار الإعلانات وتقسيمات الخانات (الإدارة الكبرى)"}
          </h3>
          <p className="text-xs text-muted-foreground mt-1">
            {en
              ? "Changes here update the pricing guide cards automatically across every ad placement page for owners and admins."
              : "أي تعديل هنا يُحدّث الأسعار والتوضيحات تلقائياً في جميع صفحات أنواع الإعلانات لدى الملاك والإدارة."}
          </p>
        </div>
        <button
          type="button"
          data-testid="button-save-ad-pricing"
          disabled={saveMutation.isPending}
          onClick={() => saveMutation.mutate()}
          className="h-9 px-4 rounded-xl bg-primary text-white text-xs font-black flex items-center gap-1.5 hover:bg-primary/90 transition-colors disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          {saveMutation.isPending
            ? en ? "Saving..." : "جاري الحفظ..."
            : en ? "Save Ad Pricing" : "حفظ أسعار الإعلانات"}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* First Appearance */}
        <div className="rounded-xl border bg-muted/15 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Star className="h-4 w-4 text-primary" />
            <h4 className="font-black text-sm">{en ? "First Appearance (SAR/day)" : "إعلان الظهور الأول (SAR / يوم)"}</h4>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ["prioritySlot1", en ? "Slot #1" : "الخانة #1"],
                ["prioritySlot2", en ? "Slot #2" : "الخانة #2"],
                ["prioritySlot3", en ? "Slot #3" : "الخانة #3"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="space-y-1 block">
                <span className="text-[11px] font-bold text-muted-foreground block">{label}</span>
                <input
                  type="text"
                  inputMode="decimal"
                  dir="ltr"
                  data-testid={`input-${key}`}
                  value={form[key]}
                  onChange={(e) => setForm((f) => ({ ...f, [key]: normalizeDigits(e.target.value) }))}
                  className="w-full h-9 rounded-lg border bg-background px-2 text-center text-sm font-black tabular-nums"
                />
              </label>
            ))}
          </div>
          <label className="space-y-1 block">
            <span className="text-[11px] font-bold text-muted-foreground block">
              {en ? "Description (Arabic)" : "التوضيح الظاهر للمعلن (عربي)"}
            </span>
            <textarea
              rows={2}
              value={form.priorityNoteAr}
              onChange={(e) => setForm((f) => ({ ...f, priorityNoteAr: e.target.value }))}
              className="w-full rounded-lg border bg-background p-2 text-xs leading-relaxed"
            />
          </label>
        </div>

        {/* Page Ad */}
        <div className="rounded-xl border bg-muted/15 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-primary" />
            <h4 className="font-black text-sm">{en ? "Page Ad (SAR/day)" : "إعلان الصفحة (SAR / يوم)"}</h4>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ["pageSlot1", en ? "Slot #1" : "الخانة #1"],
                ["pageSlot2", en ? "Slot #2" : "الخانة #2"],
                ["pageSlot3", en ? "Slot #3" : "الخانة #3"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="space-y-1 block">
                <span className="text-[11px] font-bold text-muted-foreground block">{label}</span>
                <input
                  type="text"
                  inputMode="decimal"
                  dir="ltr"
                  data-testid={`input-${key}`}
                  value={form[key]}
                  onChange={(e) => setForm((f) => ({ ...f, [key]: normalizeDigits(e.target.value) }))}
                  className="w-full h-9 rounded-lg border bg-background px-2 text-center text-sm font-black tabular-nums"
                />
              </label>
            ))}
          </div>
          <label className="space-y-1 block">
            <span className="text-[11px] font-bold text-muted-foreground block">
              {en ? "Description (Arabic)" : "التوضيح الظاهر للمعلن (عربي)"}
            </span>
            <textarea
              rows={2}
              value={form.pageNoteAr}
              onChange={(e) => setForm((f) => ({ ...f, pageNoteAr: e.target.value }))}
              className="w-full rounded-lg border bg-background p-2 text-xs leading-relaxed"
            />
          </label>
        </div>

        {/* Map Ad */}
        <div className="rounded-xl border bg-muted/15 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-primary" />
            <h4 className="font-black text-sm">{en ? "Map Ad (SAR/day)" : "إعلان الخريطة (SAR / يوم)"}</h4>
          </div>
          <label className="space-y-1 block">
            <span className="text-[11px] font-bold text-muted-foreground block">
              {en ? "Daily Price (SAR)" : "السعر اليومي (SAR)"}
            </span>
            <input
              type="text"
              inputMode="decimal"
              dir="ltr"
              data-testid="input-mapDailyPrice"
              value={form.mapDailyPrice}
              onChange={(e) => setForm((f) => ({ ...f, mapDailyPrice: normalizeDigits(e.target.value) }))}
              className="w-full h-9 rounded-lg border bg-background px-3 text-center text-sm font-black tabular-nums"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-[11px] font-bold text-muted-foreground block">
              {en ? "Description (Arabic)" : "التوضيح الظاهر للمعلن (عربي)"}
            </span>
            <textarea
              rows={2}
              value={form.mapNoteAr}
              onChange={(e) => setForm((f) => ({ ...f, mapNoteAr: e.target.value }))}
              className="w-full rounded-lg border bg-background p-2 text-xs leading-relaxed"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
