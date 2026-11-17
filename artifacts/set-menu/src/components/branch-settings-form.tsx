import { useEffect, useRef, useState } from "react";
import type { City } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DocumentUploadButton } from "@/components/document-upload";
import { ImageUploadButton } from "@/components/image-upload";
import { BilingualRow, CuisineEnPicker, CuisinePicker, FormSection, MAPS_RE, PHONE_RE, inputCls } from "@/components/branch-fields";
import { useLanguage } from "@/lib/i18n";
import { pick, type Lang } from "@/lib/billing-format";
import { cn } from "@/lib/utils";

export type BranchKind = "restaurant" | "cafe";

export type BranchSettingsValues = {
  name: string; nameEn: string;
  summary: string; summaryEn: string;
  cuisineType: string; cuisineTypeEn: string;
  kind: BranchKind;
  cityId: number; cityEn: string;
  phone: string; email: string; googleMapsUrl: string;
  latitude: string; longitude: string;
  commercialRegName: string; commercialRegNumber: string;
  logoUrl: string;
  commercialRegImageUrl: string;
  shopLicenseImageUrl: string;
  agreementFileUrl: string;
};

export type BranchSettingsField = keyof BranchSettingsValues | "gallery";
export type BranchSettingsErrors = Partial<Record<BranchSettingsField, string>>;

export const EMPTY_BRANCH_SETTINGS: BranchSettingsValues = {
  name: "", nameEn: "", summary: "", summaryEn: "", cuisineType: "", cuisineTypeEn: "",
  kind: "restaurant", cityId: 0, cityEn: "", phone: "", email: "", googleMapsUrl: "",
  latitude: "", longitude: "", commercialRegName: "", commercialRegNumber: "",
  logoUrl: "", commercialRegImageUrl: "", shopLicenseImageUrl: "", agreementFileUrl: "",
};

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Single source of truth for branch settings rules (create + edit).
 * Every setup field is mandatory in both languages; documents and logo are mandatory;
 * at least one venue photo is mandatory.
 */
export function validateBranchSettings(
  v: BranchSettingsValues,
  opts: { language: string; mode: "create" | "edit"; galleryCount: number },
): BranchSettingsErrors {
  const l = (opts.language === "en" ? "en" : "ar") as Lang;
  const e: BranchSettingsErrors = {};
  const req = (k: BranchSettingsField, ok: boolean, ar: string, en: string) => { if (!ok && !e[k]) e[k] = pick(l, ar, en); };
  const phone = v.phone.trim().replace(/\s/g, "");

  req("name", !!v.name.trim(), "اسم الفرع بالعربية مطلوب", "Arabic branch name is required");
  req("nameEn", !!v.nameEn.trim(), "اسم الفرع بالإنجليزية مطلوب", "English branch name is required");
  req("summary", !!v.summary.trim(), "الوصف بالعربية مطلوب", "Arabic summary is required");
  req("summary", v.summary.trim().length <= 500, "الوصف يجب ألا يتجاوز 500 حرف", "Summary must be 500 characters or fewer");
  req("summaryEn", !!v.summaryEn.trim(), "الوصف بالإنجليزية مطلوب", "English summary is required");
  req("summaryEn", v.summaryEn.trim().length <= 500, "الوصف الإنجليزي يجب ألا يتجاوز 500 حرف", "English summary must be 500 characters or fewer");
  req("cuisineType", !!v.cuisineType, "نوع المطبخ بالعربية مطلوب", "Arabic cuisine is required");
  req("cuisineTypeEn", !!v.cuisineTypeEn.trim(), "نوع المطبخ بالإنجليزية مطلوب", "English cuisine is required");
  req("cityId", v.cityId > 0, "المدينة مطلوبة", "City is required");
  req("cityEn", !!v.cityEn.trim(), "اسم المدينة بالإنجليزية مطلوب", "City name in English is required");
  req("phone", !!phone, "رقم التواصل مطلوب", "Contact number is required");
  req("phone", !phone || PHONE_RE.test(phone), "أدخل رقماً سعودياً صحيحاً (05XXXXXXXX أو +9665XXXXXXXX)", "Enter a valid Saudi number (05XXXXXXXX or +9665XXXXXXXX)");
  req("email", !!v.email.trim(), "البريد الإلكتروني للفرع مطلوب", "Branch email is required");
  req("email", !v.email.trim() || EMAIL_RE.test(v.email.trim()), "بريد إلكتروني غير صالح", "Invalid email address");
  req("googleMapsUrl", !!v.googleMapsUrl.trim(), "رابط خرائط جوجل مطلوب", "Google Maps link is required");
  req("googleMapsUrl", !v.googleMapsUrl.trim() || MAPS_RE.test(v.googleMapsUrl.trim()), "رابط الخريطة يجب أن يكون من Google Maps", "The map link must be a Google Maps URL");
  req("commercialRegName", !!v.commercialRegName.trim(), "الاسم في السجل التجاري مطلوب", "Commercial registration name is required");
  req("commercialRegNumber", !!v.commercialRegNumber.trim(), "رقم السجل التجاري مطلوب", "Commercial registration number is required");
  req("commercialRegNumber", !v.commercialRegNumber.trim() || /^\d{10}$/.test(v.commercialRegNumber.trim()), "رقم السجل التجاري يجب أن يتكون من 10 أرقام", "Commercial registration number must be 10 digits");
  req("logoUrl", !!v.logoUrl.trim(), "شعار الفرع مطلوب", "Branch logo is required");
  req("commercialRegImageUrl", !!v.commercialRegImageUrl, "ملف السجل التجاري PDF مطلوب", "Commercial registration PDF is required");
  req("agreementFileUrl", !!v.agreementFileUrl, "ملف الاتفاقية PDF مطلوب", "Agreement PDF is required");
  req("shopLicenseImageUrl", !!v.shopLicenseImageUrl, "رخصة المحل PDF مطلوبة", "Shop license PDF is required");
  req("gallery", opts.galleryCount > 0, "أضف صورة واحدة على الأقل للمكان", "Add at least one venue photo");
  return e;
}

