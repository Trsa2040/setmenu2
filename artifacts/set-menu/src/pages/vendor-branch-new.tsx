import { useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useCreateOwnerBranch, useListCities, getListOwnerBranchesQueryKey } from "@workspace/api-client-react";
import { ArrowRight, Clock, GitBranch, Loader2, Plus, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DocumentUploadButton } from "@/components/document-upload";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/auth";
import { apiErrorMessage } from "@/lib/branch-locale";
import { BilingualRow, CuisineEnPicker, CuisinePicker, FormSection, MAPS_RE, PHONE_RE, inputCls } from "@/components/branch-fields";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n";

type Form = {
  name: string; nameEn: string;
  summary: string; summaryEn: string;
  cuisineType: string; cuisineTypeEn: string;
  cityId: string;
  cityEn: string;
  kind: "restaurant" | "cafe";
  phone: string;
  email: string;
  googleMapsUrl: string;
  commercialRegName: string;
  commercialRegNumber: string;
};

const EMPTY: Form = {
  name: "", nameEn: "", summary: "", summaryEn: "", cuisineType: "", cuisineTypeEn: "",
  cityId: "", cityEn: "", kind: "restaurant", phone: "", email: "",
  googleMapsUrl: "", commercialRegName: "", commercialRegNumber: "",
};

