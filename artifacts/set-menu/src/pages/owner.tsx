import { PackageTextSuggest } from "@/components/package-text-suggest";
import { useState, useRef, useEffect } from "react";
import { AdPlacementSelect } from "@/components/ad-placement-select";
import { AdSlotAvailability, AdSlotBadge, type AdSlotSummary } from "@/components/ad-slot-availability";
import { AdSlotPricingGuide } from "@/components/ad-slot-pricing-guide";
import { MapAdSlidesEditor, type MapAdSlideDraft } from "@/components/map-ad-slides-editor";
import { adPlacementLabel } from "@/lib/ad-placement";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";
import { useLocation } from "wouter";
import {
  useGetRestaurant,
  useUpdateRestaurantProfile,
  useUpdateMealPackage,
  useCreateMealPackage,
  useDeleteMealPackage,
  useReplaceMenuItems,
  useReplaceRestaurantGallery,
  useCreateOwnerBranch,
  useListOwnerBranches,
  useGetOwnerProfile,
  getGetOwnerProfileQueryKey,
  useGetOwnerRegistrationAgreement,
  getGetOwnerRegistrationAgreementQueryKey,
  useMarkAllMessagesRead,
  useUpdateOwnerProfile,
  useRequestBranchApproval,
  useUpdateOwnBranchSubscription,
  useCreateOwnerAd,
  getGetRestaurantQueryKey,
  useListCities,
  useListOwnerMessages,
  useListOwnerSentMessages,
  getListOwnerSentMessagesQueryKey,
  useMarkMessageRead,
  useListOwnerInvoices,
  getListOwnerInvoicesQueryKey,
  getListOwnerBranchesQueryKey,
  useGetOwnerBranchBilling,
  getGetOwnerBranchBillingQueryKey,
  useSendOwnerMessage,
  getListOwnerMessagesQueryKey,
  useChangeOwnerPassword,
  useListOwnerAds,
  useUpdateOwnerAd,
  useGetOwnerBranch,
  getGetOwnerBranchQueryKey,
  type OwnerBranchDetail,
  getListOwnerAdsQueryKey,
  useDeleteOwnerAd,
  useGetOwnerBranchAnalytics,
  getGetOwnerBranchAnalyticsQueryKey,
  useUpdateOwnerBranchProfile,
  useDeleteOwnerBranch,
  type RestaurantDetail,
  type MealPackage,
  type MenuItem,
  type MealType,
  type OwnerAdItem,
} from "@workspace/api-client-react";
import { PasswordStrengthBar } from "@/components/admin-extensions";
import { trackEvent } from "@/lib/analytics";
import { BranchAdsManager } from "@/components/branch-ads-manager";
import { AdRenewalDates } from "@/components/ad-renewal-dates";
import { adDatePayload, adDay, adStatusAt, adStatusMeta, useAdBusinessDate, validAdRenewal } from "@/lib/ad-schedule";
import { VendorRegistrationAgreement } from "@/components/vendor-registration-agreement";
import { branchAdsQueryKey } from "@/lib/branch-ads-query";
import { CurrencyPriceInput, PricingCurrencyControl } from "@/components/currency-price-input";
import { useCurrency } from "@/lib/currency-context";
import { checkPasswordStrength } from "@/components/admin-constants";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  Save, Image as ImageIcon, Images, Palette, Plus, CheckCircle2, PhoneCall, MapPin,
  Share2, TrendingUp, LayoutDashboard, UtensilsCrossed, UserCog, Eye,
  LogOut, Lock, Trash2, GalleryHorizontal, Upload, ChevronLeft,
  ChevronRight, Sparkles, X, ClipboardList, GripVertical,
  Building2, Calendar, ChevronDown, GitBranch, Clock, Mail, Phone, Star,
  Hash, Receipt, Edit3, ArrowLeft, ShieldCheck, ChevronsUpDown, Check,
  Megaphone, Camera, Loader2,
  Bell, MessageSquare, FileCheck, FileText, Send, Pencil,
} from "lucide-react";
import { useAuth, type Branch } from "@/lib/auth";
import { useSecureImageUpload } from "@/hooks/use-secure-image-upload";
import { ImageUploadButton } from "@/components/image-upload";
import { missingPackageFields, packageFieldLabels, type PackageField } from "@/lib/package-fields";
import { processImageForUpload } from "@/lib/image-process";
import { cn } from "@/lib/utils";
import { DocumentUploadButton } from "@/components/document-upload";
import { BilingualRow, CuisineEnPicker, CuisinePicker, FormSection, MAPS_RE, PHONE_RE, inputCls } from "@/components/branch-fields";
import { apiErrorMessage, branchName, emptyToNull, localized, noTranslate, type LocalizableBranch } from "@/lib/branch-locale";
import { vendorBillingDate, vendorDate, subscriptionDaysLeft, remainingDaysLabel } from "@/lib/vendor-format";
import { syncSubscriptionCache, type SubscriptionSnapshot } from "@/lib/subscription-cache";
import { useLanguage } from "@/lib/i18n";
import { pick } from "@/lib/billing-format";
import { InvoicesCenter, DaysInput } from "@/components/vendor-billing";
import { BranchLegalDocumentsFields, BranchSettingsFields, EMPTY_BRANCH_SETTINGS, VenuePhotoHint, validateBranchSettings, type BranchSettingsErrors, type BranchSettingsValues } from "@/components/branch-settings-form";
import { IsoDateInput } from "@/components/iso-date-input";
import { ingredientsHint, ingredientsPlaceholder, ingredientsPlaceholderEn, minIngredientsFor, splitIngredients } from "@/lib/ingredients";
import { FIRST_SUBSCRIPTION_INVOICE_PAGE, normalizeDigits, parseDays } from "@/lib/billing-format";

/* ─── Meal type metadata ─── */
const MEAL_TYPE_META: Record<string, { label: string; color: string }> = {
  breakfast: { label: "فطور",       color: "bg-amber-100 text-amber-700" },
  lunch:     { label: "غداء",        color: "bg-orange-100 text-orange-700" },
  dinner:    { label: "عشاء",        color: "bg-indigo-100 text-indigo-700" },
  evening:   { label: "قهوة مساء",   color: "bg-rose-100 text-rose-700" },
  coffee:    { label: "قهوة",        color: "bg-amber-100 text-amber-800" },
};