function Err({ msg }: { msg?: string }) {
  return msg ? <p role="alert" className="text-xs text-red-600 font-bold">{msg}</p> : null;
}

/**
 * Shared Branch Settings fields (general, contact, documents).
 * Used by /vendor/branches/new (create) and the branch management profile tab (edit).
 */
export function BranchSettingsFields({
  mode, values, onChange, errors, cities, citiesLoading, onBusyChange, onLogoRemoved,
}: {
  mode: "create" | "edit";
  values: BranchSettingsValues;
  onChange: (patch: Partial<BranchSettingsValues>) => void;
  errors: BranchSettingsErrors;
  cities: City[] | undefined;
  citiesLoading?: boolean;
  onBusyChange: (busy: boolean) => void;
  onLogoRemoved?: (removed: boolean) => void;
}) {
  const { language, direction } = useLanguage();
  const l = (language === "en" ? "en" : "ar") as Lang;
  const [uploading, setUploading] = useState<Record<string, boolean>>({});
  const busyRef = useRef(onBusyChange);
  busyRef.current = onBusyChange;
  const anyBusy = Object.values(uploading).some(Boolean);
  useEffect(() => { busyRef.current(anyBusy); }, [anyBusy]);
  const track = (k: string) => (b: boolean) => setUploading((u) => ({ ...u, [k]: b }));
  const bad = (k: BranchSettingsField) => !!errors[k] && "border-red-500";
  const star = <span className="text-destructive">*</span>;
  const selectedCity = cities?.find((c) => c.id === values.cityId);

  return (
    <>
      <FormSection index="01" title={pick(l, "المعلومات العامة", "General information")} description={pick(l, "الاسم والوصف ونوع المطبخ كما يراها الزوار، بالعربية والإنجليزية", "Name, summary and cuisine exactly as visitors see them, in Arabic and English")}>
        <BilingualRow
          label={pick(l, "اسم الفرع", "Branch name")} required testId="row-name"
          hint={mode === "edit" ? <span className="text-amber-600">{pick(l, "تغيير الاسم قد يستلزم إعادة مراجعة الإدارة.", "Changing the name may require admin re-review.")}</span> : undefined}
          ar={<><Input data-testid="input-branch-name" value={values.name} onChange={(e) => onChange({ name: e.target.value })} maxLength={100} className={cn(inputCls, bad("name"))} /><Err msg={errors.name} /></>}
          en={<><Input data-testid="input-branch-name-en" dir="ltr" value={values.nameEn} onChange={(e) => onChange({ nameEn: e.target.value })} maxLength={100} className={cn(inputCls, bad("nameEn"))} /><Err msg={errors.nameEn} /></>}
        />
        <BilingualRow
          label={pick(l, "وصف قصير", "Short summary")} required testId="row-summary"
          hint={<span dir="ltr" className="tabular-nums" data-no-translate>{values.summary.length}/500 · {values.summaryEn.length}/500</span>}
          ar={<><Textarea data-testid="input-branch-summary" value={values.summary} onChange={(e) => onChange({ summary: e.target.value.slice(0, 500) })} maxLength={500} className={cn("rounded-xl min-h-[96px] resize-none border-2", bad("summary"))} /><Err msg={errors.summary} /></>}
          en={<><Textarea data-testid="input-branch-summary-en" dir="ltr" value={values.summaryEn} onChange={(e) => onChange({ summaryEn: e.target.value.slice(0, 500) })} maxLength={500} className={cn("rounded-xl min-h-[96px] resize-none border-2", bad("summaryEn"))} /><Err msg={errors.summaryEn} /></>}
        />
        <BilingualRow
          label={pick(l, "نوع المطبخ", "Cuisine")} required testId="row-cuisine"
          ar={<><CuisinePicker value={values.cuisineType} invalid={!!errors.cuisineType} onChange={(v) => onChange({ cuisineType: v })} /><Err msg={errors.cuisineType} /></>}
          en={<><CuisineEnPicker value={values.cuisineTypeEn} onChange={(v) => onChange({ cuisineTypeEn: v })} testId="input-branch-cuisine-en" /><Err msg={errors.cuisineTypeEn} /></>}
        />
        {mode === "create" && (
          <div className="space-y-2">
            <Label className="font-bold text-sm">{pick(l, "نوع المنشأة", "Venue type")} {star}</Label>
            <div className="grid grid-cols-2 gap-2 max-w-sm" role="radiogroup">
              {(["restaurant", "cafe"] as const).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={values.kind === k} data-testid={`radio-kind-${k}`}
                  onClick={() => onChange({ kind: k })}
                  className={cn("h-12 rounded-xl border-2 text-sm font-black transition-colors",
                    values.kind === k ? "border-primary bg-primary/10 text-primary" : "border-border hover:border-primary/40")}>
                  {k === "restaurant" ? pick(l, "مطعم", "Restaurant") : pick(l, "كافيه", "Cafe")}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground">{pick(l, "يحدد نوع الباقات وعدد المكونات المطلوبة لكل باقة (4 للمطعم، 3 للكافيه).", "Determines package types and the minimum ingredients per package (4 for restaurants, 3 for cafes).")}</p>
          </div>
        )}
      </FormSection>

      <FormSection index="02" title={pick(l, "التواصل والموقع", "Contact and location")}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label className="font-bold text-sm">{pick(l, "المدينة", "City")} {star}</Label>
            <select
              data-testid="select-branch-city" value={values.cityId || ""} disabled={citiesLoading} dir={direction}
              onChange={(e) => {
                const id = Number(e.target.value);
                const c = cities?.find((x) => x.id === id);
                onChange({ cityId: id, cityEn: c?.nameEn ?? "" });
              }}
              className={cn("w-full rounded-xl h-12 border-2 px-3 bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30", bad("cityId"))}
            >
              <option value="">{citiesLoading ? pick(l, "جاري التحميل...", "Loading...") : pick(l, "اختر المدينة", "Select a city")}</option>
              {cities?.filter((c) => c.isActive || c.id === values.cityId).map((c) => (
                <option key={c.id} value={c.id} data-no-translate>{l === "en" ? c.nameEn || c.nameAr : c.nameAr}</option>
              ))}
            </select>
            <Err msg={errors.cityId} />
            {mode === "edit" && <p className="text-xs text-amber-600">{pick(l, "تغيير المدينة قد يستلزم إعادة مراجعة.", "Changing the city may require re-review.")}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="branch-city-en" className="font-bold text-sm">{pick(l, "المدينة بالإنجليزية", "City (English)")} {star}</Label>
            <Input id="branch-city-en" data-testid="input-branch-city-en" dir="ltr" lang="en" maxLength={100} value={values.cityEn} onChange={(e) => onChange({ cityEn: e.target.value })} placeholder={selectedCity?.nameEn || undefined} className={cn(inputCls, bad("cityEn"))} {...{ "data-no-translate": "" }} />
            <Err msg={errors.cityEn} />
            <p className="text-[11px] text-muted-foreground">{pick(l, "تُعبأ تلقائياً من اسم المدينة المعتمد ويمكنك تعديلها.", "Prefilled from the approved city name; you can adjust it.")}</p>
          </div>
          <div className="space-y-1.5">
            <Label className="font-bold text-sm">{pick(l, "رقم التواصل", "Contact number")} {star}</Label>
            <Input data-testid="input-branch-phone" dir="ltr" value={values.phone} onChange={(e) => onChange({ phone: e.target.value })} maxLength={15} placeholder="05XXXXXXXX" className={cn(inputCls, "text-left", bad("phone"))} />
            <Err msg={errors.phone} />
          </div>
          <div className="space-y-1.5">
            <Label className="font-bold text-sm">{pick(l, "البريد الإلكتروني للفرع", "Branch email")} {star}</Label>
            <Input data-testid="input-branch-email" dir="ltr" type="email" value={values.email} onChange={(e) => onChange({ email: e.target.value })} maxLength={254} placeholder="contact@example.com" className={cn(inputCls, "text-left", bad("email"))} />
            <Err msg={errors.email} />
          </div>
          <div className="space-y-1.5 md:col-span-2">
            <Label className="font-bold text-sm">{pick(l, "رابط خرائط جوجل", "Google Maps link")} {star}</Label>
            <Input data-testid="input-branch-maps" dir="ltr" value={values.googleMapsUrl} onChange={(e) => onChange({ googleMapsUrl: e.target.value })} maxLength={500} placeholder="https://maps.google.com/..." className={cn(inputCls, "text-left", bad("googleMapsUrl"))} />
            <Err msg={errors.googleMapsUrl} />
          </div>
          {mode === "edit" && (
            <div className="grid grid-cols-2 gap-3 md:col-span-2">
              <div className="space-y-1.5">
                <Label htmlFor="latitude" className="font-bold text-xs text-muted-foreground">{pick(l, "خط العرض", "Latitude")} <span className="font-normal">({pick(l, "اختياري", "optional")})</span></Label>
                <Input id="latitude" data-testid="input-branch-lat" inputMode="decimal" dir="ltr" value={values.latitude} onChange={(e) => onChange({ latitude: e.target.value.replace(/[^\d.-]/g, "") })} className="rounded-xl h-12 border-2 text-sm" placeholder="24.7136" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="longitude" className="font-bold text-xs text-muted-foreground">{pick(l, "خط الطول", "Longitude")} <span className="font-normal">({pick(l, "اختياري", "optional")})</span></Label>
                <Input id="longitude" data-testid="input-branch-lng" inputMode="decimal" dir="ltr" value={values.longitude} onChange={(e) => onChange({ longitude: e.target.value.replace(/[^\d.-]/g, "") })} className="rounded-xl h-12 border-2 text-sm" placeholder="46.6753" />
              </div>
            </div>
          )}
        </div>
      </FormSection>

      <FormSection index="03" title={pick(l, "الشعار والمرفقات النظامية", "Logo and legal documents")} description={pick(l, "جميع المرفقات إلزامية بصيغة PDF (حتى 5 ميجابايت). تحديثها يُعيد الفرع للمراجعة.", "All documents are required as PDF (up to 5 MB). Updating them sends the branch back for review.")}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="flex items-center gap-4 md:col-span-2">
            <ImageUploadButton
              onUploaded={(url) => { onLogoRemoved?.(false); onChange({ logoUrl: url }); }}
              existingUrl={values.logoUrl}
              onRemove={() => { onLogoRemoved?.(true); onChange({ logoUrl: "" }); }}
              label={pick(l, "رفع", "Upload")} compact fit="contain" aspectRatio={1} maxWidth={500} maxHeight={500}
            />
            <div>
              <p className={cn("font-bold text-sm", errors.logoUrl && "text-destructive")}>{pick(l, "شعار الفرع", "Branch logo")} {star}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{pick(l, "مربّع 1:1 · يُنصح بـ 500×500 بكسل · PNG أو JPG", "Square 1:1 · recommended 500×500 px · PNG or JPG")}</p>
              <Err msg={errors.logoUrl} />
            </div>
          </div>
          {(
            <div className="space-y-1.5">
              <Label className="font-bold text-sm">{pick(l, "الاسم في السجل التجاري", "Name on commercial registration")} {star}</Label>
              <Input data-testid="input-cr-name" value={values.commercialRegName} onChange={(e) => onChange({ commercialRegName: e.target.value })} maxLength={200} className={cn(inputCls, bad("commercialRegName"))} {...{ "data-no-translate": "" }} />
              <Err msg={errors.commercialRegName} />
            </div>
          )}
          <div className="space-y-1.5">
            <Label className="font-bold text-sm">{pick(l, "رقم السجل التجاري", "Commercial registration number")} {star}</Label>
            <Input data-testid="input-cr-number" dir="ltr" inputMode="numeric" value={values.commercialRegNumber} onChange={(e) => onChange({ commercialRegNumber: e.target.value.replace(/\D/g, "") })} maxLength={10} placeholder={pick(l, "10 أرقام", "10 digits")} className={cn(inputCls, "text-left", bad("commercialRegNumber"))} />
            <Err msg={errors.commercialRegNumber} />
          </div>
          <div className="space-y-1.5 md:col-start-1">
            <Label className="font-bold text-sm">{pick(l, "السجل التجاري (PDF)", "Commercial registration (PDF)")} {star}</Label>
            <DocumentUploadButton purpose="commercial_register" testId="upload-cr-pdf" existingUrl={values.commercialRegImageUrl} onUploaded={(u) => onChange({ commercialRegImageUrl: u })} onRemove={() => onChange({ commercialRegImageUrl: "" })} onUploadingChange={track("cr")} />
            <Err msg={errors.commercialRegImageUrl} />
          </div>
          <div className="space-y-1.5">
            <Label className="font-bold text-sm">{pick(l, "الاتفاقية (PDF)", "Agreement (PDF)")} {star}</Label>
            <DocumentUploadButton purpose="agreement" testId="upload-agreement-pdf" existingUrl={values.agreementFileUrl} onUploaded={(u) => onChange({ agreementFileUrl: u })} onRemove={() => onChange({ agreementFileUrl: "" })} onUploadingChange={track("agreement")} />
            <Err msg={errors.agreementFileUrl} />
          </div>
          <div className="space-y-1.5">
            <Label className="font-bold text-sm">{pick(l, "رخصة المحل (PDF)", "Shop license (PDF)")} {star}</Label>
            <DocumentUploadButton purpose="shop_license" testId="upload-license-pdf" existingUrl={values.shopLicenseImageUrl} onUploaded={(u) => onChange({ shopLicenseImageUrl: u })} onRemove={() => onChange({ shopLicenseImageUrl: "" })} onUploadingChange={track("license")} />
            <Err msg={errors.shopLicenseImageUrl} />
          </div>
        </div>
      </FormSection>
    </>
  );
}

/** Helper text for venue photos. The public gallery renders at 16:9 (aspect-video). */
export function VenuePhotoHint() {
  const { language } = useLanguage();
  return (
    <p className="text-[11px] text-muted-foreground" data-testid="hint-venue-photo">
      {language === "en"
        ? "Landscape 16:9 recommended, 1600×900 px. JPG, PNG or WEBP, up to 5 MB each. The public gallery shows photos at 16:9."
        : "يُنصح بصورة أفقية 16:9 بمقاس 1600×900 بكسل. JPG أو PNG أو WEBP حتى 5 ميجابايت للصورة. يعرض المعرض العام الصور بنسبة 16:9."}
    </p>
  );
}