export default function VendorBranchNewPage() {
  const { t, language, direction } = useLanguage();
  const [, navigate] = useLocation();
  const { setActiveBranchId, refetch } = useAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: cities, isLoading: citiesLoading } = useListCities();
  const createBranch = useCreateOwnerBranch();

  const [form, setForm] = useState<Form>(EMPTY);
  const [shopLicenseUrl, setShopLicenseUrl] = useState("");
  const [crImageUrl, setCrImageUrl] = useState("");
  const [crUploading, setCrUploading] = useState(false);
  const [licenseUploading, setLicenseUploading] = useState(false);
  const docsUploading = crUploading || licenseUploading;
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const submitting = useRef(false);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const validate = () => {
    const e: Partial<Record<keyof Form, string>> = {};
    const phone = form.phone.trim().replace(/\s/g, "");
    if (!form.name.trim()) e.name = "اسم الفرع مطلوب";
    if (!form.cityId) e.cityId = "المدينة مطلوبة";
    if (!phone) e.phone = "رقم التواصل مطلوب";
    else if (!PHONE_RE.test(phone)) e.phone = "أدخل رقماً سعودياً صحيحاً (05XXXXXXXX أو +9665XXXXXXXX)";
    if (form.summary.trim().length > 500) e.summary = "الوصف يجب ألا يتجاوز 500 حرف";
    if (form.summaryEn.trim().length > 500) e.summaryEn = "الوصف الإنجليزي يجب ألا يتجاوز 500 حرف";
    if (form.googleMapsUrl.trim() && !MAPS_RE.test(form.googleMapsUrl.trim())) e.googleMapsUrl = "رابط الخريطة يجب أن يكون من Google Maps";
    if (form.commercialRegNumber.trim() && !/^\d{10}$/.test(form.commercialRegNumber.trim())) e.commercialRegNumber = "يجب أن يتكون من 10 أرقام";
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) e.email = "بريد إلكتروني غير صالح";
    return e;
  };

  const handleSubmit = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (submitting.current || createBranch.isPending || docsUploading) return;
    setServerError(null);
    const e = validate();
    if (Object.keys(e).length) {
      setErrors(e);
      toast({ variant: "destructive", title: "يرجى تصحيح البيانات", description: Object.values(e).join(" • ") });
      return;
    }
    const opt = (v: string) => (v.trim() ? v.trim() : undefined);
    submitting.current = true;
    createBranch.mutate(
      {
        data: {
          name: form.name.trim(),
          nameEn: opt(form.nameEn) ?? null,
          summary: opt(form.summary),
          summaryEn: opt(form.summaryEn) ?? null,
          cuisineType: opt(form.cuisineType),
          cuisineTypeEn: opt(form.cuisineTypeEn) ?? null,
          cityId: parseInt(form.cityId, 10),
          cityEn: opt(form.cityEn) ?? null,
          kind: form.kind,
          phone: form.phone.trim().replace(/\s/g, ""),
          email: opt(form.email) ?? null,
          googleMapsUrl: opt(form.googleMapsUrl),
          commercialRegName: opt(form.commercialRegName),
          commercialRegNumber: opt(form.commercialRegNumber),
          ...(crImageUrl ? { commercialRegImageUrl: crImageUrl } : {}),
          ...(shopLicenseUrl ? { shopLicenseImageUrl: shopLicenseUrl } : {}),
        },
      },
      {
        onSuccess: async (branch) => {
          toast({ title: "تم إنشاء الفرع", description: "أكمل الإعداد ثم أرسل طلب الاعتماد" });
          void queryClient.invalidateQueries({ queryKey: getListOwnerBranchesQueryKey() });
          setActiveBranchId(branch.id);
          await refetch();
          navigate(`/vendor/branches/${branch.id}`, { replace: true });
        },
        onError: (err) => {
          submitting.current = false;
          const msg = apiErrorMessage(err, "تعذّر إنشاء الفرع، حاول مرة أخرى");
          setServerError(msg);
          toast({ variant: "destructive", title: "خطأ", description: msg });
        },
      },
    );
  };

  const errText = (k: keyof Form) => errors[k] && <p className="text-xs text-red-600 font-bold">{errors[k]}</p>;
  const busy = createBranch.isPending || createBranch.isSuccess;

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 pb-28 space-y-6" dir={direction}>
      <div className="space-y-3">
        <Link href="/vendor" data-testid="link-back-vendor" className="inline-flex items-center gap-1.5 text-sm font-bold text-muted-foreground hover:text-foreground transition-colors">
          <ArrowRight className="h-4 w-4" /> اللوحة الرئيسية
        </Link>
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center shrink-0">
            <GitBranch className="h-7 w-7 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight">فرع جديد</h1>
            <p className="text-sm text-muted-foreground">يُحفظ كمسودة. بعد الإنشاء تنتقل مباشرة لإدارة الفرع لإكمال الإعداد.</p>
          </div>
        </div>
      </div>

      {serverError && (
        <div role="alert" data-testid="text-create-error" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 flex items-start gap-2 text-sm text-red-700 font-bold">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" /> {serverError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6" noValidate>
        <FormSection index="01" title="branch.generalInfo" description="الاسم والوصف ونوع المطبخ كما يراها الزوار">
          <BilingualRow
            label="اسم الفرع" required testId="row-name"
            ar={<><Input data-testid="input-name" value={form.name} onChange={(e) => set("name", e.target.value)} maxLength={100} placeholder="مثال: مطعم الوادي - العليا" className={cn(inputCls, errors.name && "border-red-500")} />{errText("name")}</>}
            en={<Input data-testid="input-name-en" dir="ltr" value={form.nameEn} onChange={(e) => set("nameEn", e.target.value)} maxLength={100} placeholder="e.g. Al Wadi - Olaya" className={inputCls} />}
          />
          <BilingualRow
            label="وصف قصير" testId="row-summary"
            ar={<><Textarea data-testid="input-summary" value={form.summary} onChange={(e) => set("summary", e.target.value.slice(0, 500))} maxLength={500} className="rounded-xl min-h-[96px] resize-none border-2" placeholder="عرّف الزوار بمنشأتك" />{errText("summary")}</>}
            en={<><Textarea data-testid="input-summary-en" dir="ltr" value={form.summaryEn} onChange={(e) => set("summaryEn", e.target.value.slice(0, 500))} maxLength={500} className="rounded-xl min-h-[96px] resize-none border-2" placeholder="Short description for English visitors" />{errText("summaryEn")}</>}
            hint={<span dir="ltr" className="tabular-nums">{form.summary.length}/500 · {form.summaryEn.length}/500</span>}
          />
          <BilingualRow
            label="branch.cuisine" testId="row-cuisine"
            ar={<CuisinePicker value={form.cuisineType} onChange={(v) => set("cuisineType", v)} />}
            en={<CuisineEnPicker value={form.cuisineTypeEn} onChange={(v) => set("cuisineTypeEn", v)} testId="input-cuisine-en" />}
            hint="نوع المطبخ مطلوب قبل إرسال طلب الاعتماد ويمكن تحديده لاحقاً."
          />
          <div className="grid grid-cols-1 gap-4">
            <div className="space-y-1.5">
              <Label className="font-bold text-sm">نوع المنشأة</Label>
              <Select value={form.kind} onValueChange={(v) => set("kind", v as Form["kind"])}>
                <SelectTrigger data-testid="select-kind" className="rounded-xl h-12 border-2"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="restaurant">مطعم</SelectItem>
                  <SelectItem value="cafe">كافيه</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </FormSection>

        <FormSection index="02" title="branch.contactLocation">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="font-bold text-sm">{t("branch.city")} <span className="text-destructive">*</span></Label>
              <Select value={form.cityId} onValueChange={(v) => setForm((f) => ({ ...f, cityId: v, cityEn: "" }))} disabled={citiesLoading}>
                <SelectTrigger data-testid="select-city" className={cn("rounded-xl h-12 border-2", errors.cityId && "border-red-500")}>
                  <SelectValue placeholder={citiesLoading ? t("جاري التحميل...") : t("branch.selectCity")} />
                </SelectTrigger>
                <SelectContent>
                  {cities?.filter((c) => c.isActive).map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}><span data-no-translate>{language === "en" ? c.nameEn || c.nameAr : c.nameAr}</span></SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errText("cityId")}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-branch-city-en" className="font-bold text-sm">{t("المدينة بالإنجليزية")}</Label>
              <Input id="new-branch-city-en" data-testid="input-new-branch-city-en" dir="ltr" lang="en" maxLength={100} value={form.cityEn} onChange={(e) => set("cityEn", e.target.value)} placeholder={cities?.find((c) => String(c.id) === form.cityId)?.nameEn || "City (English)"} className={inputCls} />
              <p className="text-xs text-muted-foreground">{t("اختياري — يُستخدم اسم المدينة المعتمد عند تركه فارغاً")}</p>
            </div>
            <div className="space-y-1.5">
              <Label className="font-bold text-sm">{t("branch.contactNumber")} / WhatsApp <span className="text-destructive">*</span></Label>
              <Input data-testid="input-phone" dir="ltr" value={form.phone} onChange={(e) => set("phone", e.target.value)} maxLength={15} placeholder="05XXXXXXXX" className={cn(inputCls, "text-left", errors.phone && "border-red-500")} />
              {errText("phone")}
            </div>
            <div className="space-y-1.5">
              <Label className="font-bold text-sm">رابط خرائط جوجل</Label>
              <Input data-testid="input-maps" dir="ltr" value={form.googleMapsUrl} onChange={(e) => set("googleMapsUrl", e.target.value)} maxLength={500} placeholder="https://maps.google.com/..." className={cn(inputCls, "text-left", errors.googleMapsUrl && "border-red-500")} />
              {errText("googleMapsUrl")}
            </div>
            <div className="space-y-1.5">
              <Label className="font-bold text-sm">البريد الإلكتروني للفرع <span className="text-xs font-normal text-muted-foreground">(اختياري)</span></Label>
              <Input data-testid="input-email" dir="ltr" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} maxLength={254} className={cn(inputCls, "text-left", errors.email && "border-red-500")} />
              {errText("email")}
            </div>
          </div>
        </FormSection>

        <FormSection index="03" title="المرفقات النظامية" description="اختيارية الآن، ويمكن رفعها لاحقاً من صفحة إدارة الفرع">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="font-bold text-sm">الاسم في السجل التجاري</Label>
              <Input data-testid="input-cr-name" value={form.commercialRegName} onChange={(e) => set("commercialRegName", e.target.value)} maxLength={200} className={inputCls} />
            </div>
            <div className="space-y-1.5">
              <Label className="font-bold text-sm">رقم السجل التجاري</Label>
              <Input data-testid="input-cr-number" dir="ltr" inputMode="numeric" value={form.commercialRegNumber} onChange={(e) => set("commercialRegNumber", e.target.value.replace(/\D/g, ""))} maxLength={10} placeholder="10 أرقام" className={cn(inputCls, "text-left", errors.commercialRegNumber && "border-red-500")} />
              {errText("commercialRegNumber")}
            </div>
            <div className="space-y-1.5">
              <Label className="font-bold text-sm">{t("branch.commercialRegister")}</Label>
              <DocumentUploadButton purpose="commercial_register" testId="upload-cr-pdf" existingUrl={crImageUrl} onUploaded={setCrImageUrl} onRemove={() => setCrImageUrl("")} onUploadingChange={setCrUploading} />
            </div>
            <div className="space-y-1.5">
              <Label className="font-bold text-sm">{t("branch.storeLicense")}</Label>
              <DocumentUploadButton purpose="shop_license" testId="upload-license-pdf" existingUrl={shopLicenseUrl} onUploaded={setShopLicenseUrl} onRemove={() => setShopLicenseUrl("")} onUploadingChange={setLicenseUploading} />
            </div>
          </div>
        </FormSection>

        <div className="sticky bottom-4 z-20 rounded-2xl border bg-background/95 backdrop-blur shadow-lg p-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="flex items-start gap-2 text-xs text-amber-700 flex-1">
            <Clock className="h-4 w-4 shrink-0 mt-0.5" />
            <span>سيُحفظ الفرع كمسودة. أكمل الشعار والعروض والمنيو ثم أرسل طلب الاعتماد.</span>
          </div>
          <Button type="button" variant="outline" className="rounded-xl h-11" onClick={() => navigate("/vendor")} disabled={busy} data-testid="button-cancel">إلغاء</Button>
          <Button type="submit" disabled={busy || docsUploading} className="rounded-xl h-11 px-6 font-bold gap-2" data-testid="button-create-branch">
            {docsUploading ? <><Loader2 className="h-4 w-4 animate-spin" /> جاري رفع الملفات...</> : busy ? <><Loader2 className="h-4 w-4 animate-spin" /> جاري الإنشاء...</> : <><Plus className="h-4 w-4" /> إنشاء الفرع</>}
          </Button>
        </div>
      </form>
    </div>
  );
}
