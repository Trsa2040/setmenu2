import { useEffect, useRef, useState, type ReactNode } from "react";
import { adPlacementLabel } from "@/lib/ad-placement";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getListOwnerAdsQueryKey, getListOwnerInvoicesQueryKey, getGetOwnerBranchBillingQueryKey, type OwnerAdItem } from "@workspace/api-client-react";
import { CalendarDays, Loader2, Megaphone, Pause, Play, RefreshCw, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { branchAdsQueryKey } from "@/lib/branch-ads-query";
import { adDraft, adTextPatch, mergeAdDraft } from "@/lib/branch-ad-draft";
import { adDatePayload, adDay, adStatusAt, adStatusMeta, useAdBusinessDate, validAdRenewal } from "@/lib/ad-schedule";
import { AdRenewalDates } from "@/components/ad-renewal-dates";

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = (body && (body.error || body.message)) || `HTTP ${res.status}`;
    throw new Error(String(msg));
  }
  return body as T;
}


function AdRow({ ad, branchId, today }: { ad: OwnerAdItem; branchId: number; today: string }) {
  const { language } = useLanguage();
  const en = language === "en";
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(() => adDraft(ad));
  const [renewal, setRenewal] = useState({ startDate: "", endDate: "" });
  const serverForm = useRef(form);
  const [busy, setBusy] = useState<null | "save" | "toggle" | "delete">(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => {
    const previous = serverForm.current;
    const next = adDraft(ad);
    serverForm.current = next;
    setForm((current) => mergeAdDraft(current, previous, next));
  }, [ad.id, ad.title, ad.titleEn, ad.description, ad.descriptionEn]);

  const isPriority = ad.placement === "priority";
  const status = adStatusAt(ad, today);
  const expired = status === "ended";
  const canSave = expired ? validAdRenewal(renewal, today) : (!isPriority && Object.keys(adTextPatch(form, ad)).length > 0);
  const canToggle = status === "active" || status === "paused";
  const meta = adStatusMeta(status, en);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: branchAdsQueryKey(branchId) });
    void queryClient.invalidateQueries({ queryKey: getListOwnerAdsQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getListOwnerInvoicesQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getGetOwnerBranchBillingQueryKey(branchId) });
  };
  const run = async (kind: "save" | "toggle" | "delete", fn: () => Promise<unknown>, okTitle: string, okDesc?: string) => {
    setBusy(kind);
    try {
      await fn();
      toast({ title: okTitle, description: okDesc });
      refresh();
    } catch (e) {
      toast({ variant: "destructive", title: en ? "Error" : "خطأ", description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  };

  const save = () => {
    if (!canSave) return;
    if (!isPriority && !form.title.trim()) {
      toast({ variant: "destructive", title: en ? "Error" : "خطأ", description: en ? "Arabic title is required" : "العنوان بالعربية مطلوب" });
      return;
    }
    void run("save", async () => {
      const saved = await api<OwnerAdItem>(`/api/owner/ads/${ad.id}`, {
        method: "PATCH",
        body: JSON.stringify({ ...(isPriority ? {} : adTextPatch(form, ad)), ...(expired ? adDatePayload(renewal) : {}) }),
      });
      setForm(adDraft(saved));
      setRenewal({ startDate: "", endDate: "" });
      queryClient.setQueryData<OwnerAdItem[]>(branchAdsQueryKey(branchId), (current) => current?.map((item) => item.id === saved.id ? { ...item, ...saved } : item));
    }, en ? "Ad updated" : "تم حفظ الإعلان", expired || canToggle ? (en ? "The ad was sent back for admin review." : "أُعيد إرسال الإعلان لمراجعة الإدارة.") : undefined);
  };
  const toggle = () => {
    if (!canToggle) return;
    const next = status !== "active";
    void run("toggle", () => api(`/api/owner/ads/${ad.id}`, { method: "PATCH", body: JSON.stringify({ isActive: next }) }),
      next ? (en ? "Ad activated" : "تم تنشيط الإعلان") : (en ? "Ad paused" : "تم إيقاف الإعلان"));
  };
  const remove = () => {
    void run("delete", () => api(`/api/owner/ads/${ad.id}`, { method: "DELETE" }), en ? "Ad deleted" : "تم حذف الإعلان", en ? "Related invoices are kept." : "تبقى الفواتير المرتبطة محفوظة.");
  };

  return (
    <div data-testid={`card-branch-ad-${ad.id}`} className="rounded-2xl border-2 border-border/60 bg-background overflow-hidden">
      <div className="flex gap-3 p-3 border-b border-border/50 bg-muted/20">
        {ad.imageUrl ? (
          <img src={ad.imageUrl} alt="" className="w-20 h-14 rounded-xl object-cover bg-muted shrink-0" />
        ) : (
          <div className="w-20 h-14 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Megaphone className="h-5 w-5" />
          </div>
        )}
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-xs font-bold">{adPlacementLabel(ad.placement, en)}</p>
          <div className="flex items-center gap-2 flex-wrap">
            <span data-testid={`status-branch-ad-${ad.id}`} className={cn("text-[11px] font-black px-2.5 py-0.5 rounded-full", meta.cls)}>{meta.label}</span>
            <span className="text-[11px] text-muted-foreground flex items-center gap-1" dir="ltr" data-no-translate>
              <CalendarDays className="h-3 w-3" />{adDay(ad.startDate)} → {adDay(ad.endDate)}
            </span>
          </div>
          {status === "pending" && (
            <p className="text-[11px] text-amber-700">{en ? "Activation is available after admin approval." : "يتاح التنشيط بعد موافقة الإدارة."}</p>
          )}
        </div>
      </div>
      {!isPriority && (
        <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label className="text-[11px] font-bold text-muted-foreground">{en ? "Title (Arabic)" : "العنوان بالعربية"} <span className="text-destructive">*</span></Label>
            <Input data-testid={`input-ad-title-${ad.id}`} dir="rtl" lang="ar" maxLength={100} value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} className="rounded-xl h-10 border-2" />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] font-bold text-muted-foreground">{en ? "Title (English)" : "العنوان بالإنجليزية"}</Label>
            <Input data-testid={`input-ad-title-en-${ad.id}`} dir="ltr" lang="en" maxLength={100} value={form.titleEn} onChange={(e) => setForm((f) => ({ ...f, titleEn: e.target.value }))} className="rounded-xl h-10 border-2" />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] font-bold text-muted-foreground">{en ? "Description (Arabic)" : "الوصف بالعربية"}</Label>
            <Textarea data-testid={`input-ad-desc-${ad.id}`} dir="rtl" lang="ar" maxLength={300} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} className="rounded-xl min-h-[64px] border-2 resize-none" />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] font-bold text-muted-foreground">{en ? "Description (English)" : "الوصف بالإنجليزية"}</Label>
            <Textarea data-testid={`input-ad-desc-en-${ad.id}`} dir="ltr" lang="en" maxLength={300} value={form.descriptionEn} onChange={(e) => setForm((f) => ({ ...f, descriptionEn: e.target.value }))} className="rounded-xl min-h-[64px] border-2 resize-none" />
          </div>
        </div>
      )}
      {expired && <div className="px-3 pb-3"><AdRenewalDates range={renewal} today={today} id={`renew-branch-ad-${ad.id}`} onChange={setRenewal} /></div>}
      <div className="px-3 pb-3 flex flex-wrap items-center gap-2">
        <Button size="sm" data-testid={`button-save-ad-${ad.id}`} disabled={!canSave || busy !== null} onClick={save} className="rounded-xl gap-1.5 font-bold">
          {busy === "save" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}{en ? "Save" : "حفظ"}
        </Button>
        {!expired && <Button size="sm" variant="outline" data-testid={`button-toggle-ad-${ad.id}`} disabled={!canToggle || busy !== null} onClick={toggle}
          title={!canToggle ? (en ? "Only approved ads can be activated or paused" : "يمكن تنشيط أو إيقاف الإعلانات المعتمدة فقط") : undefined}
          className="rounded-xl gap-1.5 font-bold">
          {busy === "toggle" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : status === "active" ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {status === "active" ? (en ? "Pause" : "إيقاف") : (en ? "Activate" : "تنشيط")}
        </Button>}
        <div className="ms-auto flex gap-2">
          {!confirmDelete ? (
            <Button size="sm" variant="ghost" data-testid={`button-delete-ad-${ad.id}`} disabled={busy !== null} onClick={() => setConfirmDelete(true)} className="rounded-xl gap-1.5 font-bold text-muted-foreground hover:text-destructive">
              <Trash2 className="h-3.5 w-3.5" />{en ? "Delete" : "حذف"}
            </Button>
          ) : (
            <>
              <Button size="sm" variant="destructive" data-testid={`button-confirm-delete-ad-${ad.id}`} disabled={busy !== null} onClick={remove} className="rounded-xl font-bold gap-1.5">
                {busy === "delete" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}{en ? "Confirm delete" : "تأكيد الحذف"}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setConfirmDelete(false)} className="rounded-xl font-bold">{en ? "Cancel" : "إلغاء"}</Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function BranchAdsManager({ branchId, trigger }: { branchId: number; trigger: ReactNode }) {
  const { language, direction } = useLanguage();
  const today = useAdBusinessDate();
  const en = language === "en";
  const [open, setOpen] = useState(false);
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: branchAdsQueryKey(branchId),
    queryFn: () => api<OwnerAdItem[]>(`/api/owner/branches/${branchId}/ads`),
    enabled: open && branchId > 0,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: open ? 15_000 : false,
  });
  const ads = data ?? [];
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="rounded-[1.5rem] max-w-3xl max-h-[90dvh] overflow-y-auto" dir={direction}>
        <DialogHeader>
          <DialogTitle className="font-black text-xl flex items-center gap-2"><Megaphone className="h-5 w-5 text-primary" />{en ? "My Ads" : "إعلاناتي"}</DialogTitle>
          <DialogDescription>{en ? "Edit, pause, activate or delete this branch's ads. Invoices stay on record." : "عدّل إعلانات الفرع أو أوقفها أو نشّطها أو احذفها. تبقى الفواتير محفوظة."}</DialogDescription>
        </DialogHeader>
        {isLoading ? (
          <div className="space-y-3">{[0, 1].map((i) => <div key={i} className="h-40 rounded-2xl bg-muted animate-pulse" />)}</div>
        ) : isError ? (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4 flex items-center gap-3 text-sm">
            <span className="flex-1 text-destructive font-bold">{error instanceof Error ? error.message : String(error)}</span>
            <Button size="sm" variant="outline" onClick={() => void refetch()} className="rounded-xl gap-1.5"><RefreshCw className="h-3.5 w-3.5" />{en ? "Retry" : "إعادة المحاولة"}</Button>
          </div>
        ) : ads.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-primary/20 py-12 flex flex-col items-center gap-2 text-muted-foreground">
            <Megaphone className="h-7 w-7 text-primary/50" />
            <p className="font-bold text-sm">{en ? "No ads for this branch yet" : "لا توجد إعلانات لهذا الفرع بعد"}</p>
          </div>
        ) : (
          <div className="space-y-3">{ads.map((ad) => <AdRow key={ad.id} ad={ad} branchId={branchId} today={today} />)}</div>
        )}
      </DialogContent>
    </Dialog>
  );
}