/* ================================================================== */
/* MAIN ACCOUNT DASHBOARD                                               */
/* ================================================================== */
/* ─────────────────────────────────────────────────────────────────
   ChangeOwnerPasswordModal
───────────────────────────────────────────────────────────────── */
function ChangeOwnerPasswordModal({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const changePassword = useChangeOwnerPassword();
  const { toast } = useToast();
  const strength = checkPasswordStrength(form.newPassword);
  const confirmMismatch = !!form.confirmPassword && form.confirmPassword !== form.newPassword;
  const canSubmit = strength.ok && !confirmMismatch && !!form.confirmPassword;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!strength.ok) {
      toast({ variant: "destructive", title: "كلمة المرور ضعيفة", description: "يجب أن تكون 8 أحرف على الأقل وتحتوي على رقم ورمز خاص" });
      return;
    }
    if (form.newPassword !== form.confirmPassword) {
      toast({ variant: "destructive", title: "خطأ", description: "كلمة المرور الجديدة وتأكيدها غير متطابقتين" });
      return;
    }
    if (form.newPassword === form.currentPassword) {
      toast({ variant: "destructive", title: "خطأ", description: "كلمة المرور الجديدة يجب أن تختلف عن الحالية" });
      return;
    }
    changePassword.mutate(
      { data: { currentPassword: form.currentPassword, newPassword: form.newPassword, confirmPassword: form.confirmPassword } },
      {
        onSuccess: () => {
          toast({ title: "تم تغيير كلمة المرور بنجاح ✓" });
          onClose();
        },
        onError: async (err: unknown) => {
          let msg = "حدث خطأ، يرجى المحاولة مجدداً";
          try {
            const e = err as { response?: { json?: () => Promise<{ error?: string }> } };
            const data = await e?.response?.json?.();
            if (data?.error) msg = data.error;
          } catch {}
          toast({ variant: "destructive", title: "خطأ", description: msg });
        },
      }
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4" dir="rtl">
      <div className="w-full max-w-md bg-background rounded-[1.5rem] shadow-2xl border overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b bg-muted/30">
          <h2 className="font-black text-lg flex items-center gap-2">
            <Lock className="w-5 h-5 text-primary" /> تغيير كلمة المرور
          </h2>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-muted flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold mb-1.5 text-muted-foreground">كلمة المرور الحالية</label>
            <input
              type="password"
              required
              maxLength={128}
              value={form.currentPassword}
              onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
              className="w-full h-11 px-4 rounded-xl border bg-muted/30 focus:bg-background focus:ring-2 focus:ring-primary focus:border-transparent outline-none text-sm text-left transition-all"
              dir="ltr"
              autoComplete="current-password"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1.5 text-muted-foreground">كلمة المرور الجديدة</label>
            <input
              type="password"
              required
              minLength={8}
              maxLength={128}
              value={form.newPassword}
              onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
              className="w-full h-11 px-4 rounded-xl border bg-muted/30 focus:bg-background focus:ring-2 focus:ring-primary focus:border-transparent outline-none text-sm text-left transition-all"
              dir="ltr"
              autoComplete="new-password"
            />
            <PasswordStrengthBar password={form.newPassword} />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1.5 text-muted-foreground">تأكيد كلمة المرور الجديدة</label>
            <input
              type="password"
              required
              minLength={8}
              maxLength={128}
              value={form.confirmPassword}
              onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
              className={`w-full h-11 px-4 rounded-xl border bg-muted/30 focus:bg-background focus:ring-2 focus:ring-primary focus:border-transparent outline-none text-sm text-left transition-all ${confirmMismatch ? "border-red-300" : ""}`}
              dir="ltr"
              autoComplete="new-password"
            />
            {confirmMismatch && <p className="text-xs text-red-500 mt-1">كلمتا المرور غير متطابقتين</p>}
          </div>
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 rounded-xl border text-sm font-bold hover:bg-muted transition-colors"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={changePassword.isPending || !canSubmit}
              className="flex-1 h-11 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:bg-primary/90 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
            >
              {changePassword.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
              حفظ كلمة المرور
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function MainAccountDashboard({
  branches,
  onManageBranch,
  onLogout,
  onAddBranch,
  onBranchesChanged,
}: {
  branches: Branch[];
  onManageBranch: (id: number) => void;
  onLogout: () => void;
  onAddBranch: () => void;
  onBranchesChanged: () => void;
}) {
  const { data: profile, error: profileError, refetch: refetchProfile } = useGetOwnerProfile({
    query: { queryKey: getGetOwnerProfileQueryKey(), refetchInterval: 15_000, refetchOnWindowFocus: true },
  });
  const { language } = useLanguage();
  const updateProfile = useUpdateOwnerProfile();
  useEffect(() => {
    const timer = window.setInterval(onBranchesChanged, 30_000);
    window.addEventListener("focus", onBranchesChanged);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", onBranchesChanged); };
  }, [onBranchesChanged]);
  const deleteOwnerBranchMut = useDeleteOwnerBranch();
  const { data: cities } = useListCities();
  const { toast } = useToast();

  const [isDeactivated, setIsDeactivated] = useState(false);

  useEffect(() => {
    const err = profileError as { status?: number } | null;
    if (err?.status === 401) {
      onLogout();
    }
    if (err?.status === 403) {
      // Show deactivation banner; log out after a short delay so the user can read it
      setIsDeactivated(true);
      setTimeout(() => {
        onLogout();
      }, 4000);
    }
  }, [profileError, onLogout]);

  const { data: messages = [], refetch: refetchMessages } = useListOwnerMessages(undefined, {
    query: { queryKey: getListOwnerMessagesQueryKey(), refetchInterval: 30_000, refetchOnWindowFocus: true },
  });
  const { data: sentMessages = [] } = useListOwnerSentMessages({
    query: { queryKey: getListOwnerSentMessagesQueryKey(), refetchInterval: 60_000, refetchOnWindowFocus: true },
  });
  const { data: ownerInvoices = [] } = useListOwnerInvoices(FIRST_SUBSCRIPTION_INVOICE_PAGE, { query: { queryKey: getListOwnerInvoicesQueryKey(FIRST_SUBSCRIPTION_INVOICE_PAGE), refetchOnWindowFocus: true, staleTime: 30_000 } });
  const pendingInvoiceTotal = branches.reduce((n, b) => n + (b.pendingInvoiceCount ?? 0), 0);
  const [quickView, setQuickView] = useState<null | "invoices" | "ads">(null);
  const { data: ownerAds = [] } = useListOwnerAds(undefined, {
    query: { queryKey: getListOwnerAdsQueryKey(), refetchOnWindowFocus: true, refetchInterval: quickView === "ads" ? 30_000 : false },
  });
  const today = useAdBusinessDate();
  const deleteOwnerAd = useDeleteOwnerAd();
  const updateOwnerAd = useUpdateOwnerAd();
  const [editingAdId, setEditingAdId] = useState<number | null>(null);
  const [adEditForm, setAdEditForm] = useState<{ title: string; description: string }>({ title: "", description: "" });
  const [adRenewal, setAdRenewal] = useState({ startDate: "", endDate: "" });
  const ownerQueryClient = useQueryClient();
  const markRead = useMarkMessageRead();
  const markAllRead = useMarkAllMessagesRead();
  const sendOwnerMessage = useSendOwnerMessage();
  const unreadCount = messages.filter((m) => !m.isRead).length;

  const [inboxOpen, setInboxOpen] = useState(false);
  const [inboxTab, setInboxTab] = useState<"messages" | "sent">("messages");
  const [agreementOpen, setAgreementOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Branch | null>(null);
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeForm, setComposeForm] = useState({ restaurantId: "", subject: "", body: "" });

  // Listen for "owner:open-compose" events dispatched by child components (e.g. profile tab's "طلب تعديل" button)
  useEffect(() => {
    const handler = () => {
      const raw = sessionStorage.getItem("owner:open-compose");
      if (!raw) return;
      try {
        const { restaurantId, restaurantName } = JSON.parse(raw) as { restaurantId: number; restaurantName: string };
        sessionStorage.removeItem("owner:open-compose");
        setInboxOpen(true);
        setInboxTab("messages");
        setComposeOpen(true);
        setComposeForm((f) => ({
          ...f,
          restaurantId: String(restaurantId),
          body: f.body.trim() ? f.body : `مرحباً، أرغب في تعديل البيانات المحمية للفرع "${restaurantName}". البيانات المطلوب تعديلها: `,
          subject: f.subject.trim() ? f.subject : "طلب تعديل بيانات محمية",
        }));
      } catch { /* ignore parse errors */ }
    };
    window.addEventListener("owner:open-compose", handler);
    return () => window.removeEventListener("owner:open-compose", handler);
  }, []);

  const [editOpen, setEditOpen] = useState(false);
  const [acceptedProfileTermsVersion, setAcceptedProfileTermsVersion] = useState<string | null>(null);
  const profileAgreement = useGetOwnerRegistrationAgreement({
    query: {
      queryKey: getGetOwnerRegistrationAgreementQueryKey(),
      enabled: editOpen,
      staleTime: 0,
      refetchOnWindowFocus: true,
    },
  });
  const [accountDocumentUploading, setAccountDocumentUploading] = useState(false);
  const [editForm, setEditForm] = useState({ name: "", phone: "", vatNumber: "", commercialRegNumber: "", commercialRegFileUrl: "" });
  const [showChangePwd, setShowChangePwd] = useState(false);

  const en = language === "en";
  const cityName = (b: Branch) => {
    const c = cities?.find((x) => x.id === b.cityId);
    return en ? (b.cityEn || c?.nameEn || c?.nameAr || b.cityNameAr || "—") : (b.cityNameAr || c?.nameAr || "—");
  };
  const kindLabel: Record<string, string> = { restaurant: "مطعم", cafe: "كافيه" };
  const statusColor = (s: string) =>
    s === "approved" ? "text-emerald-600 bg-emerald-50 border-emerald-200"
    : s === "rejected" ? "text-red-600 bg-red-50 border-red-200"
    : "text-amber-600 bg-amber-50 border-amber-200";
  const statusLabel = (s: string) =>
    s === "draft" ? "مسودة" : s === "approved" ? "معتمد" : s === "rejected" ? "مرفوض" : "قيد المراجعة";

  const openEdit = () => {
    const pending = profile?.profileReview?.status === "pending" ? profile.profileReview.changes : {};
    setEditForm({
      name: pending.name ?? profile?.name ?? "",
      phone: "phone" in pending ? pending.phone ?? "" : profile?.phone ?? "",
      vatNumber: "vatNumber" in pending ? pending.vatNumber ?? "" : profile?.vatNumber ?? "",
      commercialRegNumber: "commercialRegNumber" in pending ? pending.commercialRegNumber ?? "" : profile?.commercialRegNumber ?? "",
      commercialRegFileUrl: "commercialRegFileUrl" in pending ? pending.commercialRegFileUrl ?? "" : profile?.commercialRegFileUrl ?? "",
    });
    setAcceptedProfileTermsVersion(null);
    setEditOpen(true);
  };

  const handleSaveProfile = () => {
    const trimmedName  = editForm.name.trim();
    const trimmedPhone = editForm.phone.trim().replace(/\s/g, "");
    const trimmedVat   = editForm.vatNumber.trim();
    const trimmedCrn   = editForm.commercialRegNumber.trim();

    if (!trimmedName) {
      toast({ variant: "destructive", title: "خطأ", description: "الاسم مطلوب" }); return;
    }
    if (trimmedPhone && !/^(05\d{8}|\+9665\d{8})$/.test(trimmedPhone)) {
      toast({ variant: "destructive", title: "رقم التواصل غير صالح", description: "أدخل رقماً سعودياً (05XXXXXXXX أو +9665XXXXXXXX)" }); return;
    }
    if (trimmedCrn && !/^\d{10}$/.test(trimmedCrn)) {
      toast({ variant: "destructive", title: "رقم السجل التجاري", description: "يجب أن يتكون من 10 أرقام" }); return;
    }
    if (!profileAgreement.data || acceptedProfileTermsVersion !== profileAgreement.data.version) {
      toast({ variant: "destructive", title: en ? "Agreement acceptance required" : "الموافقة على الشروط مطلوبة",
        description: en ? "Review and accept the current registration terms before saving." : "يرجى مراجعة شروط التسجيل الحالية والموافقة عليها قبل الحفظ." });
      return;
    }

    updateProfile.mutate(
      {
        data: {
          name: trimmedName,
          phone: trimmedPhone,
          vatNumber: trimmedVat,
          commercialRegNumber: trimmedCrn,
          commercialRegFileUrl: editForm.commercialRegFileUrl,
          agreementVersion: profileAgreement.data.version,
          agreementAccepted: true,
        }
      },
      {
        onSuccess: (data) => {
          toast({ title: language === "en" ? "Saved" : "تم الحفظ",
            description: data.profileReview?.status === "pending"
              ? language === "en" ? "Your changes are pending Super Admin approval." : "تعديلاتك قيد الموافقة من الإدارة المركزية."
              : language === "en" ? "No new changes." : "لا توجد تعديلات جديدة." });
          setEditOpen(false);
          void refetchProfile();
        },
        onError: (err) => {
          if ((err as { status?: number }).status === 409) {
            setAcceptedProfileTermsVersion(null);
            void ownerQueryClient.invalidateQueries({ queryKey: getGetOwnerRegistrationAgreementQueryKey() });
          }
          toast({ variant: "destructive", title: language === "en" ? "Could not save" : "تعذر الحفظ", description: apiErrorMessage(err, language === "en" ? "Please try again." : "يرجى المحاولة مجدداً.") });
        },
      }
    );
  };

  return (
    <div className="space-y-6 pb-24" dir="rtl">
      {profile?.profileReview && (
        <div className="rounded-2xl border p-4 bg-muted/30 text-sm" data-testid="profile-review-status" data-no-translate>
          {profile.profileReview.status === "pending"
            ? language === "en" ? "Account changes pending approval. Approved details remain in effect until review." : "تعديلات الحساب قيد الموافقة. تبقى البيانات المعتمدة سارية حتى مراجعتها."
            : profile.profileReview.status === "approved"
              ? language === "en" ? "Your account changes were approved." : "تمت الموافقة على تعديلات حسابك."
              : language === "en" ? "Your account changes were rejected. You can edit and resubmit." : "تم رفض تعديلات الحساب. يمكنك تعديل الطلب وإرساله مجدداً."}
        </div>
      )}
      {/* ── Deactivated Banner ── */}
      {isDeactivated && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-5 py-4 flex items-start gap-3">
          <span className="text-2xl">⚠️</span>
          <div>
            <p className="font-black text-red-700 text-sm">الحساب معطّل</p>
            <p className="text-red-600 text-xs mt-0.5">تم تعطيل حسابك من قِبل الإدارة. يرجى التواصل مع الدعم. سيتم تسجيل خروجك تلقائياً...</p>
          </div>
        </div>
      )}
      {/* ── Header ── */}
      <div className="relative overflow-hidden rounded-[2rem] bg-[linear-gradient(135deg,hsl(var(--primary)/0.15),hsl(var(--primary)/0.06)_40%,hsl(var(--background))_100%)] border shadow-[0_16px_50px_-25px_hsl(var(--primary)/0.35)] p-6 md:p-8">
        <div className="absolute -top-10 left-10 h-32 w-32 rounded-full bg-primary/10 blur-3xl" />
        <div className="relative flex flex-col md:flex-row md:items-start gap-5 justify-between">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-primary/15 flex items-center justify-center shrink-0">
              <Building2 className="h-8 w-8 text-primary" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground font-medium mb-0.5" data-no-translate>{language === "en" ? "Establishment Dashboard" : "لوحة تحكم المنشأة"}</p>
              <h1 className="text-2xl font-black leading-tight">
                {profile?.name ?? <span className="opacity-40">جاري التحميل...</span>}
              </h1>
              <p className="text-sm text-muted-foreground mt-0.5">{profile?.email}</p>
            </div>
          </div>
          <div className="flex gap-2 shrink-0 flex-wrap items-center">
            {/* Bell / Inbox */}
            <button
              onClick={() => setInboxOpen(true)}
              className="relative w-10 h-10 rounded-xl border flex items-center justify-center hover:bg-muted transition-colors"
            >
              <Bell className={cn("h-4 w-4 transition-colors", unreadCount > 0 && "text-primary")} />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] rounded-full bg-red-500 text-white text-[10px] font-black flex items-center justify-center px-1 border-2 border-background animate-pulse">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </button>
            <Button variant="outline" size="sm" onClick={openEdit}
              className="gap-2 rounded-xl border-primary/30 text-primary hover:bg-primary/5">
              <Edit3 className="h-3.5 w-3.5" /> تعديل الحساب
            </Button>
            <Button variant="outline" size="sm" onClick={() => setShowChangePwd(true)}
              className="gap-2 rounded-xl border-muted-foreground/30 text-muted-foreground hover:border-primary/40 hover:text-primary">
              <Lock className="h-3.5 w-3.5" /> كلمة المرور
            </Button>
            <Button variant="outline" size="sm" onClick={onLogout}
              className="gap-2 rounded-xl text-muted-foreground hover:text-destructive hover:border-destructive/40">
              <LogOut className="h-4 w-4" /> خروج
            </Button>
          </div>
        </div>
      </div>

      {/* ── Account Info Cards ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { icon: Phone, label: "رقم التواصل", value: profile?.phone ?? "—" },
          { icon: Hash, label: "السجل التجاري", value: profile?.commercialRegNumber ?? "—" },
          { icon: Receipt, label: "الرقم الضريبي", value: profile?.vatNumber ?? "—" },
          { icon: ShieldCheck, label: "الفروع النشطة", value: String(branches.filter(b => b.approvalStatus === "approved" && b.subscriptionStatus === "active" && b.subscriptionEndsAt != null && new Date(b.subscriptionEndsAt).getTime() >= Date.now()).length) + " / " + String(branches.length) },
        ].map(({ icon: Icon, label, value }) => (
          <div key={label} className="rounded-2xl border bg-card p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Icon className="h-3.5 w-3.5" />
              <span className="text-xs font-bold">{label}</span>
            </div>
            <p className="font-black text-sm truncate" dir="ltr">{value}</p>
          </div>
        ))}
      </div>

      {/* ── Quick access: invoices, ads and registration agreement ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" data-testid="quick-access">
        {([
          { key: "invoices" as const, icon: FileCheck, title: en ? "Invoices" : "الفواتير", sub: en ? "All branches" : "جميع الفروع", count: ownerInvoices.length === FIRST_SUBSCRIPTION_INVOICE_PAGE.limit ? `${ownerInvoices.length}+` : ownerInvoices.length, alert: pendingInvoiceTotal },
          { key: "ads" as const, icon: Megaphone, title: en ? "My Ads" : "إعلاناتي", sub: en ? "All branches" : "جميع الفروع", count: ownerAds.length, alert: 0 },
          { key: "agreement" as const, icon: FileText, title: en ? "Agreement" : "الاتفاقية", sub: en ? "Registration terms" : "شروط التسجيل", count: null, alert: 0 },
        ]).map((q) => (
          <button key={q.key} type="button" onClick={() => q.key === "agreement" ? setAgreementOpen(true) : setQuickView(q.key)} data-testid={`button-quick-${q.key}`}
            className="group relative rounded-2xl border-2 border-border/60 bg-card p-4 flex items-center gap-3 text-start hover:border-primary/40 hover:bg-primary/5 transition-colors">
            <span className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform"><q.icon className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-black text-sm">{q.title}</span>
              <span className="block text-[11px] text-muted-foreground">{q.sub}</span>
            </span>
            {q.count !== null && <span className="font-black text-lg tabular-nums" dir="ltr" data-no-translate>{q.count}</span>}
            {q.alert > 0 && <span className="absolute -top-1.5 -end-1.5 min-w-[20px] h-5 px-1 rounded-full bg-orange-500 text-white text-[10px] font-black flex items-center justify-center border-2 border-background" dir="ltr">{q.alert}</span>}
          </button>
        ))}
      </div>

      {/* ── CR File ── */}
      {profile?.commercialRegFileUrl && (
        <div className="rounded-2xl border bg-card p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
            <ShieldCheck className="h-5 w-5 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs text-muted-foreground font-bold">ملف السجل التجاري</p>
            <a href={profile.commercialRegFileUrl} target="_blank" rel="noopener noreferrer"
              className="text-primary text-sm font-bold hover:underline truncate block">
              عرض الملف ↗
            </a>
          </div>
        </div>
      )}

      {/* ── Branches Section ── */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-black text-lg flex items-center gap-2">
            <GitBranch className="h-5 w-5 text-primary" />
            الفروع والمنشآت
          </h2>
          <Button size="sm" variant="outline" onClick={onAddBranch} data-testid="button-new-branch"
            className="gap-2 rounded-xl border-primary/30 text-primary hover:bg-primary/5">
            <Plus className="h-4 w-4" /> فرع جديد
          </Button>
        </div>

        {branches.length === 0 ? (
          <div className="rounded-[1.5rem] border-2 border-dashed border-border/60 bg-muted/20 p-10 text-center space-y-3">
            <Building2 className="h-10 w-10 text-muted-foreground/40 mx-auto" />
            <p className="font-bold text-muted-foreground">لا توجد فروع بعد</p>
            <p className="text-sm text-muted-foreground/70">أضف فرعك الأول للبدء في إدارة منشأتك</p>
            <Button className="gap-2 rounded-xl mx-auto mt-2" onClick={onAddBranch} data-testid="button-first-branch">
              <Plus className="h-4 w-4" /> إضافة الفرع الأول
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {branches.map((branch) => (
              <div key={branch.id}
                className={cn(
                  "rounded-2xl border-2 bg-card p-5 flex items-center gap-4",
                  branch.approvalStatus === "draft"
                    ? "border-primary/20 bg-primary/5"
                    : "border-border/60"
                )}>
                {branch.logoUrl ? (
                  <img src={branch.logoUrl} alt={branch.name} className="w-12 h-12 rounded-xl object-contain bg-white p-1 shrink-0 border border-border/40" />
                ) : (
                  <div className={cn(
                    "w-12 h-12 rounded-xl flex items-center justify-center shrink-0",
                    branch.approvalStatus === "draft" ? "bg-primary/15" : "bg-primary/10"
                  )}>
                    <Building2 className="h-6 w-6 text-primary" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-black text-base" {...noTranslate}>{branchName(branch, language)}</span>
                    <span className="text-xs text-muted-foreground font-medium">
                      {kindLabel[branch.kind] ?? branch.kind}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <span className="text-sm text-muted-foreground" data-no-translate>{cityName(branch)}</span>
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full border ${statusColor(branch.approvalStatus)}`}>
                      {statusLabel(branch.approvalStatus)}
                    </span>
                    {(branch.pendingInvoiceCount ?? 0) > 0 && (
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full border text-orange-600 bg-orange-50 border-orange-200 flex items-center gap-1">
                        <span className="inline-block w-1.5 h-1.5 rounded-full bg-orange-500 animate-pulse" />
                        {branch.pendingInvoiceCount} فاتورة معلقة
                      </span>
                    )}
                    {branch.approvalStatus === "pending" && (
                      <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5">
                        قيد المراجعة من الإدارة
                      </span>
                    )}
                    {branch.requiresReApproval && branch.approvalStatus !== "pending" && (
                      <span className="text-xs text-orange-700 bg-orange-50 border border-orange-200 rounded-full px-2 py-0.5 flex items-center gap-1">
                        <span className="inline-block w-1.5 h-1.5 rounded-full bg-orange-500 animate-pulse" />
                        يتطلب إعادة مراجعة
                      </span>
                    )}
                    {branch.approvalStatus === "rejected" && branch.rejectionReason && (
                      <span className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-full px-2 py-0.5 max-w-[200px] truncate" title={branch.rejectionReason}>
                        ✗ {branch.rejectionReason}
                      </span>
                    )}
                    {branch.rating !== undefined && branch.ratingCount !== undefined && branch.ratingCount > 0 && (
                      <span className="text-xs flex items-center gap-0.5 text-amber-600 font-bold">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        {parseFloat(String(branch.rating)).toFixed(1)}
                        <span className="text-muted-foreground font-normal">({branch.ratingCount})</span>
                      </span>
                    )}
                    {branch.createdAt && (
                      <span className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                        <Calendar className="h-3 w-3" />
                        {vendorDate(branch.createdAt)}
                      </span>
                    )}
                    {branch.startDate && <span className="text-xs font-bold text-amber-800" data-testid={`branch-start-${branch.id}`}>
                      {branch.startDate > vendorBillingDate()
                        ? pick(language, "النشر والاشتراك مجدولان في ", "Publication and subscription scheduled for ")
                        : pick(language, "تاريخ البدء: ", "Start date: ")}
                      <bdi dir="ltr" data-no-translate>{vendorDate(branch.startDate)}</bdi>
                    </span>}
                    {branch.approvalStatus === "approved" && (() => {
                      const endsAt = branch.subscriptionEndsAt ? new Date(branch.subscriptionEndsAt) : null;
                      const isReallyActive = branch.subscriptionStatus === "active" && !!branch.subscriptionEndsAt && subscriptionDaysLeft(branch.subscriptionEndsAt) >= 0;
                      return (
                        <>
                          <span className={`text-xs font-bold px-2 py-0.5 rounded-full border ${isReallyActive ? "text-emerald-600 bg-emerald-50 border-emerald-200" : "text-red-600 bg-red-50 border-red-200"}`}>
                            {isReallyActive && branch.startDate && branch.startDate > vendorBillingDate()
                              ? pick(language, "اشتراك مجدول", "Scheduled subscription")
                              : isReallyActive ? "اشتراك نشط" : branch.subscriptionStatus === "active" ? "انتهى الاشتراك" : "غير مشترك"}
                          </span>
                          {endsAt && !isNaN(endsAt.getTime()) && (!branch.startDate || branch.startDate <= vendorBillingDate()) && (
                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {isReallyActive ? "ينتهي" : "انتهى"} {vendorDate(endsAt)}
                            </span>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>
                <div className="flex flex-col gap-1.5 shrink-0">
                  {branch.approvalStatus === "draft" ? (
                    <Button size="sm" onClick={() => onManageBranch(branch.id)}
                      variant="outline"
                      className="gap-2 rounded-xl border-primary/40 text-primary hover:bg-primary/5">
                      <Edit3 className="h-4 w-4" />
                      إكمال الإعداد
                    </Button>
                  ) : branch.approvalStatus === "approved" ? (
                    <Button size="sm" onClick={() => onManageBranch(branch.id)}
                      className="gap-2 rounded-xl shadow-sm shadow-primary/20">
                      <LayoutDashboard className="h-4 w-4" />
                      إدارة الفرع
                    </Button>
                  ) : branch.approvalStatus === "rejected" ? (
                    <Button size="sm" onClick={() => onManageBranch(branch.id)}
                      variant="outline"
                      className="gap-2 rounded-xl border-red-300 text-red-600 hover:bg-red-50">
                      <Edit3 className="h-4 w-4" />
                      عرض وإعادة التقديم
                    </Button>
                  ) : (
                    <Button size="sm" onClick={() => onManageBranch(branch.id)}
                      variant="outline"
                      className="gap-2 rounded-xl border-amber-300 text-amber-700 hover:bg-amber-50">
                      <Clock className="h-3.5 w-3.5" />
                      عرض الفرع
                    </Button>
                  )}
                  {branch.approvalStatus === "approved" && (
                    <button
                      onClick={() => {
                        const url = `${window.location.origin}/restaurant/${branch.id}`;
                        if (navigator.clipboard?.writeText) {
                          void navigator.clipboard.writeText(url).then(() => toast({ title: "تم نسخ رابط المنشأة" }));
                        } else {
                          toast({ title: "رابط المنشأة", description: url });
                        }
                      }}
                      className="text-[10px] font-bold text-muted-foreground hover:text-primary flex items-center justify-center gap-1 transition-colors"
                      title="نسخ رابط الصفحة العامة"
                    >
                      <Share2 className="h-3 w-3" />
                      نسخ الرابط العام
                    </button>
                  )}
                  <button
                    onClick={() => setDeleteTarget(branch)}
                    disabled={deleteOwnerBranchMut.isPending}
                    data-testid={`button-delete-branch-${branch.id}`}
                    className="text-[10px] font-bold text-red-500 hover:text-red-600 flex items-center justify-center gap-1 transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="h-3 w-3" />
                    {en ? "Delete branch" : "حذف الفرع"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Edit Profile Dialog ── */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="rounded-[1.5rem] max-w-md" dir="rtl">
          <DialogHeader>
            <DialogTitle className="font-black text-xl flex items-center gap-2">
              <Edit3 className="h-5 w-5 text-primary" /> تعديل بيانات الحساب
            </DialogTitle>
            <DialogDescription className="text-muted-foreground text-sm">
              {language === "en" ? "Changes are submitted to Super Admin for approval before taking effect." : "تُرسل تعديلات الحساب والسجل التجاري للإدارة المركزية للموافقة قبل تطبيقها."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-2 max-h-[65dvh] overflow-y-auto pl-1">
            <div className="space-y-1.5">
              <Label className="font-bold text-sm">اسم الشركة / المؤسسة</Label>
              <Input value={editForm.name} onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                className="rounded-xl h-11 border-2 focus-visible:ring-primary" maxLength={100} />
            </div>
            <div className="space-y-1.5">
              <Label className="font-bold text-sm">رقم التواصل الرئيسي</Label>
              <Input value={editForm.phone} onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                className="rounded-xl h-11 border-2 focus-visible:ring-primary" dir="ltr" placeholder="05XXXXXXXX" maxLength={15} />
            </div>
            <div className="space-y-1.5">
              <Label className="font-bold text-sm">الرقم الضريبي (VAT)</Label>
              <Input value={editForm.vatNumber} onChange={(e) => setEditForm((f) => ({ ...f, vatNumber: e.target.value }))}
                className="rounded-xl h-11 border-2 focus-visible:ring-primary" dir="ltr" placeholder="3XXXXXXXXXXX003" maxLength={15} />
            </div>
            <div className="pt-2 border-t space-y-3">
              <p className="text-xs font-black text-muted-foreground uppercase tracking-wide">بيانات السجل التجاري</p>
              <div className="space-y-1.5">
                <Label className="font-bold text-sm">رقم السجل التجاري</Label>
                <Input value={editForm.commercialRegNumber} onChange={(e) => setEditForm((f) => ({ ...f, commercialRegNumber: e.target.value }))}
                  className="rounded-xl h-11 border-2 focus-visible:ring-primary" dir="ltr" placeholder="XXXXXXXXXX (10 أرقام)" maxLength={10} />
              </div>
              <div className="space-y-1.5">
                <Label className="font-bold text-sm">{language === "en" ? "Commercial Register (PDF)" : "ملف السجل التجاري (PDF)"}</Label>
                <DocumentUploadButton
                  purpose="commercial_register"
                  existingUrl={editForm.commercialRegFileUrl}
                  onUploadingChange={setAccountDocumentUploading}
                  onUploaded={(url: string) => setEditForm((f) => ({ ...f, commercialRegFileUrl: url }))}
                  onRemove={() => setEditForm((f) => ({ ...f, commercialRegFileUrl: "" }))}
                />
              </div>
            </div>
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-3" data-testid="profile-update-agreement">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary shrink-0" />
                <p className="text-sm font-black">{en ? "Registration agreement" : "شروط اتفاقية التسجيل"}</p>
              </div>
              {profileAgreement.isPending && <p role="status" className="text-xs text-muted-foreground">{en ? "Loading current terms…" : "جارٍ تحميل الشروط الحالية..."}</p>}
              {profileAgreement.isError && (
                <div role="alert" className="flex items-center justify-between gap-3 text-xs text-destructive">
                  <span>{en ? "Could not load the terms. Retry before saving." : "تعذر تحميل الشروط. أعد المحاولة قبل الحفظ."}</span>
                  <Button type="button" variant="outline" size="sm" onClick={() => void profileAgreement.refetch()}>{en ? "Retry" : "إعادة المحاولة"}</Button>
                </div>
              )}
              {profileAgreement.data && (
                <>
                  <p className="text-xs font-bold text-muted-foreground">
                    {en ? "Current version:" : "الإصدار الحالي:"} <bdi dir="ltr">{profileAgreement.data.version}</bdi>
                  </p>
                  <div className="max-h-36 overflow-y-auto rounded-lg border bg-background p-3 text-sm leading-6 whitespace-pre-wrap" dir="auto" data-no-translate>
                    {profileAgreement.data.text}
                  </div>
                  <label className="flex items-start gap-2 text-sm font-bold leading-6 cursor-pointer">
                    <input
                      type="checkbox"
                      className="mt-1 h-4 w-4 shrink-0 accent-primary"
                      checked={acceptedProfileTermsVersion === profileAgreement.data.version}
                      onChange={(event) => setAcceptedProfileTermsVersion(event.target.checked ? profileAgreement.data!.version : null)}
                      data-testid="checkbox-profile-agreement"
                    />
                    <span>
                      {en
                        ? `I have read and agree to the registration agreement, version ${profileAgreement.data.version}.`
                        : `قرأت شروط اتفاقية التسجيل وأوافق عليها، الإصدار ${profileAgreement.data.version}.`}
                    </span>
                  </label>
                </>
              )}
            </div>
            <Button onClick={handleSaveProfile} disabled={updateProfile.isPending || accountDocumentUploading || !editForm.name.trim() || profileAgreement.isPending || profileAgreement.isError || !profileAgreement.data || acceptedProfileTermsVersion !== profileAgreement.data.version}
              className="w-full h-11 rounded-xl font-bold gap-2">
              {updateProfile.isPending
                ? <><div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> جاري الحفظ...</>
                : <><Save className="h-4 w-4" /> حفظ التغييرات</>}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Inbox Dialog ── */}
      {inboxOpen && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200" dir="rtl">
          <div className="relative w-full max-w-lg bg-background rounded-t-[2rem] md:rounded-[2rem] shadow-2xl flex flex-col max-h-[90dvh] animate-in slide-in-from-bottom-4 md:zoom-in-95 duration-200">
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b shrink-0">
              <h2 className="font-black text-lg flex items-center gap-2">
                <Bell className="h-5 w-5 text-primary" />
                صندوق الوارد
              </h2>
              <button onClick={() => setInboxOpen(false)} className="w-9 h-9 rounded-full bg-muted flex items-center justify-center hover:bg-muted/80 transition-colors">
                <X className="h-4 w-4" />
              </button>
            </div>
            {/* Tab Switcher — scrollable strip so all 4 tabs fit on narrow screens */}
            <div className="flex gap-2 px-5 pt-4 pb-3 shrink-0 overflow-x-auto scrollbar-hide">
              {(
                [
                  { value: "messages" as const, icon: <MessageSquare className="h-3.5 w-3.5 shrink-0" />, label: "الرسائل", badge: unreadCount > 0 ? <span className="w-5 h-5 rounded-full bg-red-500 text-white text-[10px] font-black flex items-center justify-center shrink-0">{unreadCount}</span> : null },
                  { value: "sent"     as const, icon: <Send className="h-3.5 w-3.5 shrink-0" />,           label: "المُرسَلة", badge: sentMessages.length > 0 ? <span className={cn("w-5 h-5 rounded-full text-[10px] font-black flex items-center justify-center shrink-0", inboxTab === "sent" ? "bg-white/20 text-white" : "bg-muted-foreground/20 text-foreground/70")}>{sentMessages.length}</span> : null },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.value}
                  onClick={() => { setInboxTab(tab.value); setComposeOpen(false); }}
                  className={cn(
                    "shrink-0 h-9 px-3 rounded-xl text-sm font-bold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap",
                    inboxTab === tab.value ? "bg-primary text-primary-foreground shadow-sm" : "bg-muted text-muted-foreground hover:text-foreground"
                  )}
                >
                  {tab.icon}
                  {tab.label}
                  {tab.badge}
                </button>
              ))}
            </div>

            {/* Compose + mark-all-read buttons (messages and sent tabs) */}
            {(inboxTab === "messages" || inboxTab === "sent") && (
              <div className="px-5 pb-3 shrink-0 flex gap-2">
                <button
                  onClick={() => setComposeOpen((v) => !v)}
                  className="flex-1 h-9 rounded-xl border-2 border-dashed border-primary/40 text-primary text-sm font-bold flex items-center justify-center gap-1.5 hover:bg-primary/5 transition-colors"
                >
                  <Send className="h-3.5 w-3.5" />
                  مراسلة الإدارة
                </button>
                {unreadCount > 0 && (
                  <button
                    onClick={() => {
                      markAllRead.mutate({ params: undefined }, {
                        onSuccess: () => {
                          ownerQueryClient.setQueryData(getListOwnerMessagesQueryKey(), messages.map((m) => ({ ...m, isRead: true })));
                          void ownerQueryClient.invalidateQueries({ queryKey: getGetOwnerProfileQueryKey() });
                          void refetchMessages();
                        },
                        onError: (err) => toast({ variant: "destructive", title: language === "en" ? "Could not mark as read" : "تعذر تسجيل القراءة", description: apiErrorMessage(err, "") }),
                      });
                    }}
                    disabled={markRead.isPending}
                    className="h-9 px-3 rounded-xl border text-xs font-bold text-muted-foreground hover:bg-muted transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    قراءة الكل
                  </button>
                )}
              </div>
            )}

            {/* Compose form */}
            {(inboxTab === "messages" || inboxTab === "sent") && composeOpen && (
              <div className="mx-5 mb-3 rounded-2xl border-2 border-primary/20 bg-primary/5 p-4 space-y-3 shrink-0">
                <p className="text-xs font-black text-primary">رسالة جديدة للإدارة</p>
                <select
                  value={composeForm.restaurantId}
                  onChange={(e) => setComposeForm((f) => ({ ...f, restaurantId: e.target.value }))}
                  className="w-full h-9 rounded-xl border bg-background px-3 text-sm font-medium focus:outline-none focus:border-primary"
                  dir="rtl"
                >
                  <option value="">اختر المنشأة</option>
                  {branches.map((b) => (
                    <option key={b.id} value={String(b.id)} {...noTranslate}>{branchName(b, language)}</option>
                  ))}
                </select>
                <div className="space-y-1">
                  <input
                    value={composeForm.subject}
                    onChange={(e) => setComposeForm((f) => ({ ...f, subject: e.target.value.slice(0, 200) }))}
                    placeholder="الموضوع"
                    maxLength={200}
                    className="w-full h-9 rounded-xl border bg-background px-3 text-sm font-medium focus:outline-none focus:border-primary"
                    dir="rtl"
                  />
                  <p className={`text-[10px] text-left ${composeForm.subject.length > 150 ? "text-amber-600 font-bold" : "text-muted-foreground"}`}>{200 - composeForm.subject.length} حرف متبقٍ</p>
                </div>
                <div className="space-y-1">
                  <textarea
                    value={composeForm.body}
                    onChange={(e) => setComposeForm((f) => ({ ...f, body: e.target.value.slice(0, 2000) }))}
                    placeholder="نص الرسالة..."
                    rows={3}
                    maxLength={2000}
                    className="w-full rounded-xl border bg-background px-3 py-2 text-sm font-medium focus:outline-none focus:border-primary resize-none"
                    dir="rtl"
                  />
                  <p className={`text-[10px] text-left ${composeForm.body.length > 1500 ? "text-amber-600 font-bold" : "text-muted-foreground"}`}>{2000 - composeForm.body.length} حرف متبقٍ</p>
                </div>
                <div className="flex gap-2 justify-end">
                  <button
                    onClick={() => { setComposeOpen(false); setComposeForm({ restaurantId: "", subject: "", body: "" }); }}
                    className="h-8 px-4 rounded-xl border text-xs font-bold hover:bg-muted transition-colors"
                  >إلغاء</button>
                  <button
                    disabled={!composeForm.restaurantId || !composeForm.subject.trim() || !composeForm.body.trim() || sendOwnerMessage.isPending}
                    onClick={() => {
                      sendOwnerMessage.mutate(
                        { data: { restaurantId: Number(composeForm.restaurantId), subject: composeForm.subject.trim(), body: composeForm.body.trim() } },
                        {
                          onSuccess: () => {
                            toast({ title: "تم الإرسال ✓", description: "وصلت رسالتك للإدارة" });
                            setComposeOpen(false);
                            setComposeForm({ restaurantId: "", subject: "", body: "" });
                            void ownerQueryClient.invalidateQueries({ queryKey: getListOwnerMessagesQueryKey() });
                            void ownerQueryClient.invalidateQueries({ queryKey: getListOwnerSentMessagesQueryKey() });
                            setInboxTab("sent");
                          },
                          onError: (err) => toast({ variant: "destructive", title: language === "en" ? "Send failed" : "خطأ في الإرسال", description: apiErrorMessage(err, "") }),
                        }
                      );
                    }}
                    className="h-8 px-4 rounded-xl bg-primary text-primary-foreground text-xs font-bold flex items-center gap-1.5 hover:bg-primary/90 disabled:opacity-50 transition-colors"
                  >
                    {sendOwnerMessage.isPending
                      ? <><div className="w-3 h-3 rounded-full border-2 border-white/30 border-t-white animate-spin" /> جاري...</>
                      : <><Send className="h-3 w-3" /> إرسال</>}
                  </button>
                </div>
              </div>
            )}

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 pb-6 space-y-3">
              {inboxTab === "messages" ? (
                messages.length === 0 ? (
                  <div className="text-center py-12 space-y-2">
                    <MessageSquare className="h-10 w-10 text-muted-foreground/30 mx-auto" />
                    <p className="text-muted-foreground font-bold">لا يوجد رسائل بعد</p>
                    <p className="text-xs text-muted-foreground/70">ستظهر هنا الرسائل من الإدارة</p>
                  </div>
                ) : messages.map((msg) => (
                  <div
                    key={msg.id}
                    onClick={() => {
                      if (!msg.isRead && !markRead.isPending) {
                        markRead.mutate(
                          { messageId: msg.id },
                          { onSuccess: (updated) => {
                              ownerQueryClient.setQueryData(getListOwnerMessagesQueryKey(), messages.map((m) => m.id === updated.id ? updated : m));
                              void ownerQueryClient.invalidateQueries({ queryKey: getGetOwnerProfileQueryKey() });
                              void refetchMessages();
                            },
                            onError: (err) => toast({ variant: "destructive", title: language === "en" ? "Could not mark as read" : "تعذر تسجيل القراءة", description: apiErrorMessage(err, "") }),
                          }
                        );
                      }
                    }}
                    className={cn(
                      "rounded-2xl border p-4 space-y-2 cursor-pointer transition-all hover:shadow-sm",
                      msg.isRead ? "bg-card" : "bg-primary/5 border-primary/20"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {!msg.isRead && <span className="w-2 h-2 rounded-full bg-primary shrink-0 mt-0.5" />}
                        <span className="font-black text-sm truncate">{msg.subject}</span>
                      </div>
                      <span className="text-[10px] text-muted-foreground whitespace-nowrap shrink-0">
                        {vendorDate(msg.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed pr-4 line-clamp-3">{msg.body}</p>
                    <div className="flex items-center gap-1 pr-4 pt-0.5">
                      <Building2 className="h-3 w-3 text-muted-foreground/50" />
                      <span className="text-xs text-muted-foreground">{msg.restaurantName}</span>
                      {!msg.isRead && <span className="text-[10px] text-primary font-bold mr-auto">اضغط للقراءة</span>}
                      {msg.isRead && <span className="text-[10px] text-emerald-600 font-bold ms-auto" data-no-translate>{language === "en" ? "Read" : "تمت القراءة"}</span>}
                    </div>
                  </div>
                ))
              ) : inboxTab === "sent" ? (
                sentMessages.length === 0 ? (
                  <div className="text-center py-12 space-y-2">
                    <Send className="h-10 w-10 text-muted-foreground/30 mx-auto" />
                    <p className="text-muted-foreground font-bold">لا توجد رسائل مُرسَلة</p>
                    <p className="text-xs text-muted-foreground/70">ستظهر هنا رسائلك التي أرسلتها للإدارة</p>
                  </div>
                ) : sentMessages.map((msg) => (
                  <div key={msg.id} className="rounded-2xl border p-4 space-y-2 bg-card">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-black text-sm truncate">{msg.subject}</span>
                      <span className="text-[10px] text-muted-foreground whitespace-nowrap shrink-0">
                        {vendorDate(msg.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed line-clamp-3">{msg.body}</p>
                    <div className="flex items-center gap-1 pt-0.5">
                      <Building2 className="h-3 w-3 text-muted-foreground/50" />
                      <span className="text-xs text-muted-foreground">{msg.restaurantName}</span>
                      <span className={cn("text-[10px] font-bold mr-auto", msg.isRead ? "text-emerald-600" : "text-amber-600")}>
                        {msg.isRead ? "✓ تمت القراءة" : "قيد المراجعة"}
                      </span>
                    </div>
                  </div>
                ))
              ) : null}
            </div>
          </div>
        </div>
      )}
      {/* ── Quick view panel (invoices / ads) ── */}
      <VendorRegistrationAgreement open={agreementOpen} onOpenChange={setAgreementOpen} />
      {quickView && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/40 backdrop-blur-sm p-0 md:p-4" dir={en ? "ltr" : "rtl"} role="dialog" aria-modal="true" data-testid={`panel-quick-${quickView}`}>
          <div className="w-full max-w-2xl bg-background rounded-t-[2rem] md:rounded-[1.5rem] shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b shrink-0">
              <h2 className="font-black text-lg flex items-center gap-2">
                {quickView === "invoices" ? <FileCheck className="h-5 w-5 text-primary" /> : <Megaphone className="h-5 w-5 text-primary" />}
                {quickView === "invoices" ? (en ? "Invoices — all branches" : "الفواتير — جميع الفروع") : (en ? "My Ads — all branches" : "إعلاناتي — جميع الفروع")}
              </h2>
              <button onClick={() => { setQuickView(null); setEditingAdId(null); }} aria-label={en ? "Close" : "إغلاق"} data-testid="button-close-quick" className="w-9 h-9 rounded-full bg-muted flex items-center justify-center hover:bg-muted/80"><X className="h-4 w-4" /></button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
              {quickView === "invoices" ? <InvoicesCenter branches={branches} type="subscription" /> : (
                ownerAds.length === 0 ? (
                  <div className="text-center py-12 space-y-2">
                    <Megaphone className="h-10 w-10 text-muted-foreground/30 mx-auto" />
                    <p className="text-muted-foreground font-bold">لا يوجد إعلانات بعد</p>
                    <p className="text-xs text-muted-foreground/70">ستظهر هنا طلبات الإعلانات التي رفعتها</p>
                  </div>
                ) : ownerAds.map((ad: OwnerAdItem) => {
                  const status = adStatusAt(ad, today);
                  const meta = adStatusMeta(status, en);
                  const expired = status === "ended";
                  const canDelete = status !== "active";
                  const canEdit = expired || status === "paused" || status === "pending";
                  const isEditingThis = editingAdId === ad.id;
                  const title = normalizeDigits(localized(ad.title, ad.titleEn, language));
                  const description = normalizeDigits(localized(ad.description, ad.descriptionEn, language));
                  const venue = normalizeDigits(localized(ad.restaurantName, ad.restaurantNameEn, language));
                  return (
                    <div key={ad.id} data-testid={`card-owner-ad-${ad.id}`} className="rounded-2xl border bg-card p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span data-testid={`status-owner-ad-${ad.id}`} className={cn("text-[10px] font-black px-2 py-0.5 rounded-full", meta.cls)}>
                              {meta.label}
                            </span>
                            <bdi {...noTranslate} className="text-xs text-muted-foreground truncate">{venue}</bdi>
                          </div>
                          <p className="font-bold text-sm truncate"><bdi {...noTranslate}>{title}</bdi></p>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-xs text-muted-foreground">{adPlacementLabel(ad.placement, en)}</p>
                            <AdSlotBadge summary={(ad as { slotSummary?: AdSlotSummary | null }).slotSummary} placement={ad.placement} en={en} />
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span dir="ltr" data-no-translate className="text-[10px] text-muted-foreground whitespace-nowrap tabular-nums">
                            {vendorDate(ad.createdAt)}
                          </span>
                          {canEdit && !isEditingThis && (
                            <button
                              onClick={() => { setEditingAdId(ad.id); setAdEditForm({ title: ad.title ?? "", description: ad.description ?? "" }); setAdRenewal({ startDate: "", endDate: "" }); }}
                              className="w-7 h-7 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-600 flex items-center justify-center transition-colors"
                              title={expired ? (en ? "Renew ad dates" : "تجديد تواريخ الإعلان") : (en ? "Edit ad" : "تعديل الإعلان")}
                            ><Pencil className="h-3.5 w-3.5" /></button>
                          )}
                          {canDelete && (
                            <button
                              onClick={() => {
                                if (!confirm("هل تريد حذف هذا الإعلان؟")) return;
                                deleteOwnerAd.mutate(
                                  { adId: ad.id },
                                  {
                                    onSuccess: () => {
                                      void ownerQueryClient.invalidateQueries({ queryKey: getListOwnerAdsQueryKey() });
                                      toast({ title: "تم حذف الإعلان" });
                                    },
                                    onError: () => toast({ variant: "destructive", title: "تعذّر حذف الإعلان" }),
                                  }
                                );
                              }}
                              disabled={deleteOwnerAd.isPending}
                              className="w-7 h-7 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center transition-colors disabled:opacity-40"
                              title="حذف الإعلان"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      {isEditingThis ? (
                        <div className="space-y-2 border-t pt-3 mt-1">
                          <input className="w-full rounded-xl border px-3 py-2 text-sm bg-background" placeholder="عنوان الإعلان" value={adEditForm.title} onChange={(e) => setAdEditForm((f) => ({ ...f, title: e.target.value }))} />
                          <textarea className="w-full rounded-xl border px-3 py-2 text-sm bg-background resize-none" rows={2} placeholder="وصف (اختياري)" value={adEditForm.description} onChange={(e) => setAdEditForm((f) => ({ ...f, description: e.target.value }))} />
                          {expired && <AdRenewalDates range={adRenewal} today={today} id={`renew-owner-ad-${ad.id}`} onChange={setAdRenewal} />}
                          <div className="flex gap-2 pt-1">
                            <button
                              onClick={() => {
                                updateOwnerAd.mutate(
                                  { adId: ad.id, data: { title: adEditForm.title, description: adEditForm.description, ...(expired ? adDatePayload(adRenewal) : {}) } },
                                  {
                                    onSuccess: (saved) => {
                                      ownerQueryClient.setQueryData<OwnerAdItem[]>(getListOwnerAdsQueryKey(), (list) => list?.map((item) => item.id === ad.id ? { ...item, ...saved } : item));
                                      void ownerQueryClient.invalidateQueries({ queryKey: getListOwnerAdsQueryKey() });
                                      void ownerQueryClient.invalidateQueries({ queryKey: branchAdsQueryKey(ad.restaurantId) });
                                      setEditingAdId(null);
                                      toast({ title: expired ? (en ? "Ad sent for review" : "أُعيد إرسال الإعلان للمراجعة") : (en ? "Ad updated" : "تم تعديل الإعلان") });
                                    },
                                    onError: (err: unknown) => toast({ variant: "destructive", title: (err as { response?: { data?: { error?: string } } })?.response?.data?.error ?? "تعذّر تعديل الإعلان" }),
                                  }
                                );
                              }}
                              disabled={updateOwnerAd.isPending || !adEditForm.title.trim() || (expired && !validAdRenewal(adRenewal, today))}
                              className="flex-1 rounded-xl bg-primary text-primary-foreground text-sm font-bold py-2 disabled:opacity-40"
                            >حفظ</button>
                            <button onClick={() => setEditingAdId(null)} className="rounded-xl border px-4 py-2 text-sm font-bold hover:bg-muted">إلغاء</button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {description && <p className="text-xs text-muted-foreground line-clamp-2"><bdi {...noTranslate}>{description}</bdi></p>}
                          <p className="pt-1 text-start text-[11px] text-muted-foreground">
                            <bdi dir="ltr" data-no-translate data-testid={`dates-owner-ad-${ad.id}`} className="whitespace-nowrap tabular-nums">
                              {adDay(ad.startDate)} → {adDay(ad.endDate)}
                            </bdi>
                          </p>
                        </>
                      )}
                    </div>
                  );
                })
              )}
              {quickView === "ads" && (
                <section className="border-t pt-5 mt-5">
                  <InvoicesCenter branches={branches} type="ad" />
                </section>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Delete (archive) branch confirmation ── */}
      <Dialog open={!!deleteTarget} onOpenChange={(o) => { if (!o && !deleteOwnerBranchMut.isPending) setDeleteTarget(null); }}>
        <DialogContent className="rounded-[1.5rem] max-w-md" dir={en ? "ltr" : "rtl"}>
          <DialogHeader>
            <DialogTitle className="font-black text-xl flex items-center gap-2 text-destructive"><Trash2 className="h-5 w-5" /> {en ? "Delete branch" : "حذف الفرع"}</DialogTitle>
            <DialogDescription className="text-sm leading-relaxed">
              {en ? "You are about to delete " : "أنت على وشك حذف "}<span className="font-black text-foreground" data-no-translate>{deleteTarget ? branchName(deleteTarget, language) : ""}</span>.
            </DialogDescription>
          </DialogHeader>
          <ul className="text-xs text-muted-foreground space-y-1.5 list-disc ps-5">
            <li>{en ? "The branch disappears from your dashboard and from public listings." : "سيختفي الفرع من لوحتك ومن صفحات الزوار."}</li>
            <li>{en ? "Its running ads stop and unpaid pending invoices are cancelled." : "تتوقف إعلاناته الجارية وتُلغى فواتيره المعلقة غير المدفوعة."}</li>
            <li>{en ? "Paid and issued invoices are kept as financial history." : "تبقى الفواتير المدفوعة والصادرة محفوظة في السجل المالي."}</li>
            <li className="font-bold text-destructive">{en ? "You cannot undo this from your account." : "لا يمكنك التراجع عن هذا من حسابك."}</li>
          </ul>
          <div className="flex gap-2 pt-2">
            <Button variant="outline" className="flex-1 rounded-xl" onClick={() => setDeleteTarget(null)} disabled={deleteOwnerBranchMut.isPending} data-testid="button-cancel-delete-branch">{en ? "Keep branch" : "الإبقاء على الفرع"}</Button>
            <Button variant="destructive" className="flex-1 rounded-xl gap-2" disabled={deleteOwnerBranchMut.isPending} data-testid="button-confirm-delete-branch"
              onClick={() => {
                if (!deleteTarget) return;
                const id = deleteTarget.id;
                deleteOwnerBranchMut.mutate({ branchId: id }, {
                  onSuccess: () => {
                        trackEvent("branch_deleted", { source: "dashboard" });
                    toast({ title: en ? "Branch deleted" : "تم حذف الفرع" });
                    setDeleteTarget(null);
                    void ownerQueryClient.invalidateQueries({ queryKey: getListOwnerBranchesQueryKey() });
                    void ownerQueryClient.invalidateQueries({ queryKey: getGetRestaurantQueryKey(id) });
                    void ownerQueryClient.invalidateQueries({ queryKey: getGetOwnerBranchQueryKey(id) });
                    void ownerQueryClient.invalidateQueries({ queryKey: getListOwnerInvoicesQueryKey() });
                    void ownerQueryClient.invalidateQueries({ queryKey: getListOwnerAdsQueryKey() });
                    onBranchesChanged();
                  },
                  onError: (err) => toast({ variant: "destructive", title: en ? "Could not delete branch" : "تعذّر حذف الفرع", description: apiErrorMessage(err, en ? "Please try again." : "حاول مرة أخرى.") }),
                });
              }}>
              {deleteOwnerBranchMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              {en ? "Delete branch" : "حذف الفرع"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Change Password Modal ── */}
      {showChangePwd && <ChangeOwnerPasswordModal onClose={() => setShowChangePwd(false)} />}
    </div>
  );
}

/* ================================================================== */
/* BRANCH SWITCHER DROPDOWN                                             */
/* ================================================================== */
function BranchSwitcher({
  branches,
  activeBranchId,
  onSelect,
  onHome,
}: {
  branches: Branch[];
  activeBranchId: number;
  onSelect: (id: number) => void;
  onHome: () => void;
}) {
  const [open, setOpen] = useState(false);
  const active = branches.find((b) => b.id === activeBranchId);
  const { language, t } = useLanguage();
  const [, navigate] = useLocation();

  return (
    <div className="relative" dir="rtl">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-xl border border-border/60 bg-background px-3 py-2 text-sm font-bold hover:bg-muted/50 transition-colors"
      >
        <Building2 className="h-4 w-4 text-primary" />
        <span className="max-w-[120px] truncate" {...noTranslate}>{active ? branchName(active, language) : t("اختر فرع")}</span>
        <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute top-full mt-2 right-0 z-20 w-56 rounded-2xl border bg-card shadow-xl shadow-black/10 overflow-hidden">
            <div className="p-1.5 space-y-0.5">
              <button
                onClick={() => { onHome(); setOpen(false); }}
                className="w-full text-right flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold text-muted-foreground hover:bg-muted/60 transition-colors"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" />
                <span>اللوحة الرئيسية</span>
              </button>
              <div className="border-t border-border/40 my-1" />
              {branches.map((b) => (
                <button
                  key={b.id}
                  onClick={() => { onSelect(b.id); setOpen(false); }}
                  className={cn(
                    "w-full text-right flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold transition-colors",
                    b.id === activeBranchId
                      ? "bg-primary text-primary-foreground"
                      : "hover:bg-muted/60 text-foreground"
                  )}
                >
                  <Building2 className="h-4 w-4 shrink-0" />
                  <span className="truncate" {...noTranslate}>{branchName(b, language)}</span>
                  {b.approvalStatus === "pending" && <Clock className="h-3.5 w-3.5 shrink-0 opacity-70" />}
                </button>
              ))}
            </div>
            <div className="border-t p-1.5">
              <button
                className="w-full text-right flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold text-primary hover:bg-primary/10 transition-colors"
                onClick={() => { setOpen(false); navigate("/vendor/branches/new"); }}
                data-testid="button-switcher-new-branch"
              >
                <Plus className="h-4 w-4 shrink-0" />
                إضافة فرع جديد
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function AddAdDialog({ branchId, cityId, kind, trigger, onSuccess }: { branchId: number; cityId?: number | null; kind?: string | null; trigger: React.ReactNode; onSuccess?: () => void }) {
  const { t, direction, language } = useLanguage();
  const today = useAdBusinessDate();
  const [open, setOpen] = useState(false);
  const [openCalendar, setOpenCalendar] = useState<"start" | "end" | null>(null);
  const [form, setForm] = useState({
    title: "",
    titleEn: "",
    description: "",
    descriptionEn: "",
    startDate: "",
    endDate: "",
  });
  const [imageUrl, setImageUrl] = useState("");
  const [placement, setPlacement] = useState<"page" | "map" | "priority">("page");
  const [selectedSlot, setSelectedSlot] = useState<number>(1);
  const [mapExtraSlides, setMapExtraSlides] = useState<MapAdSlideDraft[]>([]);
  const createAd = useCreateOwnerAd();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const resetForm = () => {
    setPlacement("page");
    setSelectedSlot(1);
    setMapExtraSlides([]);
    setForm({ title: "", titleEn: "", description: "", descriptionEn: "", startDate: "", endDate: "" });
    setImageUrl("");
  };

  const handleSubmit = () => {
    const trimmedTitle = form.title.trim();
    const startTs = form.startDate ? new Date(form.startDate).getTime() : NaN;
    const isPriority = placement === "priority";
    const endTs = form.endDate ? new Date(form.endDate).getTime() : NaN;

    if ((!isPriority && !trimmedTitle) || !form.startDate || !form.endDate) {
      toast({ variant: "destructive", title: "خطأ", description: isPriority ? "تاريخا البداية والنهاية مطلوبان" : "عنوان الإعلان وتاريخي البداية والنهاية مطلوبة" });
      return;
    }
    if (!isPriority && !imageUrl) {
      toast({ variant: "destructive", title: "خطأ", description: "يرجى رفع صورة الإعلان" });
      return;
    }
    if (placement === "map" && mapExtraSlides.some((s) => !s.imageUrl.trim())) {
      toast({ variant: "destructive", title: "خطأ", description: "يرجى رفع صورة لكل شريحة مضافة في إعلان الخريطة أو حذف الشريحة الفارغة" });
      return;
    }
    const builtMediaSlides = placement === "map" && mapExtraSlides.length > 0
      ? [
          {
            imageUrl,
            title: trimmedTitle || null,
            titleEn: form.titleEn.trim() || null,
            description: form.description.trim() || null,
            descriptionEn: form.descriptionEn.trim() || null,
          },
          ...mapExtraSlides.map((s) => ({
            imageUrl: s.imageUrl.trim(),
            title: s.title.trim() || null,
            titleEn: s.titleEn.trim() || null,
            description: s.description.trim() || null,
            descriptionEn: s.descriptionEn.trim() || null,
          })),
        ]
      : undefined;
    if (!Number.isFinite(startTs) || !Number.isFinite(endTs)) {
      toast({ variant: "destructive", title: "تاريخ غير صالح", description: "يرجى إدخال تواريخ صحيحة" });
      return;
    }
    if (endTs < startTs) {
      toast({ variant: "destructive", title: "خطأ في التواريخ", description: "تاريخ الانتهاء يجب أن يكون بعد تاريخ البداية" });
      return;
    }
    // Start date must not be earlier than today
    if (form.startDate < today) {
      toast({ variant: "destructive", title: "تاريخ البداية غير صالح", description: "يجب أن يكون تاريخ البداية اليوم أو لاحقاً" });
      return;
    }
    createAd.mutate(
      {
        branchId,
        data: {
          placement,
          ...(placement === "map" ? {} : { preferredSlot: selectedSlot }),
          ...(builtMediaSlides ? { mediaSlides: builtMediaSlides } : {}),
          ...(isPriority ? {} : {
            imageUrl,
            title: trimmedTitle,
            titleEn: form.titleEn.trim() || null,
            description: form.description.trim() || undefined,
            descriptionEn: form.descriptionEn.trim() || null,
          }),
          startDate: new Date(form.startDate).toISOString(),
          endDate: new Date(form.endDate).toISOString(),
        },
      },
      {
        onSuccess: () => {
          trackEvent("ad_requested", { placement });
          toast({ title: "تم إرسال الإعلان", description: "سيظهر الإعلان بعد مراجعة الإدارة وتفعيله" });
          void queryClient.invalidateQueries({ queryKey: getListOwnerAdsQueryKey() });
          void queryClient.invalidateQueries({ queryKey: branchAdsQueryKey(branchId) });
          setOpenCalendar(null);
          setOpen(false);
          resetForm();
          onSuccess?.();
        },
        onError: (err) => toast({
          variant: "destructive",
          title: language === "en" ? "Could not submit ad" : "خطأ",
          description: apiErrorMessage(err, language === "en" ? "Could not submit the ad" : "تعذّر إرسال الإعلان"),
        }),
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { setOpen(nextOpen); if (!nextOpen) setOpenCalendar(null); }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="w-[calc(100%-1rem)] rounded-[1.5rem] max-w-2xl max-h-[90dvh] overflow-y-auto p-4 sm:p-6" dir={direction}
        onEscapeKeyDown={(event) => {
          if (!openCalendar) return;
          event.preventDefault();
          document.getElementById(`input-ad-${openCalendar}-date-calendar-trigger`)?.focus({ preventScroll: true });
          setOpenCalendar(null);
        }}>
        <DialogHeader>
          <DialogTitle className="font-black text-xl flex items-center gap-2">
            <Megaphone className="h-5 w-5 text-primary" />
            {t("ads.add")}
          </DialogTitle>
          <DialogDescription>سيتم مراجعة الإعلان من قبل الإدارة قبل ظهوره للزوار</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-2">
          <div className="sm:col-span-2">
            <AdPlacementSelect
              value={placement}
              onChange={(next) => {
                setPlacement(next);
                setSelectedSlot(1);
              }}
            />
          </div>
          <div className="sm:col-span-2">
            <AdSlotPricingGuide
              placement={placement}
              selectedSlot={selectedSlot}
              onSelectSlot={setSelectedSlot}
              startDate={form.startDate || undefined}
              endDate={form.endDate || undefined}
              en={language === "en"}
            />
          </div>
          <div className="sm:col-span-2">
            <AdSlotAvailability
              placement={placement}
              cityId={cityId}
              kind={kind}
              fromDate={form.startDate || undefined}
              en={language === "en"}
            />
          </div>
          {placement !== "priority" && (
            <>
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="font-bold text-sm">صورة الإعلان <span className="text-destructive">*</span></Label>
                <ImageUploadButton
                  onUploaded={setImageUrl}
                  existingUrl={imageUrl}
                  onRemove={() => setImageUrl("")}
                  label="ارفع صورة الإعلان"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label className="font-bold text-sm">عنوان الإعلان <span className="text-destructive">*</span></Label>
                <Input
                  placeholder="مثال: عرض خاص لهذا الأسبوع"
                  dir="rtl"
                  lang="ar"
                  value={form.title}
                  maxLength={100}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value.slice(0, 100) }))}
                  className="rounded-xl h-11 border-2 focus-visible:ring-primary"
                />
                {form.title.length > 70 && (
                  <p className="text-[10px] text-muted-foreground text-left">{form.title.length}/100</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ad-title-en" className="font-bold text-sm">{t("عنوان الإعلان بالإنجليزية")}</Label>
                <Input id="ad-title-en" data-testid="input-ad-title-en" dir="ltr" lang="en" value={form.titleEn} maxLength={100} onChange={(e) => setForm((f) => ({ ...f, titleEn: e.target.value }))} placeholder="Ad title (English)" className="rounded-xl h-11 border-2" />
              </div>
              <div className="space-y-1.5">
                <Label className="font-bold text-sm">وصف الإعلان</Label>
                <Textarea
                  placeholder="تفاصيل إضافية عن الإعلان"
                  dir="rtl"
                  lang="ar"
                  value={form.description}
                  maxLength={300}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value.slice(0, 300) }))}
                  className="rounded-xl min-h-24 border-2 focus-visible:ring-primary"
                />
                {form.description.length > 200 && (
                  <p className="text-[10px] text-muted-foreground text-left">{form.description.length}/300</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ad-description-en" className="font-bold text-sm">{t("وصف الإعلان بالإنجليزية")}</Label>
                <Textarea id="ad-description-en" data-testid="input-ad-description-en" dir="ltr" lang="en" value={form.descriptionEn} maxLength={300} onChange={(e) => setForm((f) => ({ ...f, descriptionEn: e.target.value }))} placeholder="Ad description (English)" className="rounded-xl min-h-24 border-2" />
              </div>
              {placement === "map" && (
                <div className="sm:col-span-2">
                  <MapAdSlidesEditor
                    slides={mapExtraSlides}
                    onChange={setMapExtraSlides}
                    en={language === "en"}
                  />
                </div>
              )}
            </>
          )}
          <div className="grid grid-cols-1 items-start gap-4 sm:col-span-2 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="input-ad-start-date" className="font-bold text-sm">{language === "en" ? "Start date" : "تاريخ البداية"} <span className="text-destructive">*</span></Label>
              <IsoDateInput value={form.startDate} min={today} max={form.endDate || undefined} testId="input-ad-start-date"
                ariaLabel={language === "en" ? "Start date" : "تاريخ البداية"}
                inlineCalendar={{ open: openCalendar === "start", onOpenChange: (expanded) => setOpenCalendar(expanded ? "start" : null) }}
                onChange={(v) => setForm((f) => ({ ...f, startDate: v }))} className="h-11" />
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="input-ad-end-date" className="font-bold text-sm">{language === "en" ? "End date" : "تاريخ النهاية"} <span className="text-destructive">*</span></Label>
              <IsoDateInput value={form.endDate} min={form.startDate || today} testId="input-ad-end-date"
                ariaLabel={language === "en" ? "End date" : "تاريخ النهاية"}
                inlineCalendar={{ open: openCalendar === "end", onOpenChange: (expanded) => setOpenCalendar(expanded ? "end" : null) }}
                onChange={(v) => setForm((f) => ({ ...f, endDate: v }))} className="h-11" />
            </div>
          </div>
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-start gap-2 text-sm text-amber-700">
            <Clock className="h-4 w-4 mt-0.5 shrink-0" />
            <span>سيُحفظ الإعلان كمعلّق حتى تفعيله من قبل الإدارة.</span>
          </div>
          <Button
            onClick={handleSubmit}
            disabled={createAd.isPending}
            className="w-full h-12 rounded-xl font-bold text-base gap-2"
          >
            {createAd.isPending ? (
              <><div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> جاري الإرسال...</>
            ) : (
              <><Megaphone className="h-4 w-4" /> إرسال الإعلان</>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ================================================================== */
/* MAIN DASHBOARD                                                       */
/* ================================================================== */
export default function OwnerDashboard({ routeBranchId }: { routeBranchId?: number } = {}) {
  const { language, direction, t } = useLanguage();
  const { user, logout, activeBranchId, setActiveBranchId, clearActiveBranch, refetch, updateBranchSubscription } = useAuth();
  const [branchTab, setBranchTab] = useState("data");
  const [setupTarget, setSetupTarget] = useState<string | null>(null);
  const [, navigate] = useLocation();
  // URL is authoritative on /vendor/branches/:id; legacy /vendor keeps the stored selection.
  const restaurantId = routeBranchId ?? activeBranchId ?? 0;
  const currentBranchId = useRef(restaurantId);
  currentBranchId.current = restaurantId;
  useEffect(() => {
    if (routeBranchId && routeBranchId !== activeBranchId) setActiveBranchId(routeBranchId);
  }, [routeBranchId, activeBranchId, setActiveBranchId]);
  const goToBranch = (id: number) => {
    setActiveBranchId(id);
    navigate(`/vendor/branches/${id}`);
  };
  const goHome = () => {
    clearActiveBranch();
    navigate("/vendor");
  };
  const openSetupSection = (id: string) => {
    setSetupTarget(id);
    setBranchTab(id === "venue-gallery-editor" ? "photos" : "data");
  };
  useEffect(() => {
    if (!setupTarget || branchTab !== (setupTarget === "venue-gallery-editor" ? "photos" : "data")) return;
    const frame = requestAnimationFrame(() => {
      document.getElementById(setupTarget)?.scrollIntoView({ behavior: "smooth", block: "center" });
      setSetupTarget(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [branchTab, setupTarget]);

  const { data: restaurant, isLoading } = useGetRestaurant(restaurantId, {
    request: { cache: "no-store" },
    query: { enabled: restaurantId > 0, queryKey: getGetRestaurantQueryKey(restaurantId), refetchInterval: 30_000, refetchOnWindowFocus: true },
  });
  // Fetch owner-specific fields not available in the public endpoint
  const { data: ownerBranchDetail } = useGetOwnerBranch(restaurantId, {
    query: { enabled: restaurantId > 0, queryKey: getGetOwnerBranchQueryKey(restaurantId) },
  });
  const updateProfile = useUpdateRestaurantProfile();
  const requestApproval = useRequestBranchApproval();
  const updateOwnSubscription = useUpdateOwnBranchSubscription();
  const queryClient = useQueryClient();
  const { data: cities } = useListCities();
  const { toast } = useToast();
  const tomorrow = (() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; })();
  const { data: branchBilling } = useGetOwnerBranchBilling(restaurantId, {
    query: { queryKey: getGetOwnerBranchBillingQueryKey(restaurantId), enabled: restaurantId > 0, staleTime: 30_000, refetchInterval: 30_000, refetchOnWindowFocus: true },
  });
  const [selectedSubscriptionDays, setSelectedSubscriptionDays] = useState<{ branchId: number; text: string }>({ branchId: 0, text: "" });
  const nextBillingMode: "monthly_auto" | "custom_days" = branchBilling?.mode ?? "monthly_auto";
  const subscriptionDaysText = selectedSubscriptionDays.branchId === restaurantId
    ? selectedSubscriptionDays.text
    : (branchBilling?.customDays ? String(branchBilling.customDays) : "");
  const subscriptionDays = parseDays(subscriptionDaysText);
  const activeSession = branchBilling?.activeSession ?? null;
  const sessionIsAuto = activeSession?.mode === "monthly_auto";
  const [subscriptionClock, setSubscriptionClock] = useState(() => new Date());
  const [confirmPending, setConfirmPending] = useState(false);
  const [activationResult, setActivationResult] = useState<{ startsAt: string; endsAt: string | null; days: number | null } | null>(null);
  const subscriptionDailyRate = branchBilling?.dailyRate;
  useEffect(() => {
    setConfirmPending(false);
    setActivationResult(null);
  }, [restaurantId]);
  useEffect(() => {
    const refreshSubscriptionClock = () => {
      const now = new Date();
      setSubscriptionClock(previous =>
        vendorBillingDate(previous) === vendorBillingDate(now) ? previous : now
      );
    };
    const interval = window.setInterval(refreshSubscriptionClock, 60_000);
    window.addEventListener("focus", refreshSubscriptionClock);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshSubscriptionClock);
    };
  }, []);

  const commitSubscriptionResult = async (updated: SubscriptionSnapshot) => {
    if (currentBranchId.current === updated.id && updated.subscriptionStatus !== "active") {
      setActivationResult(null);
      setConfirmPending(false);
    }
    updateBranchSubscription(updated.id, {
      subscriptionStatus: updated.subscriptionStatus,
      subscriptionEndsAt: updated.subscriptionEndsAt,
    });
    await syncSubscriptionCache(queryClient, updated);
    void queryClient.invalidateQueries({ queryKey: getGetOwnerBranchBillingQueryKey(updated.id) });
    void refetch();
  };

  // All useState/useRef MUST be above any early returns (Rules of Hooks)
  const updateBranchProfile = useUpdateOwnerBranchProfile();
  const deleteBranchMut = useDeleteOwnerBranch();
  const [confirmDeleteBranch, setConfirmDeleteBranch] = useState(false);
  const [profileForm, setProfileForm] = useState<BranchSettingsValues>(EMPTY_BRANCH_SETTINGS);
  const [regDocsUploading, setRegDocsUploading] = useState(false);
  const [profileErrors, setProfileErrors] = useState<BranchSettingsErrors>({});
  const patchProfile = (p: Partial<BranchSettingsValues>) => {
    setProfileForm((f) => ({ ...f, ...p }));
    setProfileErrors((e) => { const n = { ...e }; for (const k of Object.keys(p)) delete n[k as keyof BranchSettingsErrors]; return n; });
  };
  const isInit = useRef(false);
  const logoRemovedRef = useRef(false);

  // Reset init flag when the active branch changes so the new branch data is picked up
  useEffect(() => {
    isInit.current = false;
    logoRemovedRef.current = false;
    setBranchTab("data");
    setSetupTarget(null);
  }, [restaurantId]);

  // Initialize profile form from server data once (and whenever restaurantId changes)
  useEffect(() => {
    // Only hydrate from data that belongs to the active branch (avoids stale/wrong-branch cache wiping the logo).
    if (restaurant && restaurant.id === restaurantId && !isInit.current) {
      setProfileForm({
        name: restaurant.name || "",
        nameEn: restaurant.nameEn || "",
        summary: restaurant.summary || "",
        summaryEn: restaurant.summaryEn || "",
        cuisineType: restaurant.cuisineType || "",
        cuisineTypeEn: restaurant.cuisineTypeEn || "",
        kind: restaurant.kind === "cafe" ? "cafe" : "restaurant",
        cityId: restaurant.cityId || 0,
        cityEn: restaurant.cityEn || "",
        phone: restaurant.phone || "",
        email: restaurant.email || "",
        googleMapsUrl: restaurant.googleMapsUrl || "",
        latitude: restaurant.latitude || "",
        longitude: restaurant.longitude || "",
        commercialRegName: restaurant.commercialRegName || "",
        shopLicenseNumber: ownerBranchDetail?.id === restaurant.id ? ownerBranchDetail.shopLicenseNumber || "" : "",
        logoUrl: restaurant.logoUrl || "",
        commercialRegImageUrl: restaurant.commercialRegImageUrl || "",
        shopLicenseImageUrl: restaurant.shopLicenseImageUrl || "",
        agreementFileUrl: restaurant.agreementFileUrl || "",
      });
      isInit.current = true;
    } else if (restaurant && restaurant.id === restaurantId && isInit.current) {
      // Preserve server-owned values when the owner-detail query resolves after the public branch query.
      setProfileForm((f) => {
        const patch: Partial<BranchSettingsValues> = {};
        if (!f.logoUrl && !logoRemovedRef.current && restaurant.logoUrl) patch.logoUrl = restaurant.logoUrl;
        if (!f.shopLicenseNumber && ownerBranchDetail?.id === restaurantId && ownerBranchDetail.shopLicenseNumber) {
          patch.shopLicenseNumber = ownerBranchDetail.shopLicenseNumber;
        }
        return Object.keys(patch).length ? { ...f, ...patch } : f;
      });
    }
  }, [restaurant, restaurantId, ownerBranchDetail]);

  const handleLogout = async () => {
    await logout();
    navigate("/vendor/login");
  };

  const handleSubscriptionError = (error: unknown) => {
    const status = (error as { status?: number } | null)?.status;
    if (status === 401) {
      toast({
        variant: "destructive",
        title: "انتهت الجلسة",
        description: "الرجاء تسجيل الدخول مرة أخرى",
      });
      void logout();
      navigate("/vendor/login");
      return;
    }
    if (status === 403) {
      toast({ variant: "destructive", title: "خطأ", description: "لا تملك صلاحية إدارة هذا الفرع" });
      return;
    }
    if (status === 409) {
      const msg = apiErrorMessage(error, "");
      if (msg.includes("نشط بالفعل")) {
        toast({ variant: "destructive", title: "الاشتراك نشط", description: "الاشتراك الحالي لم ينته بعد. لا يمكن إرسال طلب جديد حتى يقترب الانتهاء." });
      } else if (msg.includes("قيد المراجعة")) {
        toast({ variant: "destructive", title: "طلب قيد المراجعة", description: "يوجد طلب تجديد اشتراك قيد المراجعة. يرجى انتظار معالجة الطلب الحالي." });
      } else {
        toast({ variant: "destructive", title: t("خطأ"), description: t(msg || "تعذّر تحديث الاشتراك، حاول مرة أخرى") });
      }
      return;
    }
    toast({ variant: "destructive", title: t("خطأ"), description: t(apiErrorMessage(error, "تعذّر تحديث الاشتراك، حاول مرة أخرى")) });
  };

  // Show main account dashboard if no branch is selected
  if (!restaurantId && user) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-8">
        <MainAccountDashboard
          branches={user.branches}
          onManageBranch={goToBranch}
          onLogout={() => { void handleLogout(); }}
          onAddBranch={() => navigate("/vendor/branches/new")}
          onBranchesChanged={() => void refetch()}
        />
      </div>
    );
  }
  const handleProfileSave = () => {
    if (regDocsUploading) return;
    const v = profileForm;
    const errors = validateBranchSettings(v, { language, mode: "edit", galleryCount: restaurant?.venueGallery?.length ?? 0 });
    if (Object.keys(errors).length > 0) {
      setProfileErrors(errors);
      toast({ variant: "destructive", title: language === "en" ? "Please complete all required fields" : "يرجى إكمال جميع الحقول الإلزامية", description: Object.values(errors).slice(0, 4).join(" • ") });
      return;
    }
    setProfileErrors({});
    updateBranchProfile.mutate(
      { branchId: restaurantId, data: {
        name: v.name.trim(),
        nameEn: v.nameEn.trim(),
        summary: v.summary.trim(),
        summaryEn: v.summaryEn.trim(),
        cuisineType: v.cuisineType,
        cuisineTypeEn: v.cuisineTypeEn.trim(),
        cityId: v.cityId,
        cityEn: v.cityEn.trim(),
        phone: v.phone.trim().replace(/\s/g, ""),
        email: v.email.trim().toLowerCase(),
        googleMapsUrl: v.googleMapsUrl.trim(),
        latitude: v.latitude.trim() || undefined,
        longitude: v.longitude.trim() || undefined,
        commercialRegName: v.commercialRegName.trim(),
        shopLicenseNumber: v.shopLicenseNumber.trim(),
        ...(v.logoUrl.trim() ? { logoUrl: v.logoUrl.trim() } : logoRemovedRef.current ? { logoUrl: "" } : {}),
        commercialRegImageUrl: v.commercialRegImageUrl,
        shopLicenseImageUrl: v.shopLicenseImageUrl,
      }},
      {
        onSuccess: () => {
          void queryClient.invalidateQueries({ queryKey: getGetRestaurantQueryKey(restaurantId) });
          void queryClient.invalidateQueries({ queryKey: getGetOwnerBranchQueryKey(restaurantId) });
          void queryClient.invalidateQueries({ queryKey: getListOwnerBranchesQueryKey() });
          void refetch();
          toast({ title: language === "en" ? "Saved" : "تم الحفظ", description: language === "en" ? "Branch settings updated." : "تم تحديث إعدادات الفرع." });
        },
        onError: (err) => toast({ variant: "destructive", title: "خطأ", description: apiErrorMessage(err, "فشل حفظ البيانات") }),
      }
    );
  };

  if (isLoading) {
    return (
      <div className="h-[60dvh] flex flex-col items-center justify-center gap-4">
        <div className="w-16 h-16 rounded-full bg-primary/10 animate-pulse" />
        <p className="text-muted-foreground animate-pulse">جاري تحميل لوحة التحكم...</p>
      </div>
    );
  }
  if (!restaurant) {
    return (
      <div className="min-h-[60dvh] flex flex-col items-center justify-center gap-5 p-8 text-center" dir="rtl">
        <div className="w-16 h-16 rounded-2xl bg-destructive/10 flex items-center justify-center">
          <span className="text-3xl">🍽️</span>
        </div>
        <div className="space-y-1">
          <p className="font-black text-lg text-foreground">تعذّر تحميل بيانات المطعم</p>
          <p className="text-sm text-muted-foreground">قد تكون الجلسة منتهية أو الفرع غير متاح</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <button
            onClick={() => void refetch()}
            className="h-11 px-6 rounded-xl bg-primary text-white font-bold text-sm hover:bg-primary/90 transition-colors"
          >
            إعادة المحاولة
          </button>
          <button
            onClick={goHome}
            className="h-11 px-6 rounded-xl border border-border font-bold text-sm hover:bg-muted transition-colors"
          >
            العودة للوحة الرئيسية
          </button>
          <button
            onClick={() => void handleLogout()}
            className="h-11 px-6 rounded-xl border border-destructive/40 text-destructive font-bold text-sm hover:bg-destructive/5 transition-colors"
          >
            تسجيل الخروج
          </button>
        </div>
      </div>
    );
  }

  const isActive          = restaurant.subscriptionStatus === "active";
  const isRejected        = restaurant.approvalStatus === "rejected";
  const isPendingApproval = restaurant.approvalStatus === "pending";
  const isNotApproved     = restaurant.approvalStatus !== "approved";
  const isReallyActive    = isActive && !!restaurant.subscriptionEndsAt && subscriptionDaysLeft(restaurant.subscriptionEndsAt, subscriptionClock) >= 0;

  /* ── Header card (shared between wizard and normal dashboard) ── */
  const headerEl = (
    <div className="relative overflow-hidden rounded-[2rem] bg-[linear-gradient(135deg,hsl(var(--primary)/0.15),hsl(var(--primary)/0.06)_40%,hsl(var(--background))_100%)] border shadow-[0_16px_50px_-25px_hsl(var(--primary)/0.4)] p-6 md:p-8">
      <div className="absolute -top-10 left-10 h-32 w-32 rounded-full bg-primary/10 blur-3xl" />
      <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <button
              onClick={goHome}
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground font-bold transition-colors group"
            >
              <ArrowLeft className="h-4 w-4 group-hover:-translate-x-0.5 transition-transform" />
              اللوحة الرئيسية
            </button>
            <span className="text-border/60">•</span>
            <p className="text-sm text-muted-foreground font-medium">إدارة الفرع</p>
            {user && (
              <BranchSwitcher
                branches={user.branches}
                activeBranchId={restaurantId}
                onSelect={goToBranch}
                onHome={goHome}
              />
            )}
          </div>
          <div className="flex items-center gap-4">
            {restaurant.logoUrl ? (
              <img src={restaurant.logoUrl} alt={restaurant.name ?? ""} className="w-14 h-14 rounded-2xl object-contain bg-white p-1 border border-border/40 shadow-sm shrink-0" />
            ) : null}
            <div>
              <h1 className="text-3xl font-black tracking-tight" {...noTranslate}>{branchName(restaurant, language)}</h1>
              <p className="text-muted-foreground">أهلاً بك — إدارة عروضك اليومية وبيانات منشأتك من هنا</p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {isReallyActive && (
            <a href={`/restaurant/${restaurantId}`} target="_blank" rel="noopener noreferrer">
              <Button variant="outline" size="sm" className="gap-2 rounded-xl text-emerald-600 border-emerald-200 hover:bg-emerald-50">
                <Eye className="h-4 w-4" /> عرض الصفحة العامة
              </Button>
            </a>
          )}
          <Button variant="outline" size="sm" onClick={() => { void handleLogout(); }}
            className="gap-2 rounded-xl text-muted-foreground hover:text-destructive hover:border-destructive/40">
            <LogOut className="h-4 w-4" /> خروج
          </Button>
        </div>
        <div className={`flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-4 bg-card/80 backdrop-blur shadow-sm w-full min-w-0 md:w-auto md:shrink-0 ${isPendingApproval ? "border-amber-200" : isActive ? "border-emerald-200" : "border-destructive/20"}`}>
          <div className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${isPendingApproval ? "bg-amber-100 text-amber-600" : isActive ? "bg-emerald-100 text-emerald-600" : "bg-destructive/10 text-destructive"}`}>
            {isPendingApproval ? <Clock className="w-6 h-6" /> : <CheckCircle2 className="w-6 h-6" />}
          </div>
          <div>
            <div className="text-xs text-muted-foreground font-medium">حالة الاشتراك</div>
            <div className={`font-black text-lg ${isPendingApproval ? "text-amber-600" : isActive ? "text-emerald-600" : "text-destructive"}`}>
              {isPendingApproval ? "معلقة" : isActive && restaurant.startDate && restaurant.startDate > vendorBillingDate(subscriptionClock)
                ? pick(language, "مجدول", "Scheduled") : isActive ? "نشط" : "غير مشترك"}
            </div>
          </div>
          {isActive && !isPendingApproval && sessionIsAuto && branchBilling?.currentPricingKind === "standard" && (
            <div className="text-xs text-muted-foreground border-r border-border pr-4 mr-1" data-testid="text-session-auto">
              <span className="block">{language === "en" ? "Billing" : "الفوترة"}</span>
              <span className="font-bold text-foreground">{language === "en" ? "Monthly, actual usage" : "شهرية حسب الاستخدام"}</span>
              {activeSession && <span className="block mt-0.5"><span dir="ltr" data-no-translate>{activeSession.daysUsed}</span> {language === "en" ? "days used" : "يوم مستخدم"}</span>}
            </div>
          )}
          {isActive && !isPendingApproval && !sessionIsAuto && !branchBilling?.scheduledStartsOn && restaurant.subscriptionEndsAt && (() => {
            const daysLeft = subscriptionDaysLeft(restaurant.subscriptionEndsAt, subscriptionClock);
            const isExpired = daysLeft < 0;
            return (
              <div className="text-xs text-muted-foreground border-r border-border pr-4 mr-1">
                <span className="block">{language === "en" ? (isExpired ? "Ended on" : "Ends on") : (isExpired ? "انتهى في" : "ينتهي في")}</span>
                <span dir="ltr" data-no-translate className={`font-bold ${isExpired ? "text-destructive" : "text-foreground"}`}>{vendorDate(restaurant.subscriptionEndsAt)}</span>
                {isExpired ? (
                  <span className="block font-bold mt-0.5 text-destructive">انتهى الاشتراك</span>
                ) : daysLeft === 0 ? (
                  <span className="block font-bold mt-0.5 text-amber-600">ينتهي اليوم</span>
                ) : (
                  <span className={`block font-bold mt-0.5 ${daysLeft <= 7 ? "text-amber-600" : "text-emerald-600"}`}>
                    {remainingDaysLabel(daysLeft, language)}
                  </span>
                )}
              </div>
            );
          })()}
          {isPendingApproval && (
            <div className="text-xs text-amber-700 border-r border-amber-200 pr-4 mr-1">
              <span className="block font-bold">بانتظار اعتماد الإدارة</span>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-1.5 basis-full md:basis-auto border-t md:border-t-0 md:border-r border-border pt-3 md:pt-0 md:pr-4 md:mr-1">
            {isReallyActive ? (
              sessionIsAuto ? (
                <span className="min-w-12 text-center text-xs font-black text-primary" data-testid="text-billing-auto">{language === "en" ? "Automatic" : "تلقائي"}</span>
              ) : (
                <span dir="ltr" data-no-translate className="min-w-12 text-center text-xs font-black" title="الأيام المتبقية في الاشتراك">
                  {restaurant.subscriptionEndsAt ? subscriptionDaysLeft(restaurant.subscriptionEndsAt, subscriptionClock) : "—"}
                </span>
              )
            ) : nextBillingMode === "monthly_auto" ? (
              <button type="button" onClick={() => document.getElementById("branch-billing-section")?.scrollIntoView({ behavior: "smooth", block: "start" })} className="min-w-12 h-9 px-2 rounded-xl border-2 border-dashed border-primary/30 text-center text-xs font-black text-primary" data-testid="text-billing-auto" title={language === "en" ? "Change billing mode" : "تغيير نمط الفوترة"}>
                {language === "en" ? "Automatic" : "تلقائي"}
              </button>
            ) : (
              <DaysInput
                value={subscriptionDaysText}
                onChange={(text) => setSelectedSubscriptionDays({ branchId: restaurantId, text })}
                disabled={isPendingApproval || updateOwnSubscription.isPending}
                testId="input-subscription-days"
              />
            )}
            {isReallyActive && branchBilling?.currentPricingKind && <span className="text-xs font-black text-emerald-700" data-no-translate data-testid={branchBilling.currentPricingKind === "standard" ? "standard-subscription" : "free-subscription"}>
              {branchBilling.currentPricingKind === "standard" ? (language === "en" ? "Standard" : "عادي")
                : branchBilling.currentPricingKind === "free" ? (language === "en" ? "Free" : "مجاني")
                : (language === "en" ? "Legacy — no new fees" : "اشتراك سابق دون رسوم جديدة")}
            </span>}
            <button
              onClick={() => {
                if (nextBillingMode === "custom_days" && subscriptionDays === null) {
                  toast({ variant: "destructive", title: t("خطأ"), description: language === "en" ? "Enter a number of days between 1 and 365." : "يرجى إدخال عدد أيام بين 1 و 365." });
                  return;
                }
                if (!restaurant.logoUrl || !restaurant.commercialRegImageUrl?.endsWith(".pdf") || !restaurant.shopLicenseImageUrl?.endsWith(".pdf")) {
                  toast({ variant: "destructive", title: t("خطأ"), description: t("يرجى رفع الشعار، السجل التجاري (PDF)، ورخصة المحل (PDF) قبل تفعيل الاشتراك.") });
                  return;
                }
                setConfirmPending(true); setActivationResult(null);
              }}
              disabled={!branchBilling || updateOwnSubscription.isPending || isNotApproved || isReallyActive || isPendingApproval}
              title={isReallyActive ? "الاشتراك نشط بالفعل" : isPendingApproval ? "طلبك قيد المراجعة" : undefined}
              className="h-9 px-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-black transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
            >
              <Bell className="h-3 w-3" /> تفعيل الاشتراك
            </button>
            <button
              onClick={() => {
                updateOwnSubscription.mutate(
                  { branchId: restaurantId, data: { action: "stop" } },
                  {
                    onSuccess: async (updated) => {
                      await commitSubscriptionResult(updated);
                      toast({ title: language === "en" ? "Subscription stopped" : "تم إيقاف الاشتراك" });
                    },
                    onError: (error) => handleSubscriptionError(error),
                  }
                );
              }}
              disabled={updateOwnSubscription.isPending || !isActive || isNotApproved}
              className="h-9 px-2.5 bg-red-500 hover:bg-red-600 text-white rounded-xl text-xs font-black transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
            >
              إيقاف
            </button>
          </div>
        </div>
      </div>

      {/* Billing is always visible; the Automatic shortcut scrolls here. */}
      {restaurantId > 0 && (
        <div id="branch-billing-section" data-testid="branch-billing-section" className="scroll-mt-6 space-y-4">
          <InvoicesCenter key={restaurantId} branchId={restaurantId} branches={user?.branches ?? []} />
        </div>
      )}

      {confirmPending && !activationResult && (nextBillingMode === "monthly_auto" || subscriptionDays !== null) && (
        <div className="rounded-2xl border-2 border-amber-200 bg-amber-50 p-5 flex items-start gap-4 animate-in fade-in slide-in-from-bottom-2 duration-300" dir={direction}>
          <div className="w-11 h-11 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
            <Bell className="h-5 w-5 text-amber-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-black text-amber-800 text-base">{language === "en" ? "Confirm activation" : "تأكيد تفعيل الاشتراك"}</p>
            <div className="mt-2 space-y-1.5 text-sm text-amber-800">
              <p>
                <span className="font-bold">{language === "en" ? "Mode: " : "النمط: "}</span>
                {nextBillingMode === "monthly_auto"
                  ? (language === "en" ? "Automatic — runs until you stop it" : "تلقائي — يستمر حتى توقفه")
                  : <>{language === "en" ? "Chosen days: " : "أيام محددة: "}<span dir="ltr" data-no-translate>{subscriptionDays}</span>{language === "en" ? ", then stops automatically" : " يوم ثم يتوقف تلقائياً"}</>}
              </p>
              <p>
                <span className="font-bold">{language === "en" ? "Subscription fees: " : "رسوم الاشتراك: "}</span>
                <bdi dir="ltr" data-no-translate>{subscriptionDailyRate ?? "—"} {branchBilling?.currency}</bdi>{" "}{language === "en" ? "per day of use — tax included" : "لكل يوم استخدام — شامل الضريبة"}
              </p>
              <p>
                <span className="font-bold">{language === "en" ? "Next invoice: " : "الفاتورة القادمة: "}</span>
                {language === "en" ? "1st of the following month" : "اليوم الأول من الشهر التالي"}
              </p>
            </div>
            <p className="mt-3 text-xs text-amber-700 bg-amber-100 rounded-lg px-3 py-2 leading-relaxed">
              {language === "en"
                ? "Nothing is charged now and no invoice is issued at activation. On the 1st of each month you receive an invoice for the actual days used in the previous month."
                : "لا يُحصّل أي مبلغ الآن ولا تصدر فاتورة عند التفعيل. في أول كل شهر تصدر فاتورة عن الأيام الفعلية المستخدمة في الشهر السابق."}
            </p>
            <div className="flex gap-2 mt-3">
              <button
                onClick={() => {
                  const data = nextBillingMode === "custom_days" && subscriptionDays !== null
                    ? { action: "extend" as const, billingMode: "custom_days" as const, days: subscriptionDays }
                    : { action: "extend" as const, billingMode: "monthly_auto" as const };
                  updateOwnSubscription.mutate(
                    { branchId: restaurantId, data: { ...data, acceptedDailyRate: subscriptionDailyRate, acceptedCurrency: branchBilling?.currency } },
                    {
                      onSuccess: async (updated, variables) => {
                        trackEvent("subscription_activated", { billing_mode: variables.data.billingMode ?? "monthly_auto" });
                        await commitSubscriptionResult(updated);
                        if (currentBranchId.current === updated.id) {
                          setConfirmPending(false);
                          setActivationResult({
                            startsAt: vendorBillingDate(),
                            endsAt: variables.data.billingMode === "custom_days" ? updated.subscriptionEndsAt : null,
                            days: variables.data.billingMode === "custom_days" ? (variables.data.days ?? null) : null,
                          });
                        }
                        toast({ title: language === "en" ? "Subscription activated" : "تم تفعيل الاشتراك" });
                      },
                      onError: (error) => { setConfirmPending(false); handleSubscriptionError(error); },
                    }
                  );
                }}
                disabled={updateOwnSubscription.isPending || subscriptionDailyRate === undefined}
                className="h-9 px-4 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-xl text-xs font-black transition-colors flex items-center gap-1.5"
                data-testid="button-confirm-activation"
              >
                {updateOwnSubscription.isPending
                  ? <><Loader2 className="w-3 h-3 animate-spin" /> {language === "en" ? "Activating…" : "جاري التفعيل…"}</>
                  : <><CheckCircle2 className="h-3 w-3" /> {language === "en" ? "Activate" : "تفعيل الآن"}</>}
              </button>
              <button
                onClick={() => setConfirmPending(false)}
                disabled={updateOwnSubscription.isPending}
                className="h-9 px-4 rounded-xl bg-white border text-xs font-bold text-muted-foreground hover:bg-muted transition-colors"
              >
                {language === "en" ? "Cancel" : "إلغاء"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Step 2: Request sent successfully ── */}
      {activationResult && (
        <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50 p-5 flex items-start gap-4 animate-in fade-in slide-in-from-bottom-2 duration-300" dir={direction}>
          <div className="w-11 h-11 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-black text-emerald-800 text-base">{language === "en" ? "Subscription activated" : "تم تفعيل الاشتراك"}</p>
            <p className="text-xs text-emerald-700 mt-1 leading-relaxed">
              {language === "en"
                  ? "Your branch is live now. Usage is invoiced on the 1st of next month for actual days used."
                  : "فرعك ظاهر الآن. تصدر الفاتورة في أول الشهر القادم عن الأيام الفعلية المستخدمة."}
            </p>
            <div className="mt-2 space-y-1 text-sm text-emerald-700">
              <p><span className="font-bold">{language === "en" ? "Started: " : "البداية: "}</span><span dir="ltr" data-no-translate>{vendorDate(activationResult.startsAt)}</span></p>
              {activationResult.days != null && activationResult.endsAt ? (
                <p><span className="font-bold">{language === "en" ? "Stops automatically: " : "يتوقف تلقائياً: "}</span><span dir="ltr" data-no-translate>{vendorDate(activationResult.endsAt)}</span> (<span dir="ltr" data-no-translate>{activationResult.days}</span> {language === "en" ? "days" : "يوم"})</p>
              ) : (
                <p><span className="font-bold">{language === "en" ? "Mode: " : "النمط: "}</span>{language === "en" ? "Automatic, until you stop it" : "تلقائي حتى الإيقاف"}</p>
              )}
            </div>
          </div>
          <button
            onClick={() => setActivationResult(null)}
            className="w-7 h-7 rounded-full bg-emerald-100 hover:bg-emerald-200 flex items-center justify-center transition-colors shrink-0"
          >
            <X className="h-3.5 w-3.5 text-emerald-600" />
          </button>
        </div>
      )}
    </div>
  );

  const isDraft = restaurant.approvalStatus === "draft";
  const hasLogo         = !!restaurant.logoUrl;
  const hasVenuePhotos  = (restaurant.venueGallery?.length ?? 0) >= 3;
  const hasPackages     = restaurant.packages?.some((p) => p.isActive) ?? false;
  const hasMenu         = (restaurant.menuItems?.length ?? 0) > 0;
  const hasCuisineType  = !!(restaurant.cuisineType);
  const hasPhone        = !!(restaurant.phone?.trim());
  const hasMapsUrl      = !!(restaurant.googleMapsUrl?.trim());

  const allRequiredDone = hasLogo && hasVenuePhotos && hasPackages && hasMenu && hasCuisineType && hasPhone && hasMapsUrl;

  /* ── Draft setup checklist banner ── */
  const draftBanner = isDraft && (
    <div className="rounded-[1.5rem] border-2 border-primary/20 bg-primary/5 px-5 py-5 space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-primary/15 flex items-center justify-center shrink-0">
          <ClipboardList className="h-5 w-5 text-primary" />
        </div>
        <div>
          <p className="font-black text-base text-primary">{t("branch.completeSetup")}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{language === "en" ? "Complete all seven items below before submitting." : "يجب إكمال البنود السبعة أدناه قبل إرسال الطلب"}</p>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        {[
          { done: hasLogo, icon: Palette, label: language === "en" ? "Visual identity (logo)" : "الهوية البصرية (الشعار)", target: "branch-visual-identity" },
          { done: hasVenuePhotos, icon: Images, label: language === "en" ? "Venue photos (3 minimum)" : "صور المكان (3 على الأقل)", target: "venue-gallery-editor" },
          { done: hasPackages, icon: UtensilsCrossed, label: t("packages.title"), target: null },
          { done: hasMenu, icon: ClipboardList, label: language === "en" ? "Detailed menu" : "المنيو التفصيلي", target: null },
          { done: hasCuisineType, icon: UtensilsCrossed, label: language === "en" ? "Cuisine type" : "نوع المطبخ", target: "branch-visual-identity" },
          { done: hasPhone, icon: Phone, label: t("branch.contactNumber"), target: "branch-visual-identity" },
          { done: hasMapsUrl, icon: MapPin, label: language === "en" ? "Google Maps link" : "رابط خرائط جوجل", target: "branch-visual-identity" },
        ].map(({ done, icon: ItemIcon, label, target }) => {
          const className = cn(
            "flex items-center gap-2 rounded-xl px-3 py-2.5 border text-sm font-bold text-start",
            done ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "bg-red-50 border-red-200 text-red-600",
            target && "hover:ring-2 hover:ring-primary/30 cursor-pointer"
          );
          const content = <><ItemIcon className="h-4 w-4 shrink-0" /><CheckCircle2 className={cn("h-4 w-4 shrink-0", done ? "text-emerald-600" : "text-red-300")} />{label}</>;
          return target
            ? <button key={label} type="button" onClick={() => openSetupSection(target)} className={className}
                data-testid={target === "venue-gallery-editor" ? "checklist-venue-photos" : "checklist-visual-identity"}>{content}</button>
            : <div key={label} className={className}>{content}</div>;
        })}
      </div>
      <Button
        onClick={() => {
          requestApproval.mutate(
            { branchId: restaurantId },
            {
              onSuccess: () => {
                trackEvent("branch_approval_requested", { resubmission: false });
                void queryClient.invalidateQueries({ queryKey: getGetRestaurantQueryKey(restaurantId) });
                void refetch();
                toast({ title: "تم الإرسال ✓", description: "سيتم مراجعة طلبك من قِبل الإدارة قريباً" });
              },
              onError: () => toast({ variant: "destructive", title: "خطأ", description: "تعذّر إرسال الطلب" }),
            }
          );
        }}
        disabled={requestApproval.isPending || !allRequiredDone}
        className="w-full sm:w-auto h-11 rounded-xl font-bold gap-2 shadow-md shadow-primary/20 disabled:opacity-40"
      >
        {requestApproval.isPending
          ? <><div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> جاري الإرسال...</>
          : <><ShieldCheck className="h-4 w-4" /> إرسال طلب الاعتماد</>}
      </Button>
      {!allRequiredDone && (
        <p className="text-xs text-red-500 font-bold flex items-center gap-1.5">
          ⚠️ أكمل البنود المميّزة باللون الأحمر أولاً لتفعيل زر الإرسال
        </p>
      )}
    </div>
  );

  /* ── Rejection banner ── */
  const rejectionBanner = isRejected && (
    <div className="rounded-[1.5rem] border border-red-200 bg-red-50 px-5 py-5 space-y-4">
      <div className="flex items-start gap-4">
        <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center shrink-0 mt-0.5">
          <span className="text-red-600 text-lg">✕</span>
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-black text-red-700 text-base mb-1">طلبك مرفوض</p>
          <p className="text-sm text-red-600 leading-relaxed">
            {ownerBranchDetail?.rejectionReason || restaurant.rejectionReason || "لم يتم تقديم سبب للرفض. يرجى التواصل مع الإدارة."}
          </p>
          <p className="text-xs text-red-400 mt-2">عدّل بياناتك ثم أعد إرسال الطلب للمراجعة.</p>
        </div>
      </div>
      {/* Re-submit checklist */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        {[
          { done: hasLogo, icon: Palette, label: language === "en" ? "Visual identity (logo)" : "الهوية البصرية (الشعار)", target: "branch-visual-identity" },
          { done: hasVenuePhotos, icon: Images, label: language === "en" ? "Venue photos (3 minimum)" : "صور المكان (3 على الأقل)", target: "venue-gallery-editor" },
          { done: hasPackages, icon: UtensilsCrossed, label: t("packages.title"), target: null },
          { done: hasMenu, icon: ClipboardList, label: language === "en" ? "Detailed menu" : "المنيو التفصيلي", target: null },
          { done: hasCuisineType, icon: UtensilsCrossed, label: language === "en" ? "Cuisine type" : "نوع المطبخ", target: "branch-visual-identity" },
          { done: hasPhone, icon: Phone, label: t("branch.contactNumber"), target: "branch-visual-identity" },
          { done: hasMapsUrl, icon: MapPin, label: language === "en" ? "Google Maps link" : "رابط خرائط جوجل", target: "branch-visual-identity" },
        ].map(({ done, icon: ItemIcon, label, target }) => {
          const className = cn(
            "flex items-center gap-2 rounded-xl px-3 py-2.5 border text-sm font-bold text-start",
            done ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "bg-red-100 border-red-300 text-red-700",
            target && "hover:ring-2 hover:ring-primary/30 cursor-pointer"
          );
          const content = <><ItemIcon className="h-4 w-4 shrink-0" /><CheckCircle2 className={cn("h-4 w-4 shrink-0", done ? "text-emerald-600" : "text-red-300")} />{label}</>;
          return target
            ? <button key={label} type="button" onClick={() => openSetupSection(target)} className={className}>{content}</button>
            : <div key={label} className={className}>{content}</div>;
        })}
      </div>
      <Button
        onClick={() => {
          requestApproval.mutate(
            { branchId: restaurantId },
            {
              onSuccess: () => {
                trackEvent("branch_approval_requested", { resubmission: true });
                void queryClient.invalidateQueries({ queryKey: getGetRestaurantQueryKey(restaurantId) });
                void refetch();
                toast({ title: "تم الإرسال ✓", description: "سيتم مراجعة طلبك من قِبل الإدارة قريباً" });
              },
              onError: () => toast({ variant: "destructive", title: "خطأ", description: "تعذّر إرسال الطلب" }),
            }
          );
        }}
        disabled={requestApproval.isPending || !allRequiredDone}
        variant="destructive"
        className="w-full sm:w-auto h-11 rounded-xl font-bold gap-2 disabled:opacity-40"
      >
        {requestApproval.isPending
          ? <><div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> جاري الإرسال...</>
          : <><ShieldCheck className="h-4 w-4" /> إعادة إرسال طلب الاعتماد</>}
      </Button>
      {!allRequiredDone && (
        <p className="text-xs text-red-500 font-bold flex items-center gap-1.5">⚠️ أكمل البنود المميّزة باللون الأحمر أولاً</p>
      )}
    </div>
  );

  /* ── Pending re-review banner (for previously-approved branches that went back to pending) ── */
  const isPending = restaurant.approvalStatus === "pending";
  const pendingReviewBanner = isPending && !isDraft && (
    <div className="rounded-[1.5rem] border border-amber-200 bg-amber-50 px-5 py-5 space-y-3">
      <div className="flex items-start gap-4">
        <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center shrink-0 mt-0.5">
          <ShieldCheck className="h-5 w-5 text-amber-600" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-black text-amber-800 text-base mb-1">فرعك قيد المراجعة</p>
          <p className="text-sm text-amber-700 leading-relaxed">
            تم إرسال طلب اعتماد فرعك وهو بانتظار مراجعة الإدارة. لن يظهر الفرع للزوار حتى تتم الموافقة.
          </p>
          <p className="text-xs text-amber-500 mt-2">إذا أجريت تعديلات على الاسم أو المدينة، أُعيد الفرع تلقائياً للمراجعة.</p>
        </div>
      </div>
    </div>
  );

  const kindLabel: Record<string, string> = { restaurant: "مطعم", cafe: "كافيه / مقهى" };

  /* ── Normal dashboard ── */
  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-28">
      {draftBanner}
      <div data-testid="card-add-ad" className="rounded-[1.5rem] border-2 border-primary/15 bg-card px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-primary/10 flex items-center justify-center shrink-0">
            <Megaphone className="h-5 w-5 text-primary" />
          </div>
          <div className="min-w-0">
            <p className="font-black text-base">إعلانات الفرع</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {isNotApproved ? "اختياري — يتاح نشر الإعلانات بعد اعتماد الفرع." : "روّج لعروضك في الصفحة الرئيسية. يراجع الفريق الإعلان قبل ظهوره."}
            </p>
          </div>
        </div>
        <AddAdDialog
          branchId={restaurantId}
          cityId={restaurant.cityId}
          kind={restaurant.kind}
          trigger={
            <Button data-testid="button-add-ad" disabled={isNotApproved} className="w-full sm:w-auto h-12 px-6 rounded-xl font-black text-base gap-2 shadow-md shadow-primary/20 disabled:opacity-50 disabled:cursor-not-allowed">
              <Megaphone className="h-5 w-5" /> {t("ads.add")}
            </Button>
          }
        />
        <BranchAdsManager
          branchId={restaurantId}
          trigger={
            <Button variant="outline" data-testid="button-my-ads" className="w-full sm:w-auto h-12 px-6 rounded-xl font-black text-base gap-2 border-2 border-primary/30 text-primary hover:bg-primary/5">
              <ClipboardList className="h-5 w-5" /> {t("ads.mine")}
            </Button>
          }
        />
      </div>
      {rejectionBanner}
      {pendingReviewBanner}
      {headerEl}

      <Tabs key={restaurantId} dir={direction} value={branchTab} onValueChange={setBranchTab} className="w-full">
        <TabsList className="w-full grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 h-auto p-2.5 sm:p-3 bg-background/95 backdrop-blur border rounded-[1.25rem] shadow-sm mb-8 gap-2.5">
          {[
            { value: "data",     icon: UserCog,            label: "بيانات الفرع" },
            { value: "overview", icon: LayoutDashboard,    label: "نظرة عامة" },
            { value: "packages", icon: UtensilsCrossed,    label: t("packages.title") },
            { value: "menu",     icon: ClipboardList,      label: t("menu.title") },
            { value: "photos",   icon: Images,             label: t("branch.photos") },
          ].map(({ value, icon: Icon, label }) => (
            <TabsTrigger key={value} value={value} data-testid={value === "photos" ? "tab-venue-photos" : undefined}
              className="min-w-0 min-h-16 sm:min-h-[72px] w-full px-4 py-3.5 sm:px-5 rounded-xl gap-2.5 sm:gap-3 text-base md:text-lg whitespace-normal lg:whitespace-nowrap text-center leading-6 text-foreground/80 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md data-[state=active]:shadow-primary/20 font-extrabold">
              <Icon className="h-5 w-5 sm:h-6 sm:w-6 shrink-0" />
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        {/* ── Overview ── */}
        <TabsContent value="overview" className="space-y-6">
          <AnalyticsOverviewTab restaurantId={restaurantId} analytics={restaurant.analytics ?? { visitClicks: 0, callClicks: 0, locationClicks: 0, shareClicks: 0 }} />
        </TabsContent>

        {/* ── Packages ── */}
        <TabsContent value="packages" forceMount className="data-[state=inactive]:hidden space-y-8">
          <PackagesTab key={restaurantId} restaurantId={restaurantId} packages={restaurant.packages ?? []} kind={restaurant.kind} />
        </TabsContent>

        {/* ── Detailed Menu ── */}
        <TabsContent value="menu">
          <MenuEditor key={restaurantId}
            restaurantId={restaurantId}
            packages={restaurant.packages ?? []}
            menuItems={restaurant.menuItems ?? []}
          />
        </TabsContent>

        <TabsContent value="photos" forceMount className="data-[state=inactive]:hidden">
          <VenueGalleryEditor key={restaurantId} restaurantId={restaurantId} images={restaurant.venueGallery ?? []} />
        </TabsContent>

        {/* ── Profile ── */}
        <TabsContent value="data" className="space-y-6">
          <Card className="rounded-[1.5rem] border-amber-200/60 bg-amber-50/40 shadow-sm">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-100 flex items-center justify-center">
                  <Lock className="h-4 w-4 text-amber-600" />
                </div>
                <div>
                  <CardTitle className="font-black text-base text-amber-800">بيانات محمية</CardTitle>
                  <CardDescription className="text-amber-600/80 text-xs mt-0.5">
                    {t("branch.protectedFields")}{" "}
                    <button
                      type="button"
                      onClick={() => {
                        // Navigate to messages tab (stored in sessionStorage for MainAccountDashboard to pick up)
                        sessionStorage.setItem("owner:open-compose", JSON.stringify({ restaurantId: restaurant.id, restaurantName: restaurant.name }));
                        window.dispatchEvent(new CustomEvent("owner:open-compose"));
                      }}
                      className="underline text-amber-700 hover:text-amber-900 font-bold"
                    >
                      طلب تعديل عبر الإدارة ↗
                    </button>
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <LockedField label="اسم المنشأة" value={language === "en" ? restaurant.nameEn || restaurant.name : restaurant.name} />
                <LockedField label="نوع المنشأة" value={kindLabel[restaurant.kind] ?? restaurant.kind} />
                <LockedField label="المدينة" value={language === "en" ? restaurant.cityEn || restaurant.cityNameEn || restaurant.cityNameAr : restaurant.cityNameAr} />
              </div>
            </CardContent>
          </Card>

          <BranchLegalDocumentsFields
            values={profileForm}
            onChange={patchProfile}
            errors={profileErrors}
            onBusyChange={setRegDocsUploading}
            index="01"
          />

          <div className="space-y-6" data-testid="section-branch-data">
            <Card id="branch-visual-identity" className="rounded-[1.5rem] border-border/60 shadow-sm scroll-mt-24">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Palette className="h-5 w-5 text-primary" />
                  {language === "en" ? "Visual identity" : "الهوية البصرية"}
                </CardTitle>
                <CardDescription>
                  {language === "en" ? "Add a branch logo before requesting approval." : "أضف شعار الفرع قبل إرسال طلب الاعتماد."}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-4">
                <ImageUploadButton
                  onUploaded={(url) => { logoRemovedRef.current = false; patchProfile({ logoUrl: url }); }}
                  existingUrl={profileForm.logoUrl || undefined}
                  onRemove={() => { logoRemovedRef.current = true; patchProfile({ logoUrl: "" }); }}
                  label={language === "en" ? "Upload branch logo" : "رفع شعار الفرع"}
                  compact fit="contain" aspectRatio={1} maxWidth={500} maxHeight={500}
                />
                <div className="max-w-md text-sm text-muted-foreground">
                  <p>{language === "en" ? "Square image recommended (500×500 px). Save branch details after uploading." : "يُنصح بصورة مربعة (500×500 بكسل). احفظ بيانات الفرع بعد رفع الشعار."}</p>
                  <p className={cn("mt-2 font-bold", hasLogo ? "text-emerald-700" : "text-destructive")}>
                    {hasLogo ? (language === "en" ? "Logo saved" : "تم حفظ الشعار") : (language === "en" ? "Logo required before approval" : "الشعار مطلوب قبل الاعتماد")}
                  </p>
                </div>
              </CardContent>
            </Card>
            <BranchSettingsFields mode="edit" values={profileForm} onChange={patchProfile} errors={profileErrors} cities={cities}
              onBusyChange={setRegDocsUploading} includeLegalDocuments={false} onLogoRemoved={(r) => { logoRemovedRef.current = r; }} />

            <div className="sticky bottom-4 z-20 rounded-2xl border bg-background/95 backdrop-blur shadow-lg p-3 pe-24 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground hidden sm:block">احفظ الأقسام أعلاه معاً. صور المكان تُحفظ من قسمها مباشرة.</p>
              <Button onClick={handleProfileSave} disabled={updateBranchProfile.isPending || regDocsUploading} data-testid="button-save-branch"
                className="rounded-xl h-11 px-8 font-bold gap-2 w-full sm:w-auto">
                {regDocsUploading ? <><Loader2 className="w-4 h-4 animate-spin" /> {t("جاري رفع الملفات...")}</> : updateBranchProfile.isPending ? <><Loader2 className="w-4 h-4 animate-spin" /> {t("جاري الحفظ...")}</> : <><Save className="w-4 h-4" /> {t("branch.save")}</>}
              </Button>
            </div>


            <section className="rounded-[1.5rem] border-2 border-red-200 bg-red-50/40 p-5 flex flex-col sm:flex-row sm:items-center gap-4" data-testid="section-delete-branch">
              <div className="flex-1">
                <h3 className="font-black text-red-700 flex items-center gap-2"><Trash2 className="h-4 w-4" />{language === "en" ? "Delete this branch" : "حذف هذا الفرع"}</h3>
                <p className="text-xs text-red-700/80 mt-1 leading-relaxed">{language === "en" ? "Removes the branch from your account and public pages, stops its ads and cancels unpaid pending invoices. Paid and issued invoices are kept as financial history." : "يزيل الفرع من حسابك ومن صفحات الزوار، ويوقف إعلاناته ويلغي فواتيره المعلقة غير المدفوعة. تبقى الفواتير المدفوعة والصادرة محفوظة في السجل المالي."}</p>
              </div>
              <Button variant="outline" className="rounded-xl border-red-300 text-red-600 hover:bg-red-100 gap-2" onClick={() => setConfirmDeleteBranch(true)} data-testid="button-delete-branch-manage">
                <Trash2 className="h-4 w-4" />{language === "en" ? "Delete branch" : "حذف الفرع"}
              </Button>
            </section>
            <Dialog open={confirmDeleteBranch} onOpenChange={(o) => { if (!deleteBranchMut.isPending) setConfirmDeleteBranch(o); }}>
              <DialogContent className="rounded-[1.5rem] max-w-md" dir={direction}>
                <DialogHeader>
                  <DialogTitle className="font-black text-xl text-destructive">{language === "en" ? "Delete branch?" : "حذف الفرع؟"}</DialogTitle>
                  <DialogDescription className="leading-relaxed">
                    <span className="font-black text-foreground" data-no-translate>{branchName(restaurant as LocalizableBranch, language)}</span>
                    {language === "en" ? " will be removed. Ads stop, unpaid pending invoices are cancelled, and paid or issued invoices stay in your financial history. You cannot undo this from your account." : " سيُحذف. تتوقف الإعلانات وتُلغى الفواتير المعلقة غير المدفوعة، وتبقى الفواتير المدفوعة والصادرة في سجلك المالي. لا يمكنك التراجع من حسابك."}
                  </DialogDescription>
                </DialogHeader>
                <div className="flex gap-2 pt-2">
                  <Button variant="outline" className="flex-1 rounded-xl" disabled={deleteBranchMut.isPending} onClick={() => setConfirmDeleteBranch(false)}>{language === "en" ? "Keep branch" : "الإبقاء على الفرع"}</Button>
                  <Button variant="destructive" className="flex-1 rounded-xl gap-2" disabled={deleteBranchMut.isPending} data-testid="button-confirm-delete-branch-manage"
                    onClick={() => deleteBranchMut.mutate({ branchId: restaurantId }, {
                      onSuccess: async () => {
                        trackEvent("branch_deleted", { source: "branch_page" });
                        setConfirmDeleteBranch(false);
                        toast({ title: language === "en" ? "Branch deleted" : "تم حذف الفرع" });
                        void queryClient.invalidateQueries({ queryKey: getListOwnerBranchesQueryKey() });
                        void queryClient.invalidateQueries({ queryKey: getListOwnerInvoicesQueryKey() });
                        void queryClient.invalidateQueries({ queryKey: getListOwnerAdsQueryKey() });
                        queryClient.removeQueries({ queryKey: getGetRestaurantQueryKey(restaurantId) });
                        queryClient.removeQueries({ queryKey: getGetOwnerBranchQueryKey(restaurantId) });
                        clearActiveBranch();
                        await refetch();
                        navigate("/vendor", { replace: true });
                      },
                      onError: (err) => toast({ variant: "destructive", title: language === "en" ? "Could not delete branch" : "تعذّر حذف الفرع", description: apiErrorMessage(err, language === "en" ? "Please try again." : "حاول مرة أخرى.") }),
                    })}>
                    {deleteBranchMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                    {language === "en" ? "Delete branch" : "حذف الفرع"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function LockedField({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-bold text-amber-700">{label}</span>
      <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-white/60 px-3 h-11 text-sm text-amber-900/70 select-none">
        {icon ?? <Lock className="h-3.5 w-3.5 text-amber-400 shrink-0" />}
        <span className="truncate">{value}</span>
      </div>
    </div>
  );
}

/* ================================================================== */
/* PACKAGES TAB — grouped by meal type with add/delete support         */
/* ================================================================== */
const MEAL_TYPES_BY_KIND: Record<string, string[]> = {
  restaurant: ["breakfast", "lunch", "dinner"],
  cafe:       ["breakfast", "evening"],
};

function AnalyticsOverviewTab({ restaurantId, analytics }: { restaurantId: number; analytics: { visitClicks?: number; callClicks: number; locationClicks: number; shareClicks: number } }) {
  const { language } = useLanguage();
  const [analyticsFrom, setAnalyticsFrom] = useState("");
  const [analyticsTo, setAnalyticsTo] = useState("");
  const analyticsDateError = analyticsFrom && analyticsTo && analyticsFrom > analyticsTo ? (language === "en" ? "Start date must be before end date" : "تاريخ البداية يجب أن يكون قبل تاريخ النهاية") : "";
  const analyticsParams = (analyticsFrom || analyticsTo) && !analyticsDateError ? { from: analyticsFrom || undefined, to: analyticsTo || undefined } : {};
  const { data: analyticsData, isLoading: analyticsLoading, isError: analyticsError, refetch: analyticsRefetch } = useGetOwnerBranchAnalytics(restaurantId, analyticsParams, { query: { enabled: restaurantId > 0, queryKey: [...getGetOwnerBranchAnalyticsQueryKey(restaurantId), analyticsFrom, analyticsTo] } });
  const daily = analyticsData?.daily ?? [];

  if (analyticsError) {
    return (
      <div className="py-16 text-center space-y-3">
        <div className="text-4xl">⚠️</div>
        <p className="text-gray-500 font-bold">تعذّر تحميل بيانات التحليلات</p>
        <button
          onClick={() => analyticsRefetch()}
          className="px-5 py-2 rounded-full bg-primary text-white text-sm font-bold active:scale-95 transition-transform"
        >
          إعادة المحاولة
        </button>
      </div>
    );
  }

  if (analyticsLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="rounded-[1.5rem] border h-28 bg-muted/40" />
          ))}
        </div>
        <div className="rounded-[1.5rem] border h-40 bg-muted/40" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { icon: Eye,       label: "زيارات الصفحة",   value: analytics.visitClicks ?? 0,    color: "bg-violet-100 text-violet-600",     numColor: "text-violet-600" },
          { icon: PhoneCall, label: "نقرات الاتصال",   value: analytics.callClicks,     color: "bg-primary/10 text-primary",       numColor: "text-primary" },
          { icon: MapPin,    label: "نقرات الموقع",    value: analytics.locationClicks, color: "bg-indigo-100 text-indigo-600",     numColor: "text-indigo-600" },
          { icon: Share2,    label: "نقرات المشاركة",  value: analytics.shareClicks,    color: "bg-emerald-100 text-emerald-600",   numColor: "text-emerald-600" },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label} className="rounded-[1.5rem] border-border/60 shadow-sm bg-card/90 backdrop-blur">
              <CardContent className="p-6 flex items-center gap-5">
                <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${stat.color}`}>
                  <Icon className="h-6 w-6" />
                </div>
                <div>
                  <div className={`text-3xl font-black ${stat.numColor}`}>{stat.value}</div>
                  <div className="text-sm text-muted-foreground font-medium mt-0.5">{stat.label}</div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Empty state if no events recorded yet */}
      {daily.length === 0 && (
        <Card className="rounded-[1.5rem] border-border/60 shadow-sm bg-muted/20">
          <CardContent className="p-8 flex flex-col items-center gap-3 text-center">
            <TrendingUp className="h-10 w-10 text-muted-foreground/40" />
            <p className="font-bold text-muted-foreground">لا توجد بيانات تفاعل بعد</p>
            <p className="text-xs text-muted-foreground/70">ستظهر التفاصيل اليومية فور تفاعل الزوار مع صفحتك العامة</p>
          </CardContent>
        </Card>
      )}

      {/* Date range picker */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <label className="text-[11px] font-bold text-muted-foreground">{language === "en" ? "From" : "من"}</label>
          <IsoDateInput value={analyticsFrom} max={analyticsTo || undefined} onChange={setAnalyticsFrom} testId="input-analytics-from" ariaLabel={language === "en" ? "From date" : "من تاريخ"} />
        </div>
        <div className="flex items-center gap-2">
          <label className="text-[11px] font-bold text-muted-foreground">{language === "en" ? "To" : "إلى"}</label>
          <IsoDateInput value={analyticsTo} min={analyticsFrom || undefined} onChange={setAnalyticsTo} testId="input-analytics-to" ariaLabel={language === "en" ? "To date" : "إلى تاريخ"} />
        </div>
        {(analyticsFrom || analyticsTo) && (
          <button onClick={() => { setAnalyticsFrom(""); setAnalyticsTo(""); }} className="text-xs text-muted-foreground hover:text-foreground underline">{language === "en" ? "Reset" : "إعادة تعيين"}</button>
        )}
        {(!analyticsFrom && !analyticsTo) && <span className="text-[11px] text-muted-foreground">آخر 30 يوم (افتراضي)</span>}
      </div>
      {analyticsDateError && (
        <p className="text-xs text-destructive font-bold">{analyticsDateError}</p>
      )}

      {/* Daily trend chart */}
      {daily.length > 0 && (
        <Card className="rounded-[1.5rem] border-border/60 shadow-sm">
          <CardHeader className="pb-2 pt-4 px-5">
            <CardTitle className="text-sm font-black flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" />
              التفاعل اليومي {analyticsFrom || analyticsTo ? `(${analyticsFrom || "..."} — ${analyticsTo || "..."})` : "— آخر 30 يوم"}
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <ResponsiveContainer width="100%" height={130}>
              <BarChart data={daily} margin={{ top: 4, right: 4, left: -28, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 9, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} tickFormatter={(v: string) => v.slice(5)} />
                <YAxis tick={{ fontSize: 9, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip contentStyle={{ borderRadius: "0.75rem", fontSize: "0.7rem", border: "1px solid var(--border)", background: "var(--background)" }} labelFormatter={(v: string) => v} />
                <Legend iconSize={8} wrapperStyle={{ fontSize: "10px" }} />
                <Bar dataKey="visitClicks" name="زيارة" fill="#8b5cf6" radius={[3, 3, 0, 0]} maxBarSize={12} />
                <Bar dataKey="callClicks" name="اتصال" fill="hsl(var(--primary))" radius={[3, 3, 0, 0]} maxBarSize={12} />
                <Bar dataKey="locationClicks" name="موقع" fill="#6366f1" radius={[3, 3, 0, 0]} maxBarSize={12} />
                <Bar dataKey="shareClicks" name="مشاركة" fill="#10b981" radius={[3, 3, 0, 0]} maxBarSize={12} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      <Card className="rounded-[1.5rem] border-border/60 shadow-sm bg-primary/5 border-primary/10">
        <CardContent className="p-6 flex items-center gap-4">
          <TrendingUp className="h-5 w-5 text-primary shrink-0" />
          <p className="text-sm text-muted-foreground leading-7">
            إجمالي التفاعل:{" "}
            <span className="font-black text-foreground">
              {analytics.callClicks + analytics.locationClicks + analytics.shareClicks}
            </span>{" "}
            ضغطة. كلما كانت عروضك أوضح وأسعارك مناسبة، زاد عدد الزوار.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function AddPackageForm({ restaurantId, mealType, label, kind, onDone }: { restaurantId: number; mealType: string; label: string; kind: string; onDone: () => void }) {
  const { t, language } = useLanguage();
  const en = language === "en";
  const { country, formatPrice } = useCurrency();
  const queryClient = useQueryClient();
  const createPackage = useCreateMealPackage();
  const { toast } = useToast();
  const imageInputRef = useRef<HTMLInputElement>(null);
  const { uploadFile, isUploading: isImageUploading } = useSecureImageUpload();
  const [title, setTitle] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [price, setPrice] = useState("");
  const [currency, setCurrency] = useState(country.currencyCode);
  const [ingredients, setIngredients] = useState("");
  const [ingredientsEn, setIngredientsEn] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [isActive, setIsActive] = useState(false);
  const [previewFile, setPreviewFile] = useState<File | null>(null);
  const [previewObjUrl, setPreviewObjUrl] = useState("");
  const [tried, setTried] = useState(false);
  const parsed = Number(price);
  const meta = MEAL_TYPE_META[mealType] || { label, color: "bg-muted text-foreground" };
  const missingFields = missingPackageFields({ title, titleEn, ingredients, ingredientsEn, price, imageUrl }, kind);
  const invalid = (field: PackageField) => tried && missingFields.includes(field);
  const requireAllFields = () => {
    setTried(true);
    if (!missingFields.length) return true;
    toast({ variant: "destructive", title: en ? "Complete required fields" : "يرجى إكمال الحقول الإلزامية", description: packageFieldLabels(missingFields, kind, en) });
    return false;
  };

  useEffect(() => () => {
    if (previewObjUrl) URL.revokeObjectURL(previewObjUrl);
  }, [previewObjUrl]);

  const handleImageFile = (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast({ title: en ? "Choose an image file" : "يرجى رفع صورة فقط", variant: "destructive" });
      return;
    }
    setPreviewFile(file);
    setPreviewObjUrl(URL.createObjectURL(file));
  };

  const handleConfirmPreview = async () => {
    if (!previewFile) return;
    const processed = await processImageForUpload(previewFile, { maxWidth: 900, maxHeight: 1200, aspectRatio: 3 / 4 }).catch(() => previewFile);
    const uploaded = await uploadFile(processed);
    if (uploaded) {
      setImageUrl(`/api/storage/objects${uploaded.objectPath.replace(/^\/objects/, "")}`);
      toast({ title: en ? "Image uploaded" : "تم رفع الصورة ✓" });
    } else {
      toast({ title: en ? "Image upload failed. Try again." : "فشل رفع الصورة، حاول مرة أخرى", variant: "destructive" });
    }
    if (previewObjUrl) URL.revokeObjectURL(previewObjUrl);
    setPreviewFile(null);
    setPreviewObjUrl("");
  };

  const handleCancelPreview = () => {
    if (previewObjUrl) URL.revokeObjectURL(previewObjUrl);
    setPreviewFile(null);
    setPreviewObjUrl("");
  };

  const submit = () => {
    if (!requireAllFields()) return;
    createPackage.mutate(
      { restaurantId, data: { mealType: mealType as MealType, title: title.trim(), titleEn: titleEn.trim(), price: parsed, currencyCode: currency, shortDescription: "", ingredients: ingredients.trim(), ingredientsEn: ingredientsEn.trim(), imageUrl, isActive } },
      {
        onSuccess: () => {
          void queryClient.invalidateQueries({ queryKey: getGetRestaurantQueryKey(restaurantId) });
          toast({ title: en ? "Package added" : "تمت إضافة الباقة", description: isActive ? undefined : en ? "The package was saved as unavailable." : "حُفظت الباقة كغير متاحة." });
          onDone();
        },
        onError: (err) => toast({ variant: "destructive", title: t("خطأ"), description: apiErrorMessage(err, en ? "Could not create package" : "تعذّر إنشاء الباقة") }),
      }
    );
  };

  return (
    <>
      <Dialog open={!!previewFile} onOpenChange={(open) => { if (!open) handleCancelPreview(); }}>
        <DialogContent className="max-w-sm rounded-3xl" dir={en ? "ltr" : "rtl"}>
          <DialogHeader>
            <DialogTitle className={cn("font-black", en ? "text-left" : "text-right")}>{en ? "Preview package image" : "معاينة صورة الباقة"}</DialogTitle>
            <DialogDescription>{en ? "Check the image before uploading it." : "تحقق من الصورة قبل رفعها."}</DialogDescription>
          </DialogHeader>
          <div className="rounded-2xl bg-muted overflow-hidden h-64 flex items-center justify-center relative">
            {previewObjUrl && <img src={previewObjUrl} alt="" className="max-w-full max-h-full object-contain" />}
          </div>
          <div className="flex gap-2">
            <Button onClick={handleConfirmPreview} disabled={isImageUploading} className="flex-1 rounded-2xl h-11 font-bold">
              {isImageUploading ? <><Loader2 className="h-4 w-4 animate-spin me-2" />{en ? "Uploading…" : "جاري الرفع…"}</> : en ? "Upload" : "رفع الصورة"}
            </Button>
            <Button variant="outline" onClick={handleCancelPreview} disabled={isImageUploading} className="flex-1 rounded-2xl h-11 font-bold">{en ? "Cancel" : "إلغاء"}</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Card className="rounded-[1.5rem] border-border/60 shadow-sm overflow-hidden flex flex-col hover:shadow-lg transition-all duration-300 animate-in fade-in slide-in-from-top-2" data-testid={`form-add-package-${mealType}`}>
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) handleImageFile(file);
            event.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => imageInputRef.current?.click()}
          disabled={isImageUploading}
          className={cn("h-36 bg-muted relative shrink-0 overflow-hidden group cursor-pointer w-full text-right", invalid("imageUrl") && "border-2 border-destructive/60")}
        >
          {imageUrl ? (
            <>
              <img src={imageUrl} aria-hidden className="absolute inset-0 w-full h-full object-cover scale-110 blur-md opacity-60" />
              <img src={imageUrl} alt={title || label} className="relative w-full h-full object-contain" />
            </>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-muted-foreground">
              {isImageUploading ? <Loader2 className="h-7 w-7 animate-spin" /> : <Upload className="h-7 w-7" />}
              <span className="text-xs font-bold">{en ? "Upload package image" : "رفع صورة الباقة"} <span className="text-destructive">*</span></span>
              <span className="text-[10px] px-3 text-center">{en ? "Portrait 3:4 · recommended 900×1200 px" : "طولية 3:4 · يُنصح بـ 900×1200 بكسل"}</span>
            </div>
          )}
          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
            {isImageUploading ? <Loader2 className="w-7 h-7 text-white animate-spin" /> : <Camera className="w-7 h-7 text-white" />}
          </div>
          <div className={cn("absolute top-3 right-3 text-xs font-bold px-3 py-1 rounded-full", meta.color)}>{meta.label}</div>
          {!isActive && (
            <div className="absolute bottom-3 left-3">
              <Badge variant="secondary" className="font-bold text-xs opacity-80">{en ? "Unavailable" : "غير نشط"}</Badge>
            </div>
          )}
        </button>

        <CardContent className="p-5 flex-1 flex flex-col gap-4">
          <div className="space-y-1.5">
            <Label className="font-bold text-xs text-muted-foreground">{en ? "Package name (Arabic)" : "اسم الباقة بالعربية"} <span className="text-destructive">*</span></Label>
            <Input required dir="rtl" lang="ar" data-testid={`input-new-package-title-${mealType}`} value={title} maxLength={100} onChange={(event) => setTitle(event.target.value.slice(0, 100))}
              aria-invalid={invalid("title")} className={cn("rounded-xl h-10 border-2 font-bold", invalid("title") && "border-destructive/60")} />
            <Label className="font-bold text-xs text-muted-foreground">{en ? "Package name (English)" : "اسم الباقة بالإنجليزية"} <span className="text-destructive">*</span></Label>
            <Input required dir="ltr" lang="en" data-testid={`input-new-package-title-en-${mealType}`} value={titleEn} maxLength={100} onChange={(event) => setTitleEn(event.target.value.slice(0, 100))}
              aria-invalid={invalid("titleEn")} className={cn("rounded-xl h-10 border-2 text-sm", invalid("titleEn") && "border-destructive/60")} {...noTranslate} />
          </div>

          <div className="space-y-1.5">
            <Label className="font-bold text-xs text-muted-foreground">{en ? "Ingredients (Arabic)" : "المكونات بالعربية"} <span className="text-destructive">*</span></Label>
            <Textarea required dir="rtl" lang="ar" data-testid={`input-new-package-ingredients-${mealType}`} value={ingredients} maxLength={1000} onChange={(event) => setIngredients(event.target.value.slice(0, 1000))}
              aria-invalid={invalid("ingredients")} className={cn("rounded-xl resize-none text-sm border-2 min-h-[64px]", invalid("ingredients") && "border-destructive/60")} placeholder={ingredientsPlaceholder(kind, language)} />
            <p className="text-[11px] text-muted-foreground" data-testid={`hint-ingredients-${mealType}`}>{ingredientsHint(kind, language)} <span dir="ltr" className="font-bold tabular-nums">({splitIngredients(ingredients).length}/{minIngredientsFor(kind)})</span></p>
            <Label className="font-bold text-xs text-muted-foreground">{en ? "Ingredients (English)" : "المكونات بالإنجليزية"} <span className="text-destructive">*</span></Label>
            <Textarea required dir="ltr" lang="en" data-testid={`input-new-package-ingredients-en-${mealType}`} value={ingredientsEn} maxLength={1000} onChange={(event) => setIngredientsEn(event.target.value.slice(0, 1000))}
              aria-invalid={invalid("ingredientsEn")} className={cn("rounded-xl resize-none text-sm border-2 min-h-[64px]", invalid("ingredientsEn") && "border-destructive/60")} placeholder={ingredientsPlaceholderEn(kind)} {...noTranslate} />
            <p className="text-[11px] text-muted-foreground" dir="ltr" data-no-translate><span className="font-bold tabular-nums">({splitIngredients(ingredientsEn).length}/{minIngredientsFor(kind)})</span></p>
          </div>

          <PackageTextSuggest value={{ title, titleEn, ingredients, ingredientsEn }}
            onSuggest={(next) => { setTitle(next.title); setTitleEn(next.titleEn); setIngredients(next.ingredients); setIngredientsEn(next.ingredientsEn); }} />

          <div className="space-y-1.5">
            <Label className="font-bold text-sm">{t("menu.price")} <span className="text-destructive">*</span></Label>
            <CurrencyPriceInput required value={price} currencyCode={currency}
              onValueChange={(amount, code) => { setPrice(amount); setCurrency(code); }}
              data-testid={`input-new-package-price-${mealType}`}
              className={cn("rounded-xl font-bold border-2 h-11", invalid("price") && "border-destructive/60")} placeholder="0" />
            <p className="text-xs font-bold text-primary" dir="ltr" data-no-translate>{price !== "" && Number.isFinite(parsed) ? formatPrice(parsed, currency) : "—"}</p>
          </div>

          <div className="flex items-center justify-between py-1">
            <Label htmlFor={`new-package-active-${mealType}`} className="cursor-pointer font-bold text-sm">{en ? "Package available today" : "الباقة متاح اليوم"}</Label>
            <Switch
              id={`new-package-active-${mealType}`}
              checked={isActive}
              disabled={createPackage.isPending}
              onCheckedChange={(value) => {
                if (value && !requireAllFields()) return;
                setIsActive(value);
              }}
            />
          </div>

          <div className="mt-auto flex gap-2 border-t border-border/60 pt-3">
            <Button data-testid={`button-submit-package-${mealType}`} onClick={submit} disabled={createPackage.isPending || isImageUploading} className="flex-1 rounded-xl h-10 font-bold gap-1.5">
              {createPackage.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}{createPackage.isPending ? en ? "Saving…" : "جارٍ الحفظ…" : t("packages.add")}
            </Button>
            <Button variant="outline" onClick={onDone} disabled={createPackage.isPending || isImageUploading} className="rounded-xl h-10 px-4 font-bold">{en ? "Cancel" : "إلغاء"}</Button>
          </div>
        </CardContent>
      </Card>
    </>
  );
}

function PackagesTab({ restaurantId, packages, kind }: { restaurantId: number; packages: MealPackage[]; kind: string }) {
  const { t, language } = useLanguage();
  const [addingType, setAddingType] = useState<string | null>(null);
  const mealTypes = MEAL_TYPES_BY_KIND[kind] ?? MEAL_TYPES_BY_KIND.restaurant;

  return (
    <div className="space-y-8">
      <PricingCurrencyControl />
      {mealTypes.map((mealType) => {
        const meta = MEAL_TYPE_META[mealType] || { label: mealType, color: "bg-muted text-foreground" };
        const group = packages.filter((p) => p.mealType === mealType);
        const adding = addingType === mealType;

        return (
          <div key={mealType} className="space-y-4">
            <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-[1fr_auto_1fr]">
              <div className="flex items-center gap-3">
                <span className={cn("text-xs font-bold px-3 py-1.5 rounded-full", meta.color)}>{meta.label}</span>
                <Badge variant="secondary" className="text-xs font-bold rounded-full">
                  <span dir="ltr" data-no-translate>{group.length}</span>&nbsp;{language === "en" ? (group.length === 1 ? "package" : "packages") : "باقة"}
                </Badge>
              </div>
              {!adding && (
                <Button variant="outline" size="sm" onClick={() => setAddingType(mealType)} data-testid={`button-add-package-${mealType}`}
                  className="justify-self-center sm:col-start-2 sm:row-start-1 rounded-xl gap-1.5 text-xs font-bold border-primary/30 text-primary hover:bg-primary/5">
                  <Plus className="h-3.5 w-3.5" />{t("packages.add")}
                </Button>
              )}
            </div>

            {group.length === 0 && !adding ? (
                <button onClick={() => setAddingType(mealType)}
                  className="w-full rounded-2xl border-2 border-dashed border-primary/20 py-10 flex flex-col items-center gap-3 text-muted-foreground hover:bg-primary/5 hover:border-primary/40 transition-all">
                  <div className="w-12 h-12 rounded-2xl bg-primary/8 flex items-center justify-center">
                    <Plus className="h-6 w-6 text-primary/60" />
                  </div>
                  <p className="font-bold text-sm">{language === "en" ? `No ${t(meta.label)} packages yet` : `لا توجد باقة ${meta.label} بعد`}</p>
                  <p className="text-xs opacity-60">{language === "en" ? "Click to add the first package" : "اضغط لإضافة أول باقة"}</p>
                </button>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {adding && <AddPackageForm restaurantId={restaurantId} mealType={mealType} label={t(meta.label)} kind={kind} onDone={() => setAddingType(null)} />}
                {group.map((pkg) => (
                  <PackageEditor key={pkg.id} pkg={pkg} restaurantId={restaurantId} kind={kind} />
                ))}
              </div>
            )}
            <div className="border-b border-border/40" />
          </div>
        );
      })}
    </div>
  );
}

/* ================================================================== */
/* PACKAGE EDITOR                                                       */
/* ================================================================== */
function PackageEditor({ pkg, restaurantId, kind }: { pkg: MealPackage; restaurantId: number; kind: string }) {
  const { t, language } = useLanguage();
  const { formatPrice } = useCurrency();
  const [isActive,         setIsActive]         = useState<boolean>(pkg.isActive);
  const [title,            setTitle]            = useState<string>(pkg.title || "");
  const [price,            setPrice]            = useState<string>(String(pkg.price));
  const [priceCurrency, setPriceCurrency] = useState(pkg.currencyCode ?? "USD");
  const [titleEn,            setTitleEn]            = useState<string>(pkg.titleEn ?? "");
  const [ingredients,        setIngredients]        = useState<string>(pkg.ingredients ?? "");
  const [ingredientsEn,      setIngredientsEn]      = useState<string>(pkg.ingredientsEn ?? "");
  const localizedPayload = () => ({
    titleEn: emptyToNull(titleEn),
    // Legacy description is no longer editable; keep the stored value.
    shortDescriptionEn: pkg.shortDescriptionEn ?? null,
    ingredients: emptyToNull(ingredients),
    ingredientsEn: emptyToNull(ingredientsEn),
  });
  const [imageUrl,         setImageUrl]         = useState<string>(pkg.imageUrl || "");
  const [confirmDelete,    setConfirmDelete]    = useState(false);
  const [previewFile,      setPreviewFile]      = useState<File | null>(null);
  const [previewObjUrl,    setPreviewObjUrl]    = useState<string>("");
  const imageInputRef = useRef<HTMLInputElement>(null);
  const { uploadFile, isUploading: isImageUploading } = useSecureImageUpload();
  const updatePackage = useUpdateMealPackage();
  const deletePackage = useDeleteMealPackage();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Detect unsaved field changes (title / description / price / image)
  const isDirty =
    title.trim()            !== (pkg.title || "").trim()            ||
    titleEn.trim()            !== (pkg.titleEn ?? "").trim()            ||
    ingredients.trim()        !== (pkg.ingredients ?? "").trim()        ||
    ingredientsEn.trim()      !== (pkg.ingredientsEn ?? "").trim()      ||
    Number(price)           !== pkg.price                           ||
    priceCurrency           !== (pkg.currencyCode ?? "USD")          ||
    imageUrl                !== (pkg.imageUrl || "");

  const missingFields = missingPackageFields({ title, titleEn, ingredients, ingredientsEn, price, imageUrl }, kind);
  const invalid = (field: PackageField) => missingFields.includes(field);
  const requireAllFields = () => {
    if (!missingFields.length) return true;
    const en = language === "en";
    toast({ variant: "destructive", title: en ? "Complete required fields" : "يرجى إكمال الحقول الإلزامية", description: packageFieldLabels(missingFields, kind, en) });
    return false;
  };

  const handleSaveFields = () => {
    if (!requireAllFields()) return;
    const parsedPrice = Number(price);
    updatePackage.mutate(
      { restaurantId, packageId: pkg.id, data: { isActive, title: title.trim(), price: parsedPrice, currencyCode: priceCurrency, shortDescription: (pkg.shortDescription ?? "").trim(), ...localizedPayload(), imageUrl: imageUrl || undefined } },
      {
        onSuccess: (data) => {
          queryClient.setQueryData(getGetRestaurantQueryKey(restaurantId), (old: RestaurantDetail | undefined) => {
            if (!old) return old;
            return { ...old, packages: old.packages.map((p: MealPackage) => (p.id === pkg.id ? data : p)) };
          });
          toast({ title: "تم الحفظ ✓", description: "تم تحديث بيانات الباقة" });
        },
        onError: (err) => toast({ variant: "destructive", title: "خطأ", description: apiErrorMessage(err, "فشل تحديث الباقة") }),
      }
    );
  };

  const handleImageFile = (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast({ title: "يرجى رفع صورة فقط", variant: "destructive" });
      return;
    }
    setPreviewFile(file);
    setPreviewObjUrl(URL.createObjectURL(file));
  };

  const handleConfirmPreview = async () => {
    if (!previewFile) return;
    const processed = await processImageForUpload(previewFile, { maxWidth: 900, maxHeight: 1200, aspectRatio: 3 / 4 }).catch(() => previewFile);
    const res = await uploadFile(processed);
    if (res) {
      setImageUrl(`/api/storage/objects${res.objectPath.replace(/^\/objects/, "")}`);
      toast({ title: "تم رفع الصورة ✓" });
    } else {
      toast({ title: "فشل رفع الصورة، حاول مرة أخرى", variant: "destructive" });
    }
    URL.revokeObjectURL(previewObjUrl);
    setPreviewFile(null);
    setPreviewObjUrl("");
  };

  const handleCancelPreview = () => {
    URL.revokeObjectURL(previewObjUrl);
    setPreviewFile(null);
    setPreviewObjUrl("");
  };

  const meta = MEAL_TYPE_META[pkg.mealType] || { label: pkg.mealType, color: "bg-muted text-foreground" };


  const handleDelete = () => {
    deletePackage.mutate(
      { restaurantId, packageId: pkg.id },
      {
        onSuccess: () => {
          void queryClient.invalidateQueries({ queryKey: getGetRestaurantQueryKey(restaurantId) });
          toast({ title: "تم الحذف", description: "تم حذف الباقة بنجاح" });
        },
        onError: () => toast({ variant: "destructive", title: "خطأ", description: "فشل حذف الباقة" }),
      }
    );
  };

  return (
    <>
    {/* ── Image preview dialog ── */}
    <Dialog open={!!previewFile} onOpenChange={(open) => { if (!open) handleCancelPreview(); }}>
      <DialogContent className="max-w-sm rounded-3xl" dir="rtl">
        <DialogHeader>
          <DialogTitle className="text-right font-black">معاينة الصورة</DialogTitle>
        </DialogHeader>

        {/* Preview area */}
        <div className="rounded-2xl bg-muted overflow-hidden h-64 flex items-center justify-center relative">
          <img
            src={previewObjUrl}
            alt="preview"
            className="max-w-full max-h-full object-contain"
          />
        </div>


        {/* Actions */}
        <div className="flex gap-2">
          <Button
            onClick={handleConfirmPreview}
            disabled={isImageUploading}
            className="flex-1 rounded-2xl h-11 font-bold"
          >
            {isImageUploading ? <><Loader2 className="h-4 w-4 animate-spin ml-2" />جاري الرفع...</> : "اعتماد"}
          </Button>
          <Button
            variant="outline"
            onClick={handleCancelPreview}
            disabled={isImageUploading}
            className="flex-1 rounded-2xl h-11 font-bold"
          >
            إلغاء
          </Button>
        </div>
      </DialogContent>
    </Dialog>

    <Card className="rounded-[1.5rem] border-border/60 shadow-sm overflow-hidden flex flex-col hover:shadow-lg transition-all duration-300">
      {/* Clickable image header */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImageFile(f);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        onClick={() => imageInputRef.current?.click()}
        disabled={isImageUploading}
        className={cn("h-36 bg-muted relative shrink-0 overflow-hidden group cursor-pointer w-full text-right", invalid("imageUrl") && "border-2 border-destructive/60")}
      >
        {imageUrl ? (
          <>
            <img src={imageUrl} aria-hidden className="absolute inset-0 w-full h-full object-cover scale-110 blur-md opacity-60" />
            <img src={imageUrl} alt={pkg.title} className="relative w-full h-full object-contain" />
          </>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-muted-foreground">
            <Upload className="h-7 w-7" />
            <span className="text-xs font-bold">{language === "en" ? "Upload image" : "رفع صورة هنا"} <span className="text-destructive">*</span></span>
            <span className="text-[10px] px-3 text-center" data-testid={`hint-package-image-${pkg.id}`}>{language === "en" ? "Portrait 3:4 · recommended 900×1200 px" : "طولية 3:4 · يُنصح بـ 900×1200 بكسل"}</span>
          </div>
        )}
        {/* Upload overlay on hover */}
        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
          {isImageUploading ? (
            <Loader2 className="w-7 h-7 text-white animate-spin" />
          ) : (
            <Camera className="w-7 h-7 text-white" />
          )}
        </div>
        <div className={`absolute top-3 right-3 text-xs font-bold px-3 py-1 rounded-full ${meta.color}`}>
          {meta.label}
        </div>
        {!isActive && (
          <div className="absolute bottom-3 left-3">
            <Badge variant="secondary" className="font-bold text-xs opacity-80">غير نشط</Badge>
          </div>
        )}
      </button>

      <CardContent className="p-5 flex-1 flex flex-col gap-4">
        <div className="space-y-1.5">
          <Label className="font-bold text-xs text-muted-foreground">{language === "en" ? "Package name (Arabic)" : "اسم الباقة بالعربية"} <span className="text-destructive">*</span></Label>
          <Input
            required dir="rtl" lang="ar"
            value={title} onChange={(e) => setTitle(e.target.value.slice(0, 100))}
            aria-invalid={invalid("title")} className={cn("rounded-xl h-10 border-2 text-sm font-bold", invalid("title") && "border-destructive/60")}
            maxLength={100}
            data-testid={`input-package-title-${pkg.id}`}
          />
          <Label className="font-bold text-xs text-muted-foreground">{language === "en" ? "Package name (English)" : "اسم الباقة بالإنجليزية"} <span className="text-destructive">*</span></Label>
          <Input
            required dir="ltr" lang="en" value={titleEn} onChange={(e) => setTitleEn(e.target.value.slice(0, 100))}
            aria-invalid={invalid("titleEn")} className={cn("rounded-xl h-10 border-2 text-sm", invalid("titleEn") && "border-destructive/60")} maxLength={100}
            data-testid={`input-package-title-en-${pkg.id}`} {...noTranslate}
          />
        </div>

        <div className="mt-auto space-y-3 pt-3 border-t border-border/60">
          <div className="space-y-1.5">
            <Label className="font-bold text-xs text-muted-foreground">{language === "en" ? "Ingredients (Arabic)" : "المكونات بالعربية"} <span className="text-destructive">*</span></Label>
            <Textarea
              required dir="rtl" lang="ar"
              value={ingredients} onChange={(e) => setIngredients(e.target.value.slice(0, 1000))}
              aria-invalid={invalid("ingredients")} className={cn("rounded-xl resize-none text-sm border-2 min-h-[64px]", invalid("ingredients") && "border-destructive/60")} placeholder={ingredientsPlaceholder(kind, language)} maxLength={1000}
              data-testid={`input-package-ingredients-${pkg.id}`}
            />
            <p className="text-[11px] text-muted-foreground">{ingredientsHint(kind, language)} <span dir="ltr" className="font-bold tabular-nums">({splitIngredients(ingredients).length}/{minIngredientsFor(kind)})</span></p>
            <Label className="font-bold text-xs text-muted-foreground">{language === "en" ? "Ingredients (English)" : "المكونات بالإنجليزية"} <span className="text-destructive">*</span></Label>
            <Textarea
              required dir="ltr" lang="en" value={ingredientsEn} onChange={(e) => setIngredientsEn(e.target.value.slice(0, 1000))}
              aria-invalid={invalid("ingredientsEn")} className={cn("rounded-xl resize-none text-sm border-2 min-h-[64px]", invalid("ingredientsEn") && "border-destructive/60")} placeholder={ingredientsPlaceholderEn(kind)} maxLength={1000}
              data-testid={`input-package-ingredients-en-${pkg.id}`} {...noTranslate}
            />
            <p className="text-[11px] text-muted-foreground" dir="ltr" data-no-translate><span className="font-bold tabular-nums">({splitIngredients(ingredientsEn).length}/{minIngredientsFor(kind)})</span></p>
          </div>
          <PackageTextSuggest value={{ title, titleEn, ingredients, ingredientsEn }}
            onSuggest={(next) => { setTitle(next.title); setTitleEn(next.titleEn); setIngredients(next.ingredients); setIngredientsEn(next.ingredientsEn); }} />

          <div className="space-y-1.5">
            <Label className="font-bold text-sm">{t("menu.price")} <span className="text-destructive">*</span></Label>
            <CurrencyPriceInput value={price} currencyCode={priceCurrency}
              onValueChange={(amount, code) => { setPrice(amount); setPriceCurrency(code); }}
              data-testid={`input-package-price-${pkg.id}`}
              className={cn("rounded-xl font-bold border-2 h-11", invalid("price") && "border-destructive/60")} />
            <p className="text-xs font-bold text-primary" dir="ltr" data-no-translate>
              {price !== "" && Number.isFinite(Number(price)) ? formatPrice(Number(price), priceCurrency) : "—"}
            </p>
          </div>

          {/* Save button — shown only when fields have unsaved changes */}
          {isDirty && (
            <Button
              size="sm"
              onClick={handleSaveFields}
              disabled={updatePackage.isPending}
              className="w-full rounded-xl h-10 font-bold gap-2"
            >
              {updatePackage.isPending
                ? <><Loader2 className="h-3.5 w-3.5 animate-spin" />جاري الحفظ...</>
                : "حفظ التعديلات"}
            </Button>
          )}

          <div className="flex items-center justify-between py-1">
            <Label className="cursor-pointer font-bold text-sm">الباقة متاح اليوم</Label>
            <Switch
              checked={isActive}
              disabled={updatePackage.isPending}
              onCheckedChange={(val) => {
                if (val && !requireAllFields()) return;
                const parsedPriceFinal = Number.isFinite(Number(price)) ? Number(price) : 0;
                setIsActive(val);
                updatePackage.mutate(
                  { restaurantId, packageId: pkg.id, data: val
                    ? { isActive: true, title, price: parsedPriceFinal, currencyCode: priceCurrency, shortDescription: pkg.shortDescription ?? "", ...localizedPayload(), imageUrl: imageUrl || undefined }
                    : { isActive: false } },
                  {
                    onSuccess: (data) => {
                      queryClient.setQueryData(getGetRestaurantQueryKey(restaurantId), (old: RestaurantDetail | undefined) => {
                        if (!old) return old;
                        return { ...old, packages: old.packages.map((p: MealPackage) => (p.id === pkg.id ? data : p)) };
                      });
                    },
                    onError: (err) => {
                      setIsActive(!val);
                      toast({ variant: "destructive", title: "خطأ", description: apiErrorMessage(err, "فشل تحديث الباقة") });
                    },
                  }
                );
              }}
            />
          </div>

          {/* Delete */}
          {!confirmDelete ? (
            <button
              onClick={() => setConfirmDelete(true)}
              className="w-full h-9 rounded-xl text-xs font-bold text-muted-foreground hover:text-destructive hover:bg-destructive/8 transition-colors flex items-center justify-center gap-1.5"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t("packages.delete")}
            </button>
          ) : (
            <div className="flex gap-2">
              <Button
                variant="destructive" size="sm"
                onClick={handleDelete}
                disabled={deletePackage.isPending}
                className="flex-1 rounded-xl h-9 text-xs font-bold"
              >
                {deletePackage.isPending ? "جاري الحذف..." : "تأكيد الحذف"}
              </Button>
              <Button
                variant="outline" size="sm"
                onClick={() => setConfirmDelete(false)}
                className="flex-1 rounded-xl h-9 text-xs font-bold"
              >
                إلغاء
              </Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
    </>
  );
}

/* ================================================================== */
/* VENUE GALLERY EDITOR                                                 */
/* ================================================================== */
function VenueGalleryEditor({
  restaurantId,
  images,
}: {
  restaurantId: number;
  images: { url: string; alt: string; sortOrder: number }[];
}) {
  const { language, t } = useLanguage();
  const [draftGallery, setDraftGallery] = useState<typeof images | null>(null);
  const gallery = draftGallery ?? images;
  const replaceGallery = useReplaceRestaurantGallery();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { uploadFile, isUploading } = useSecureImageUpload({
    onError: () => toast({ variant: "destructive", title: "خطأ في الرفع", description: "فشل رفع الصورة، حاول مجدداً" }),
  });

  const MAX_GALLERY_IMAGES = 15;
  const MAX_FILE_SIZE_MB   = 5;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (fileInputRef.current) fileInputRef.current.value = "";

    // File-size guard
    const oversized = files.filter((f) => f.size > MAX_FILE_SIZE_MB * 1024 * 1024);
    if (oversized.length > 0) {
      toast({ variant: "destructive", title: t("حجم الصورة كبير جداً"), description: language === "en" ? `Maximum ${MAX_FILE_SIZE_MB} MB per image` : `الحد الأقصى ${MAX_FILE_SIZE_MB} ميجابايت لكل صورة` });
      return;
    }

    // Gallery count guard
    const currentCount = gallery.length;
    const allowed = MAX_GALLERY_IMAGES - currentCount;
    if (allowed <= 0) {
      toast({ variant: "destructive", title: t("وصلت للحد الأقصى"), description: language === "en" ? `The gallery can contain up to ${MAX_GALLERY_IMAGES} photos` : `لا يمكن إضافة أكثر من ${MAX_GALLERY_IMAGES} صورة في المعرض` });
      return;
    }
    const filesToUpload = files.slice(0, allowed);
    if (filesToUpload.length < files.length) {
      toast({ title: t("تنبيه"), description: language === "en" ? `Only ${filesToUpload.length} photos will be uploaded (maximum ${MAX_GALLERY_IMAGES})` : `سيتم رفع ${filesToUpload.length} صورة فقط (الحد الأقصى ${MAX_GALLERY_IMAGES})` });
    }

    for (const file of filesToUpload) {
      const result = await uploadFile(file);
      if (result) {
        setDraftGallery((draft) => {
          const prev = draft ?? images;
          return [...prev, { url: `/api/storage${result.objectPath}`, alt: file.name.slice(0, 200), sortOrder: prev.length }];
        });
      }
    }
  };

  const removeImage = (idx: number) =>
    setDraftGallery((draft) => (draft ?? images).filter((_, i) => i !== idx).map((img, i) => ({ ...img, sortOrder: i })));

  const handleSave = () => {
    replaceGallery.mutate(
      { restaurantId, data: { images: gallery } },
      {
        onSuccess: (data) => {
          queryClient.setQueryData(getGetRestaurantQueryKey(restaurantId), data);
          setDraftGallery(null);
          toast({ title: "تم الحفظ ✓", description: "تم تحديث معرض صور المكان" });
        },
        onError: () => toast({ variant: "destructive", title: "خطأ", description: "فشل تحديث الصور" }),
      }
    );
  };

  return (
    <Card id="venue-gallery-editor" className="rounded-[1.5rem] border-border/60 shadow-sm scroll-mt-24">
      <CardHeader className="pb-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <CardTitle className="font-black text-xl">{t("branch.photos")}</CardTitle>
            <CardDescription className="mt-1">
              {language === "en" ? "Photos shown in your public venue gallery." : "الصور التي تظهر في معرض منشأتك للزوار."}
            </CardDescription>
          </div>
          <Button onClick={() => fileInputRef.current?.click()} disabled={isUploading || replaceGallery.isPending} variant="outline"
            className="shrink-0 rounded-2xl h-11 px-5 font-bold gap-2 border-2 border-primary/30 text-primary hover:bg-primary/5">
            {isUploading ? (
              <><div className="w-4 h-4 rounded-full border-2 border-primary/30 border-t-primary animate-spin" /> جاري الرفع...</>
            ) : (
              <><Upload className="w-4 h-4" /> إضافة صورة</>
            )}
          </Button>
          <input ref={fileInputRef} type="file" accept="image/*" multiple className="hidden"
            onChange={(e) => { void handleFileChange(e); }} />
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex items-start gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm" data-testid="venue-photo-requirement">
          <Images className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <p className="font-semibold leading-6">
            {language === "en"
              ? "Add at least 3 venue photos. The photos must show a large area of the venue. Adding photos is mandatory before submitting for approval."
              : "أضف 3 صور للمكان على الأقل، ويجب أن تُظهر الصور مساحة كبيرة من المكان. إضافة الصور إلزامية قبل إرسال طلب الاعتماد."}
          </p>
        </div>
        {gallery.length > 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {gallery.map((img, idx) => (
              <div key={idx} className="relative group rounded-2xl overflow-hidden aspect-square bg-muted">
                <img src={img.url} alt={img.alt || t("صورة المكان")} className="w-full h-full object-scale-down" data-testid={`venue-gallery-image-${idx}`} />
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all flex items-center justify-center opacity-0 group-hover:opacity-100">
                  <button onClick={() => removeImage(idx)} disabled={replaceGallery.isPending} aria-label={t("حذف الصورة")}
                    className="w-9 h-9 rounded-full bg-destructive/90 text-white flex items-center justify-center shadow-lg hover:bg-destructive transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="absolute bottom-2 right-2 bg-black/50 text-white text-xs font-bold px-2 py-0.5 rounded-full">{idx + 1}</div>
              </div>
            ))}
            <button onClick={() => fileInputRef.current?.click()} disabled={isUploading || replaceGallery.isPending}
              className="rounded-2xl border-2 border-dashed border-primary/30 aspect-square flex flex-col items-center justify-center gap-2 text-primary/60 hover:bg-primary/5 hover:border-primary/50 transition-all disabled:opacity-50">
              <Upload className="w-6 h-6" />
              <span className="text-xs font-bold">إضافة</span>
            </button>
          </div>
        ) : (
          <button onClick={() => fileInputRef.current?.click()} disabled={isUploading || replaceGallery.isPending}
            className="w-full rounded-2xl border-2 border-dashed border-primary/30 py-16 flex flex-col items-center gap-3 text-muted-foreground hover:bg-primary/5 hover:border-primary/50 transition-all disabled:opacity-50">
            {isUploading ? (
              <div className="w-10 h-10 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
            ) : (
              <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center">
                <Upload className="w-7 h-7 text-primary" />
              </div>
            )}
            <p className="font-bold text-sm">{isUploading ? "جاري رفع الصور..." : "اضغط لإضافة صور المكان"}</p>
            <p className="text-xs opacity-60">JPG, PNG, WEBP — يمكنك اختيار أكثر من صورة</p>
          </button>
        )}
        <VenuePhotoHint />
        <Button onClick={handleSave} disabled={replaceGallery.isPending || isUploading}
          className="rounded-2xl h-12 px-8 font-bold gap-2 shadow-sm">
          {replaceGallery.isPending ? "جاري الحفظ..." : <><Save className="ml-2 w-4 h-4" /> حفظ صور المكان</>}
        </Button>
      </CardContent>
    </Card>
  );
}

/* ================================================================== */
/* MENU EDITOR — flat list of items, no meal-time grouping             */
/* ================================================================== */
type MenuTextField = "name" | "nameEn" | "price";
interface MenuItemDraft {
  id?: number; category: string;
  name: string; nameEn: string; price: string;
  currencyCode: string;
  description: string; descriptionEn: string;
  ingredients: string; ingredientsEn: string;
}
const blankMenuDraft = (currencyCode: string): MenuItemDraft => ({ category: "general", name: "", nameEn: "", price: "", currencyCode, description: "", descriptionEn: "", ingredients: "", ingredientsEn: "" });

function MenuEditor({
  restaurantId,
  menuItems,
}: {
  restaurantId: number;
  packages: MealPackage[];
  menuItems: MenuItem[];
}) {
  const { t, language } = useLanguage();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const replaceItems = useReplaceMenuItems();

  const buildDraft = (): MenuItemDraft[] =>
    [...menuItems]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((i) => ({
        id: i.id, category: i.category || "general",
        name: i.name, nameEn: i.nameEn ?? "", price: i.currencyCode === "SAR" ? String(i.price) : "", currencyCode: "SAR",
        description: i.description ?? "", descriptionEn: i.descriptionEn ?? "",
        ingredients: i.ingredients ?? "", ingredientsEn: i.ingredientsEn ?? "",
      }));

  const [items, setItems] = useState<MenuItemDraft[]>(buildDraft);
  const [isDirty, setIsDirty] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  const addItem = () => {
    setItems((prev) => [...prev, blankMenuDraft("SAR")]);
    setIsDirty(true);
  };

  const updateItem = (idx: number, field: MenuTextField, val: string) => {
    if (field === "price") {
      // The input amount is kept in its selected currency, without conversion.
      if (val !== "" && (!Number.isFinite(Number(val)) || Number(val) < 0)) return;
    }
    setItems((prev) => {
      const arr = [...prev];
      arr[idx] = { ...arr[idx], [field]: val };
      return arr;
    });
    setIsDirty(true);
  };

  const removeItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
    setIsDirty(true);
  };

  const handleSave = () => {
    if (replaceItems.isPending) return;
    const badPrice = (r: MenuItemDraft) => r.price.trim() === "" || !Number.isFinite(Number(r.price)) || Number(r.price) < 0 || Number(r.price) > 99999;
    const invalid = items.map((r, i) => (!r.name.trim() || badPrice(r) ? i : -1)).filter((i) => i >= 0);
    if (invalid.length) {
      setShowErrors(true);
      toast({ variant: "destructive", title: t("menu.requiredTitle"), description: `${t("menu.requiredDesc")} (#${invalid.map((i) => i + 1).join(", #")})` });
      return;
    }
    setShowErrors(false);
    const payload = items
      .map((r, idx) => ({
        category: r.category || "general",
        name: r.name.trim(),
        nameEn: emptyToNull(r.nameEn),
        // Hidden legacy details must survive a name/price-only edit.
        description: emptyToNull(r.description),
        descriptionEn: emptyToNull(r.descriptionEn),
        ingredients: emptyToNull(r.ingredients),
        ingredientsEn: emptyToNull(r.ingredientsEn),
        price: Number(r.price),
        currencyCode: "SAR" as const,
        sortOrder: idx,
      }));

    replaceItems.mutate(
      { restaurantId, data: { items: payload } },
      {
        onSuccess: (data) => {
          queryClient.setQueryData(getGetRestaurantQueryKey(restaurantId), data);
          toast({ title: "تم الحفظ", description: "تم تحديث المنيو التفصيلي بنجاح" });
          setIsDirty(false);
        },
        onError: (err) => toast({ variant: "destructive", title: "خطأ", description: apiErrorMessage(err, "فشل حفظ المنيو") }),
      }
    );
  };

  const filledCount = items.filter((r) => r.name.trim()).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-sm" data-testid="menu-currency-control">
        <span>{language === "ar" ? "عملة المنيو" : "Menu currency"}</span>
        <span dir="ltr" lang="en" data-no-translate className="shrink-0 rounded-md bg-muted px-2 py-1 font-bold">SAR</span>
      </div>
      {menuItems.some((item) => item.currencyCode !== "SAR") && (
        <p className="text-sm text-muted-foreground" data-testid="menu-legacy-currency-notice">
          {language === "ar"
            ? "توجد أسعار قديمة بعملة أخرى. أدخل أسعارها بالريال السعودي قبل الحفظ؛ لن تُغيّر مبالغها أو عملاتها تلقائيًا."
            : "Some existing prices use another currency. Enter their SAR prices before saving; their amounts and currencies are not changed automatically."}
        </p>
      )}
      <Card className="rounded-[1.5rem] border-border/60 shadow-sm overflow-hidden">
        <CardHeader className="border-b px-6 py-4 bg-muted/30">
          <div className="flex items-center justify-between">
            <CardTitle className="font-black text-base flex items-center gap-2">
              {language === "en" ? "Items" : "الأصناف"}
              {filledCount > 0 && (
                <Badge variant="secondary" className="text-xs font-bold rounded-full"><span dir="ltr" data-no-translate>{filledCount}</span>&nbsp;{language === "en" ? (filledCount === 1 ? "item" : "items") : "صنف"}</Badge>
              )}
            </CardTitle>
            <Button variant="outline" size="sm" onClick={addItem} disabled={replaceItems.isPending} data-testid="button-add-menu-item"
              className="rounded-xl gap-1.5 text-xs font-bold border-primary/30 text-primary hover:bg-primary/5">
              <Plus className="h-3.5 w-3.5" /> {t("menu.addItem")}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-4 md:p-6">
          <fieldset disabled={replaceItems.isPending} className="min-w-0">
          {items.length === 0 ? (
            <button onClick={addItem}
              className="w-full rounded-2xl border-2 border-dashed border-primary/20 py-14 flex flex-col items-center gap-3 text-muted-foreground hover:bg-primary/5 hover:border-primary/40 transition-all">
              <div className="w-14 h-14 rounded-2xl bg-primary/8 flex items-center justify-center">
                <Plus className="h-7 w-7 text-primary/60" />
              </div>
              <p className="font-bold text-sm">{language === "en" ? "No items yet" : "لا توجد أصناف بعد"}</p>
              <p className="text-xs opacity-60">{language === "en" ? "Click to add the first item to your menu" : "اضغط لإضافة أول صنف في منيوك"}</p>
            </button>
          ) : (
            <div className="space-y-3">
              {items.map((item, idx) => {
                return (
                  <div key={item.id ?? `new-${idx}`} data-testid={`row-menu-item-${idx}`} className="rounded-2xl border-2 border-border/60 bg-background p-3 md:p-4 space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(150px,0.7fr)_auto] gap-2 md:gap-3 items-start">
                      <div className="space-y-1">
                        <span className="text-[11px] font-bold text-muted-foreground">{t("menu.itemName")} ({t("العربية")}) <span className="text-destructive">*</span></span>
                        <Input required data-testid={`input-menu-name-${idx}`} value={item.name} onChange={(e) => updateItem(idx, "name", e.target.value)}
                          className={cn("rounded-xl h-11 border-2 text-sm focus-visible:ring-primary", showErrors && !item.name.trim() && "border-destructive/60")} maxLength={100} />
                      </div>
                      <div className="space-y-1" dir="ltr">
                        <span className="text-[11px] font-bold text-muted-foreground" {...noTranslate}>{language === "en" ? "Name (English, optional)" : "الاسم بالإنجليزية (اختياري)"}</span>
                        <Input data-testid={`input-menu-name-en-${idx}`} value={item.nameEn} onChange={(e) => updateItem(idx, "nameEn", e.target.value)}
                          className="rounded-xl h-11 border-2 text-sm focus-visible:ring-primary" maxLength={100} />
                      </div>
                      <div className="space-y-1">
                        <span className="text-[11px] font-bold text-muted-foreground">{t("menu.price")} <span className="text-destructive">*</span></span>
                        <CurrencyPriceInput required fixedCurrencyCode="SAR" data-testid={`input-menu-price-${idx}`} value={item.price} currencyCode={item.currencyCode}
                          onValueChange={(value, code) => {
                            setItems((prev) => prev.map((row, rowIdx) => rowIdx === idx ? { ...row, price: value, currencyCode: code } : row));
                            setIsDirty(true);
                          }}
                          className={cn("rounded-xl h-11 min-w-0 border-2 text-sm font-bold text-left focus-visible:ring-primary", showErrors && (item.price.trim() === "" || !Number.isFinite(Number(item.price)) || Number(item.price) < 0 || Number(item.price) > 99999) && "border-destructive/60")} placeholder="0" />
                      </div>
                      <button type="button" onClick={() => removeItem(idx)} aria-label="حذف الصنف" data-testid={`button-remove-menu-item-${idx}`}
                        className="md:mt-5 h-11 w-full md:w-11 rounded-xl flex items-center justify-center gap-1.5 text-xs font-bold text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors">
                        <Trash2 className="h-4 w-4" /><span className="md:hidden">حذف الصنف</span>
                      </button>
                    </div>
                  </div>
                );
              })}
              <button onClick={addItem}
                className="w-full mt-1 h-10 rounded-xl border-2 border-dashed border-primary/20 text-xs font-bold text-primary/60 hover:text-primary hover:border-primary/40 hover:bg-primary/5 transition-all flex items-center justify-center gap-1.5">
                <Plus className="h-3.5 w-3.5" /> إضافة صنف آخر
              </button>
            </div>
          )}
          </fieldset>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3 sticky bottom-4 z-20 rounded-2xl border bg-background/95 p-3 pe-24 shadow-lg backdrop-blur">
        <Button onClick={handleSave} disabled={replaceItems.isPending || !isDirty} data-testid="button-save-menu"
          className="h-13 px-10 rounded-2xl font-bold text-base shadow-lg shadow-primary/25 gap-2">
          {replaceItems.isPending ? (
            <><Loader2 className="w-4 h-4 animate-spin" /> جاري الحفظ...</>
          ) : (
            <><Save className="h-4 w-4" /> حفظ المنيو</>
          )}
        </Button>
        {!isDirty && filledCount > 0 && (
          <span className="text-sm text-emerald-600 font-bold flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" /> المنيو محفوظ
          </span>
        )}
        {isDirty && <span className="text-sm text-amber-600 font-medium">لديك تغييرات غير محفوظة</span>}
      </div>
    </div>
  );
}
