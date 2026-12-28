import { useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { trackEvent } from "@/lib/analytics";
import { useCreateOwnerBranch, useListCities, getListOwnerBranchesQueryKey } from "@workspace/api-client-react";
import { ArrowLeft, ArrowRight, AlertCircle, Loader2, Save, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  BranchSettingsFields, EMPTY_BRANCH_SETTINGS, validateBranchSettings,
  type BranchSettingsErrors, type BranchSettingsValues,
} from "@/components/branch-settings-form";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/auth";
import { apiErrorMessage } from "@/lib/branch-locale";
import { pick, type Lang } from "@/lib/billing-format";
import { useLanguage } from "@/lib/i18n";

/**
 * /vendor/branches/new — the Branch Settings page itself.
 * Nothing is persisted until the owner saves; saving creates the complete branch in one request.
 */
export default function VendorBranchNewPage() {
  const { language, direction } = useLanguage();
  const l = (language === "en" ? "en" : "ar") as Lang;
  const [, navigate] = useLocation();
  const { setActiveBranchId, refetch } = useAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: cities, isLoading: citiesLoading } = useListCities();
  const createBranch = useCreateOwnerBranch();

  const [values, setValues] = useState<BranchSettingsValues>(EMPTY_BRANCH_SETTINGS);
  const [errors, setErrors] = useState<BranchSettingsErrors>({});
  const [docsBusy, setDocsBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const submitting = useRef(false);

  const patch = (p: Partial<BranchSettingsValues>) => {
    setValues((v) => ({ ...v, ...p }));
    setErrors((e) => {
      const n = { ...e };
      for (const k of Object.keys(p)) delete n[k as keyof BranchSettingsErrors];
      return n;
    });
  };


  const busy = createBranch.isPending || createBranch.isSuccess;
  const uploadsBusy = docsBusy;

  const save = () => {
    if (submitting.current || busy || uploadsBusy) return;
    setServerError(null);
    const e = validateBranchSettings(values, { language, mode: "create", galleryCount: 0 });
    if (Object.keys(e).length) {
      setErrors(e);
      toast({ variant: "destructive", title: pick(l, "يرجى إكمال جميع الحقول الإلزامية", "Please complete all required fields"), description: Object.values(e).slice(0, 4).join(" • ") });
      document.querySelector("[role=alert]")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const v = values;
    submitting.current = true;
    createBranch.mutate(
      {
        data: {
          name: v.name.trim(), nameEn: v.nameEn.trim(),
          summary: v.summary.trim(), summaryEn: v.summaryEn.trim(),
          cuisineType: v.cuisineType, cuisineTypeEn: v.cuisineTypeEn.trim(),
          cityId: v.cityId, cityEn: v.cityEn.trim(), kind: v.kind,
          phone: v.phone.trim().replace(/\s/g, ""), email: v.email.trim().toLowerCase(),
          googleMapsUrl: v.googleMapsUrl.trim(),
          commercialRegName: v.commercialRegName.trim(),
          shopLicenseNumber: v.shopLicenseNumber.trim(),
          commercialRegImageUrl: v.commercialRegImageUrl,
          shopLicenseImageUrl: v.shopLicenseImageUrl,
        },
      },
      {
        onSuccess: async (branch) => {
          trackEvent("branch_added", { kind: v.kind });
          toast({ title: pick(l, "تم حفظ إعدادات الفرع", "Branch settings saved"), description: pick(l, "أكمل الباقات والمنيو ثم أرسل طلب الاعتماد.", "Add packages and menu, then submit for approval.") });
          void queryClient.invalidateQueries({ queryKey: getListOwnerBranchesQueryKey() });
          setActiveBranchId(branch.id);
          await refetch();
          navigate(`/vendor/branches/${branch.id}`, { replace: true });
        },
        onError: (err) => {
          submitting.current = false;
          const msg = apiErrorMessage(err, pick(l, "تعذّر حفظ الفرع، حاول مرة أخرى", "Could not save the branch. Please try again."));
          setServerError(msg);
          toast({ variant: "destructive", title: pick(l, "خطأ", "Error"), description: msg });
        },
      },
    );
  };

  const Back = direction === "rtl" ? ArrowRight : ArrowLeft;

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 pb-28 space-y-6" dir={direction}>
      <div className="space-y-3">
        <Link href="/vendor" data-testid="link-back-vendor" className="inline-flex items-center gap-1.5 text-sm font-bold text-muted-foreground hover:text-foreground transition-colors">
          <Back className="h-4 w-4" /> {pick(l, "اللوحة الرئيسية", "Main dashboard")}
        </Link>
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center shrink-0">
            <Settings2 className="h-7 w-7 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight" data-testid="text-branch-settings-title">{pick(l, "إعدادات الفرع", "Branch Settings")}</h1>
            <p className="text-sm text-muted-foreground">{pick(l, "جميع الحقول إلزامية. لن يُنشأ الفرع إلا عند الحفظ.", "All fields are required. The branch is created only when you save.")}</p>
          </div>
        </div>
      </div>

      {serverError && (
        <div role="alert" data-testid="text-create-error" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 flex items-start gap-2 text-sm text-red-700 font-bold">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" /> {serverError}
        </div>
      )}

      <form onSubmit={(e) => { e.preventDefault(); save(); }} className="space-y-6" noValidate>
        <BranchSettingsFields mode="create" values={values} onChange={patch} errors={errors} cities={cities} citiesLoading={citiesLoading} onBusyChange={setDocsBusy} />

        <div className="sticky bottom-4 z-20 rounded-2xl border bg-background/95 backdrop-blur shadow-lg p-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <p className="text-xs text-muted-foreground flex-1">{pick(l, "بعد الحفظ تنتقل لإدارة الفرع لإضافة الباقات والمنيو وإرسال طلب الاعتماد.", "After saving you go to branch management to add packages, menu, and submit for approval.")}</p>
          <Button type="button" variant="outline" className="rounded-xl h-11" onClick={() => navigate("/vendor")} disabled={busy} data-testid="button-cancel">{pick(l, "إلغاء", "Cancel")}</Button>
          <Button type="submit" disabled={busy || uploadsBusy} className="rounded-xl h-11 px-6 font-bold gap-2" data-testid="button-save-branch-settings">
            {uploadsBusy ? <><Loader2 className="h-4 w-4 animate-spin" /> {pick(l, "جاري رفع الملفات...", "Uploading files...")}</>
              : busy ? <><Loader2 className="h-4 w-4 animate-spin" /> {pick(l, "جاري الحفظ...", "Saving...")}</>
              : <><Save className="h-4 w-4" /> {pick(l, "حفظ إعدادات الفرع", "Save branch settings")}</>}
          </Button>
        </div>
      </form>
    </div>
  );
}
