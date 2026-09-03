import { useState, useRef, useEffect } from "react";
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
  type MealType,
  type OwnerAdItem,
} from "@workspace/api-client-react";
import { PasswordStrengthBar } from "@/components/admin-extensions";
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
  Save, Image as ImageIcon, Plus, CheckCircle2, PhoneCall, MapPin,
  Share2, TrendingUp, LayoutDashboard, UtensilsCrossed, UserCog, Eye,
  LogOut, Lock, Trash2, GalleryHorizontal, Upload, ChevronLeft,
  ChevronRight, Sparkles, X, ClipboardList, GripVertical,
  Building2, Calendar, ChevronDown, GitBranch, Clock, Mail, Phone, Star,
  Hash, Receipt, Edit3, ArrowLeft, ShieldCheck, ChevronsUpDown, Check,
  Megaphone, Camera, Loader2,
  Bell, MessageSquare, FileCheck, Send, Pencil,
} from "lucide-react";
import { useAuth, type Branch } from "@/lib/auth";
import { useSecureImageUpload } from "@/hooks/use-secure-image-upload";
import { ImageUploadButton } from "@/components/image-upload";
import { processImageForUpload } from "@/lib/image-process";
import { cn } from "@/lib/utils";

/* ─── Cuisine type options ─── */
const CUISINE_OPTIONS = [
  "عالمي",
  "سعودي", "إماراتي", "كويتي", "قطري", "بحريني", "عُماني",
  "سوري", "لبناني", "أردني", "فلسطيني", "عراقي",
  "يمني", "مصري", "مغربي", "تونسي", "جزائري", "ليبي", "سوداني", "موريتاني", "صومالي",
  "تركي", "إيراني", "أفغاني", "هندي", "باكستاني", "بنغلاديشي", "سريلانكي", "نيبالي",
  "آسيوي", "صيني", "ياباني", "كوري", "تايلندي", "فيتنامي",
  "إندونيسي", "ماليزي", "فلبيني", "سنغافوري", "منغولي", "أوزبكي",
  "إيطالي", "فرنسي", "إسباني", "يوناني", "بريطاني", "ألماني", "روسي",
  "برتغالي", "هولندي", "سويسري", "بولندي", "أوكراني", "صربي", "بلجيكي",
  "أمريكي", "مكسيكي", "برازيلي", "أرجنتيني", "كولومبي", "بيروفي", "كاريبي", "كندي",
  "إثيوبي", "نيجيري", "كيني", "جنوب أفريقي", "غاني",
  "أسترالي", "نيوزيلندي",
  "مأكولات بحرية", "مشويات", "بيتزا", "برجر", "ستيك", "سوشي",
  "حلويات", "معجنات", "قهوة مختصة", "فطور", "نباتي", "صحي",
] as const;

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
  onBranchAdded,
}: {
  branches: Branch[];
  onManageBranch: (id: number) => void;
  onLogout: () => void;
  onBranchAdded: () => void;
}) {
  const { data: profile, error: profileError, refetch: refetchProfile } = useGetOwnerProfile();
  const updateProfile = useUpdateOwnerProfile();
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
  const { data: ownerInvoices = [] } = useListOwnerInvoices();
  const { data: ownerAds = [] } = useListOwnerAds();
  const deleteOwnerAd = useDeleteOwnerAd();
  const updateOwnerAd = useUpdateOwnerAd();
  const [editingAdId, setEditingAdId] = useState<number | null>(null);
  const [adEditForm, setAdEditForm] = useState<{ title: string; description: string }>({ title: "", description: "" });
  const ownerQueryClient = useQueryClient();
  const markRead = useMarkMessageRead();
  const sendOwnerMessage = useSendOwnerMessage();
  const unreadCount = messages.filter((m) => !m.isRead).length;

  const [inboxOpen, setInboxOpen] = useState(false);
  const [inboxTab, setInboxTab] = useState<"messages" | "sent" | "invoices" | "ads">("messages");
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
  const [editForm, setEditForm] = useState({ name: "", phone: "", vatNumber: "", commercialRegNumber: "", commercialRegFileUrl: "" });
  const [showChangePwd, setShowChangePwd] = useState(false);

  const cityName = (cityId: number) =>
    cities?.find((c) => c.id === cityId)?.nameAr ?? `مدينة ${cityId}`;
  const kindLabel: Record<string, string> = { restaurant: "مطعم", cafe: "كافيه" };
  const statusColor = (s: string) =>
    s === "approved" ? "text-emerald-600 bg-emerald-50 border-emerald-200"
    : s === "rejected" ? "text-red-600 bg-red-50 border-red-200"
    : "text-amber-600 bg-amber-50 border-amber-200";
  const statusLabel = (s: string) =>
    s === "draft" ? "مسودة" : s === "approved" ? "معتمد" : s === "rejected" ? "مرفوض" : "قيد المراجعة";

  const openEdit = () => {
    setEditForm({
      name: profile?.name ?? "",
      phone: profile?.phone ?? "",
      vatNumber: profile?.vatNumber ?? "",
      commercialRegNumber: profile?.commercialRegNumber ?? "",
      commercialRegFileUrl: profile?.commercialRegFileUrl ?? "",
    });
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
      toast({ variant: "destructive", title: "رقم الجوال غير صالح", description: "أدخل رقماً سعودياً (05XXXXXXXX أو +9665XXXXXXXX)" }); return;
    }
    if (trimmedCrn && !/^\d{10}$/.test(trimmedCrn)) {
      toast({ variant: "destructive", title: "رقم السجل التجاري", description: "يجب أن يتكون من 10 أرقام" }); return;
    }

    updateProfile.mutate(
      {
        data: {
          name: trimmedName,
          phone: trimmedPhone || undefined,
          vatNumber: trimmedVat || undefined,
          commercialRegNumber: trimmedCrn || undefined,
          commercialRegFileUrl: editForm.commercialRegFileUrl || undefined,
        }
      },
      {
        onSuccess: () => {
          toast({ title: "تم الحفظ ✓" });
          setEditOpen(false);
          void refetchProfile();
        },
        onError: () => toast({ variant: "destructive", title: "خطأ في الحفظ" }),
      }
    );
  };

  return (
    <div className="space-y-6 pb-24" dir="rtl">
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
              <p className="text-sm text-muted-foreground font-medium mb-0.5">لوحة الإدارة الرئيسية</p>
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
                  {unreadCount > 9 ? "٩+" : unreadCount}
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
          { icon: Phone, label: "الجوال", value: profile?.phone ?? "—" },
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
          <AddBranchDialog
            trigger={
              <Button size="sm" variant="outline"
                className="gap-2 rounded-xl border-primary/30 text-primary hover:bg-primary/5">
                <Plus className="h-4 w-4" /> فرع جديد
              </Button>
            }
            onSuccess={onBranchAdded}
          />
        </div>

        {branches.length === 0 ? (
          <div className="rounded-[1.5rem] border-2 border-dashed border-border/60 bg-muted/20 p-10 text-center space-y-3">
            <Building2 className="h-10 w-10 text-muted-foreground/40 mx-auto" />
            <p className="font-bold text-muted-foreground">لا توجد فروع بعد</p>
            <p className="text-sm text-muted-foreground/70">أضف فرعك الأول للبدء في إدارة منشأتك</p>
            <AddBranchDialog
              trigger={
                <Button className="gap-2 rounded-xl mx-auto mt-2">
                  <Plus className="h-4 w-4" /> إضافة الفرع الأول
                </Button>
              }
              onSuccess={onBranchAdded}
            />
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
                  <img src={branch.logoUrl} alt={branch.name} className="w-12 h-12 rounded-xl object-cover shrink-0 border border-border/40" />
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
                    <span className="font-black text-base">{branch.name}</span>
                    <span className="text-xs text-muted-foreground font-medium">
                      {kindLabel[branch.kind] ?? branch.kind}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <span className="text-sm text-muted-foreground">{branch.cityNameAr ?? cityName(branch.cityId)}</span>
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
                        {new Date(branch.createdAt).toLocaleDateString("ar-SA", { year: "numeric", month: "short", day: "numeric" })}
                      </span>
                    )}
                    {branch.approvalStatus === "approved" && (() => {
                      const endsAt = branch.subscriptionEndsAt ? new Date(branch.subscriptionEndsAt) : null;
                      const isReallyActive = branch.subscriptionStatus === "active" && endsAt !== null && endsAt.getTime() >= Date.now();
                      return (
                        <>
                          <span className={`text-xs font-bold px-2 py-0.5 rounded-full border ${isReallyActive ? "text-emerald-600 bg-emerald-50 border-emerald-200" : "text-red-600 bg-red-50 border-red-200"}`}>
                            {isReallyActive ? "اشتراك نشط" : branch.subscriptionStatus === "active" ? "انتهى الاشتراك" : "غير مشترك"}
                          </span>
                          {endsAt && !isNaN(endsAt.getTime()) && (
                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {isReallyActive ? "ينتهي" : "انتهى"} {endsAt.toLocaleDateString("ar-SA", { year: "numeric", month: "short", day: "numeric" })}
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
                  {(branch.approvalStatus === "draft" || branch.approvalStatus === "rejected") && (
                    <button
                      onClick={() => {
                        if (!window.confirm(`هل تريد حذف فرع "${branch.name}"؟ لا يمكن التراجع عن هذا الإجراء.`)) return;
                        deleteOwnerBranchMut.mutate(
                          { branchId: branch.id },
                          {
                            onSuccess: () => {
                              toast({ title: "تم حذف الفرع ✓" });
                              onBranchAdded();
                            },
                            onError: (err) => {
                              const msg = (err as { message?: string }).message ?? "تعذّر حذف الفرع";
                              toast({ variant: "destructive", title: "خطأ", description: msg });
                            },
                          }
                        );
                      }}
                      disabled={deleteOwnerBranchMut.isPending}
                      className="text-[10px] font-bold text-red-500 hover:text-red-600 flex items-center justify-center gap-1 transition-colors disabled:opacity-50"
                      title="حذف الفرع"
                    >
                      <Trash2 className="h-3 w-3" />
                      حذف الفرع
                    </button>
                  )}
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
              يمكنك تعديل بيانات الحساب والسجل التجاري
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-2 max-h-[65dvh] overflow-y-auto pl-1">
            <div className="space-y-1.5">
              <Label className="font-bold text-sm">اسم الشركة / المؤسسة</Label>
              <Input value={editForm.name} onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                className="rounded-xl h-11 border-2 focus-visible:ring-primary" maxLength={100} />
            </div>
            <div className="space-y-1.5">
              <Label className="font-bold text-sm">رقم الجوال الرئيسي</Label>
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
                <Label className="font-bold text-sm">صورة السجل التجاري</Label>
                <ImageUploadButton
                  existingUrl={editForm.commercialRegFileUrl || undefined}
                  onUploaded={(url: string) => setEditForm((f) => ({ ...f, commercialRegFileUrl: url }))}
                  onRemove={() => setEditForm((f) => ({ ...f, commercialRegFileUrl: "" }))}
                />
              </div>
            </div>
            <Button onClick={handleSaveProfile} disabled={updateProfile.isPending || !editForm.name.trim()}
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
                  { value: "invoices" as const, icon: <FileCheck className="h-3.5 w-3.5 shrink-0" />,      label: "الفواتير",  badge: <span className={cn("w-5 h-5 rounded-full text-[10px] font-black flex items-center justify-center shrink-0", inboxTab === "invoices" ? "bg-white/20 text-white" : "bg-muted-foreground/20 text-foreground/70")}>{ownerInvoices.length}</span> },
                  { value: "ads"      as const, icon: <Megaphone className="h-3.5 w-3.5 shrink-0" />,      label: "إعلاناتي", badge: <span className={cn("w-5 h-5 rounded-full text-[10px] font-black flex items-center justify-center shrink-0", inboxTab === "ads" ? "bg-white/20 text-white" : "bg-muted-foreground/20 text-foreground/70")}>{ownerAds.length}</span> },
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
                      const unread = messages.filter((m) => !m.isRead);
                      Promise.all(
                        unread.map((m) => markRead.mutateAsync({ messageId: m.id }))
                      ).then(() => void refetchMessages()).catch(() => {});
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
                    <option key={b.id} value={String(b.id)}>{b.name}</option>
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
                          onError: () => toast({ variant: "destructive", title: "خطأ في الإرسال" }),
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
                          { onSuccess: () => { void refetchMessages(); } }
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
                        {new Date(msg.createdAt).toLocaleDateString("ar-SA")}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed pr-4 line-clamp-3">{msg.body}</p>
                    <div className="flex items-center gap-1 pr-4 pt-0.5">
                      <Building2 className="h-3 w-3 text-muted-foreground/50" />
                      <span className="text-xs text-muted-foreground">{msg.restaurantName}</span>
                      {!msg.isRead && <span className="text-[10px] text-primary font-bold mr-auto">اضغط للقراءة</span>}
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
                        {new Date(msg.createdAt).toLocaleDateString("ar-SA")}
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
              ) : inboxTab === "ads" ? (
                ownerAds.length === 0 ? (
                  <div className="text-center py-12 space-y-2">
                    <Megaphone className="h-10 w-10 text-muted-foreground/30 mx-auto" />
                    <p className="text-muted-foreground font-bold">لا يوجد إعلانات بعد</p>
                    <p className="text-xs text-muted-foreground/70">ستظهر هنا طلبات الإعلانات التي رفعتها</p>
                  </div>
                ) : ownerAds.map((ad: OwnerAdItem) => {
                  const adStatusLabel: Record<string, string> = { active: "نشط", paused: "موقوف", expired: "منتهي", pending: "قيد المراجعة", rejected: "مرفوض" };
                  const adStatusColor: Record<string, string> = {
                    active: "bg-emerald-100 text-emerald-700",
                    paused: "bg-amber-100 text-amber-700",
                    expired: "bg-gray-100 text-gray-600",
                    pending: "bg-blue-100 text-blue-700",
                    rejected: "bg-red-100 text-red-700",
                  };
                  const canDelete = ad.status !== "active";
                  const canEdit = ad.status === "paused" || ad.status === "pending";
                  const isEditingThis = editingAdId === ad.id;
                  return (
                    <div key={ad.id} className="rounded-2xl border bg-card p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={cn("text-[10px] font-black px-2 py-0.5 rounded-full", adStatusColor[ad.status] ?? "bg-gray-100 text-gray-600")}>
                              {adStatusLabel[ad.status] ?? ad.status}
                            </span>
                            <span className="text-xs text-muted-foreground truncate">{ad.restaurantName}</span>
                          </div>
                          <p className="font-bold text-sm truncate">{ad.title}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                            {new Date(ad.createdAt).toLocaleDateString("ar-SA")}
                          </span>
                          {canEdit && !isEditingThis && (
                            <button
                              onClick={() => { setEditingAdId(ad.id); setAdEditForm({ title: ad.title ?? "", description: ad.description ?? "" }); }}
                              className="w-7 h-7 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-600 flex items-center justify-center transition-colors"
                              title="تعديل الإعلان"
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
                          <div className="flex gap-2 pt-1">
                            <button
                              onClick={() => {
                                updateOwnerAd.mutate(
                                  { adId: ad.id, data: { title: adEditForm.title, description: adEditForm.description } },
                                  {
                                    onSuccess: () => { void ownerQueryClient.invalidateQueries({ queryKey: getListOwnerAdsQueryKey() }); setEditingAdId(null); toast({ title: "تم تعديل الإعلان" }); },
                                    onError: (err: unknown) => toast({ variant: "destructive", title: (err as { response?: { data?: { error?: string } } })?.response?.data?.error ?? "تعذّر تعديل الإعلان" }),
                                  }
                                );
                              }}
                              disabled={updateOwnerAd.isPending || !adEditForm.title.trim()}
                              className="flex-1 rounded-xl bg-primary text-primary-foreground text-sm font-bold py-2 disabled:opacity-40"
                            >حفظ</button>
                            <button onClick={() => setEditingAdId(null)} className="rounded-xl border px-4 py-2 text-sm font-bold hover:bg-muted">إلغاء</button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {ad.description && <p className="text-xs text-muted-foreground line-clamp-2">{ad.description}</p>}
                          <div className="flex items-center gap-3 text-[11px] text-muted-foreground pt-1">
                            <span>{new Date(ad.startDate).toLocaleDateString("ar-SA")} — {new Date(ad.endDate).toLocaleDateString("ar-SA")}</span>
                            <span className="font-bold text-foreground">{ad.price} ريال</span>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              ) : (
                ownerInvoices.length === 0 ? (
                  <div className="text-center py-12 space-y-2">
                    <Receipt className="h-10 w-10 text-muted-foreground/30 mx-auto" />
                    <p className="text-muted-foreground font-bold">لا يوجد فواتير بعد</p>
                    <p className="text-xs text-muted-foreground/70">ستظهر هنا فواتير الاشتراكات والإعلانات</p>
                  </div>
                ) : ownerInvoices.map((inv) => (
                  <div key={`${inv.type}-${inv.id}`} className="rounded-2xl border bg-card p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={cn(
                            "text-[10px] font-black px-2 py-0.5 rounded-full",
                            inv.type === "subscription" ? "bg-blue-100 text-blue-700" : "bg-rose-100 text-rose-700"
                          )}>
                            {inv.type === "subscription" ? "اشتراك" : "إعلان"}
                          </span>
                          <span className="text-xs text-muted-foreground truncate">{inv.restaurantName}</span>
                        </div>
                        <p className="font-bold text-sm">
                          {inv.notes || (inv.type === "subscription" ? "فاتورة اشتراك" : "فاتورة إعلان")}
                        </p>
                      </div>
                      <div className="text-left shrink-0">
                        <p className="font-black text-lg">{Number.isFinite(Number(inv.amount)) ? Number(inv.amount).toLocaleString("ar-SA", { minimumFractionDigits: 0, maximumFractionDigits: 2 }) : "—"} <span className="text-xs font-bold">ر.س</span></p>
                        <span className={cn(
                          "text-[10px] font-bold px-2 py-0.5 rounded-full block text-center mt-0.5",
                          inv.status === "paid" ? "bg-emerald-100 text-emerald-700"
                          : inv.status === "cancelled" ? "bg-gray-100 text-gray-500"
                          : "bg-amber-100 text-amber-700"
                        )}>
                          {inv.status === "paid" ? "مدفوعة" : inv.status === "cancelled" ? "ملغاة" : "معلقة"}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-muted-foreground pt-1.5 border-t">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        الاستحقاق: {(() => { const d = new Date(inv.dueDate); return isNaN(d.getTime()) ? "—" : d.toLocaleDateString("ar-SA"); })()}
                      </span>
                      {inv.paidAt && (
                        <span className="flex items-center gap-1 text-emerald-600">
                          <CheckCircle2 className="h-3 w-3" />
                          مدفوع {(() => { const d = new Date(inv.paidAt); return isNaN(d.getTime()) ? "—" : d.toLocaleDateString("ar-SA"); })()}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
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
}: {
  branches: Branch[];
  activeBranchId: number;
  onSelect: (id: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const active = branches.find((b) => b.id === activeBranchId);
  const { refetch, clearActiveBranch } = useAuth();

  return (
    <div className="relative" dir="rtl">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-xl border border-border/60 bg-background px-3 py-2 text-sm font-bold hover:bg-muted/50 transition-colors"
      >
        <Building2 className="h-4 w-4 text-primary" />
        <span className="max-w-[120px] truncate">{active?.name ?? "اختر فرع"}</span>
        <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute top-full mt-2 right-0 z-20 w-56 rounded-2xl border bg-card shadow-xl shadow-black/10 overflow-hidden">
            <div className="p-1.5 space-y-0.5">
              <button
                onClick={() => { clearActiveBranch(); setOpen(false); }}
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
                  <span className="truncate">{b.name}</span>
                  {b.approvalStatus === "pending" && <Clock className="h-3.5 w-3.5 shrink-0 opacity-70" />}
                </button>
              ))}
            </div>
            <div className="border-t p-1.5">
              <AddBranchDialog
                trigger={
                  <button
                    className="w-full text-right flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold text-primary hover:bg-primary/10 transition-colors"
                    onClick={() => setOpen(false)}
                  >
                    <Plus className="h-4 w-4 shrink-0" />
                    إضافة فرع جديد
                  </button>
                }
                onSuccess={() => void refetch()}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/* ================================================================== */
/* ADD BRANCH DIALOG — simplified (only basic info, no approval yet)    */
/* ================================================================== */
function AddBranchDialog({ trigger, onSuccess }: { trigger: React.ReactNode; onSuccess?: () => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: "",
    cityId: "",
    kind: "restaurant" as "restaurant" | "cafe",
    phone: "",
    commercialRegNumber: "",
    commercialRegName: "",
    venueType: "standalone" as "standalone" | "hotel",
  });
  const [crFileUrl, setCrFileUrl] = useState("");
  const [shopLicenseUrl, setShopLicenseUrl] = useState("");
  const { data: cities } = useListCities();
  const createBranch = useCreateOwnerBranch();
  const { toast } = useToast();

  const resetForm = () => {
    setForm({ name: "", cityId: "", kind: "restaurant", phone: "", commercialRegNumber: "", commercialRegName: "", venueType: "standalone" });
    setCrFileUrl("");
    setShopLicenseUrl("");
  };

  const handleSubmit = () => {
    const trimmedName  = form.name.trim();
    const trimmedPhone = form.phone.trim().replace(/\s/g, "");
    const trimmedCR    = form.commercialRegNumber.trim();

    if (!trimmedName || !form.cityId) {
      toast({ variant: "destructive", title: "خطأ", description: "اسم الفرع والمدينة مطلوبان" });
      return;
    }
    if (!trimmedPhone) {
      toast({ variant: "destructive", title: "خطأ", description: "رقم الجوال / واتساب مطلوب" });
      return;
    }
    if (!/^(05\d{8}|\+9665\d{8})$/.test(trimmedPhone)) {
      toast({ variant: "destructive", title: "رقم هاتف غير صالح", description: "أدخل رقماً سعودياً صحيحاً (مثال: 05XXXXXXXX أو +9665XXXXXXXX)" });
      return;
    }
    if (!trimmedCR || trimmedCR.length !== 10) {
      toast({ variant: "destructive", title: "رقم السجل التجاري غير صالح", description: "يجب أن يكون رقم السجل التجاري 10 أرقام" });
      return;
    }
    if (!crFileUrl) {
      toast({ variant: "destructive", title: "خطأ", description: "يرجى رفع صورة السجل التجاري للفرع" });
      return;
    }
    if (createBranch.isPending) return;
    createBranch.mutate(
      {
        data: {
          name: trimmedName,
          cityId: parseInt(form.cityId),
          kind: form.kind,
          phone: trimmedPhone,
          commercialRegImageUrl: crFileUrl,
          commercialRegNumber: trimmedCR,
          venueType: form.venueType,
          ...(form.commercialRegName.trim() ? { commercialRegName: form.commercialRegName.trim() } : {}),
          ...(shopLicenseUrl ? { shopLicenseImageUrl: shopLicenseUrl } : {}),
        },
      },
      {
        onSuccess: () => {
          toast({ title: "تم إنشاء الفرع ✓", description: "يمكنك الآن إكمال إعداده ثم إرسال طلب الاعتماد" });
          setOpen(false);
          resetForm();
          onSuccess?.();
        },
        onError: () => toast({ variant: "destructive", title: "خطأ", description: "تعذّر إرسال طلب الفرع" }),
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent
        className="w-[calc(100vw-2rem)] max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[1.5rem] p-4 sm:p-6"
        dir="rtl"
      >
        <DialogHeader>
          <DialogTitle className="font-black text-xl flex items-center gap-2">
            <GitBranch className="h-5 w-5 text-primary" />
            إضافة فرع جديد
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 mt-2">
          <div className="space-y-1.5">
            <Label className="font-bold text-sm">اسم الفرع <span className="text-destructive">*</span></Label>
            <Input
              placeholder="مثال: فرع الرياض"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="rounded-xl h-11 border-2 focus-visible:ring-primary"
              maxLength={100}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="font-bold text-sm">المدينة <span className="text-destructive">*</span></Label>
              <Select value={form.cityId} onValueChange={(v) => setForm((f) => ({ ...f, cityId: v }))}>
                <SelectTrigger className="rounded-xl h-11 border-2 focus:ring-primary">
                  <SelectValue placeholder="اختر المدينة" />
                </SelectTrigger>
                <SelectContent>
                  {cities?.filter((c) => c.isActive).map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.nameAr}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="font-bold text-sm">نوع المنشأة</Label>
              <Select value={form.kind} onValueChange={(v) => setForm((f) => ({ ...f, kind: v as "restaurant" | "cafe" }))}>
                <SelectTrigger className="rounded-xl h-11 border-2 focus:ring-primary">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="restaurant">مطعم</SelectItem>
                  <SelectItem value="cafe">كافيه</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="font-bold text-sm">نوع الموقع</Label>
            <Select value={form.venueType} onValueChange={(v) => setForm((f) => ({ ...f, venueType: v as "standalone" | "hotel" }))}>
              <SelectTrigger className="rounded-xl h-11 border-2 focus:ring-primary">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="standalone">مستقل</SelectItem>
                <SelectItem value="hotel">داخل فندق</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="font-bold text-sm">رقم الجوال / واتساب <span className="text-destructive">*</span></Label>
            <Input
              placeholder="05XXXXXXXX"
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              className="rounded-xl h-11 border-2 focus-visible:ring-primary"
              dir="ltr"
              maxLength={15}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="font-bold text-sm">رقم السجل التجاري <span className="text-destructive">*</span></Label>
            <Input
              placeholder="10XXXXXXXX"
              value={form.commercialRegNumber}
              onChange={(e) => setForm((f) => ({ ...f, commercialRegNumber: e.target.value.replace(/\D/g, "").slice(0, 10) }))}
              className="rounded-xl h-11 border-2 focus-visible:ring-primary"
              dir="ltr"
              inputMode="numeric"
              maxLength={10}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="font-bold text-sm">اسم السجل التجاري <span className="text-xs font-normal text-muted-foreground">(اختياري)</span></Label>
            <Input
              placeholder="الاسم كما في السجل التجاري"
              value={form.commercialRegName}
              onChange={(e) => setForm((f) => ({ ...f, commercialRegName: e.target.value }))}
              className="rounded-xl h-11 border-2 focus-visible:ring-primary"
              maxLength={100}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="font-bold text-sm flex items-center gap-1.5">
              صورة السجل التجاري <span className="text-destructive">*</span>
            </Label>
            <ImageUploadButton
              onUploaded={setCrFileUrl}
              existingUrl={crFileUrl}
              onRemove={() => setCrFileUrl("")}
              required
            />
            <p className="text-[11px] text-muted-foreground/70 leading-4">إلزامي لتوثيق الفرع والتحقق من تبعيته قانونياً</p>
          </div>
          <div className="space-y-1.5">
            <Label className="font-bold text-sm flex items-center gap-1.5">
              صورة رخصة المحل <span className="text-xs font-normal text-muted-foreground">(اختياري)</span>
            </Label>
            <ImageUploadButton
              onUploaded={setShopLicenseUrl}
              existingUrl={shopLicenseUrl}
              onRemove={() => setShopLicenseUrl("")}
            />
            <p className="text-[11px] text-muted-foreground/70 leading-4">رخصة البلدية — يمكن رفعها لاحقاً من صفحة الإعدادات</p>
          </div>
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-start gap-2 text-sm text-amber-700">
            <Clock className="h-4 w-4 mt-0.5 shrink-0" />
            <span>سيُحفظ الفرع كمسودة — أكمل الإعداد ثم أرسل طلب الاعتماد للإدارة.</span>
          </div>
          <Button
            onClick={handleSubmit}
            disabled={createBranch.isPending}
            className="w-full h-12 rounded-xl font-bold text-base gap-2"
          >
            {createBranch.isPending ? (
              <><div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> جاري الإرسال...</>
            ) : (
              <><Plus className="h-4 w-4" /> إنشاء الفرع</>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function AddAdDialog({ branchId, trigger, onSuccess }: { branchId: number; trigger: React.ReactNode; onSuccess?: () => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    title: "",
    description: "",
    startDate: "",
    endDate: "",
  });
  const [imageUrl, setImageUrl] = useState("");
  const createAd = useCreateOwnerAd();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const resetForm = () => {
    setForm({ title: "", description: "", startDate: "", endDate: "" });
    setImageUrl("");
  };

  const handleSubmit = () => {
    const trimmedTitle = form.title.trim();
    const startTs = form.startDate ? new Date(form.startDate).getTime() : NaN;
    const endTs = form.endDate ? new Date(form.endDate).getTime() : NaN;

    if (!trimmedTitle || !form.startDate || !form.endDate) {
      toast({ variant: "destructive", title: "خطأ", description: "عنوان الإعلان وتاريخي البداية والنهاية مطلوبة" });
      return;
    }
    if (!imageUrl) {
      toast({ variant: "destructive", title: "خطأ", description: "يرجى رفع صورة الإعلان" });
      return;
    }
    if (!Number.isFinite(startTs) || !Number.isFinite(endTs)) {
      toast({ variant: "destructive", title: "تاريخ غير صالح", description: "يرجى إدخال تواريخ صحيحة" });
      return;
    }
    if (endTs < startTs) {
      toast({ variant: "destructive", title: "خطأ في التواريخ", description: "تاريخ الانتهاء يجب أن يكون بعد تاريخ البداية" });
      return;
    }
    // Start date must not be earlier than today
    const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
    if (startTs < todayStart.getTime()) {
      toast({ variant: "destructive", title: "تاريخ البداية غير صالح", description: "يجب أن يكون تاريخ البداية اليوم أو لاحقاً" });
      return;
    }
    createAd.mutate(
      {
        branchId,
        data: {
          imageUrl,
          title: trimmedTitle,
          description: form.description.trim() || undefined,
          startDate: new Date(form.startDate).toISOString(),
          endDate: new Date(form.endDate).toISOString(),
        },
      },
      {
        onSuccess: () => {
          toast({ title: "تم إرسال الإعلان ✓", description: "سيظهر الإعلان بعد مراجعة الإدارة وتفعيله" });
          void queryClient.invalidateQueries({ queryKey: getListOwnerAdsQueryKey() });
          setOpen(false);
          resetForm();
          onSuccess?.();
        },
        onError: () => toast({ variant: "destructive", title: "خطأ", description: "تعذّر إرسال الإعلان" }),
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="rounded-[1.5rem] max-w-md" dir="rtl">
        <DialogHeader>
          <DialogTitle className="font-black text-xl flex items-center gap-2">
            <Megaphone className="h-5 w-5 text-primary" />
            إضافة إعلان
          </DialogTitle>
          <DialogDescription>سيتم مراجعة الإعلان من قبل الإدارة قبل ظهوره للزوار</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 mt-2">
          <div className="space-y-1.5">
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
            <Label className="font-bold text-sm">وصف الإعلان</Label>
            <Input
              placeholder="تفاصيل إضافية عن الإعلان"
              value={form.description}
              maxLength={300}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value.slice(0, 300) }))}
              className="rounded-xl h-11 border-2 focus-visible:ring-primary"
            />
            {form.description.length > 200 && (
              <p className="text-[10px] text-muted-foreground text-left">{form.description.length}/300</p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="font-bold text-sm">تاريخ البداية <span className="text-destructive">*</span></Label>
              <Input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
                className="rounded-xl h-11 border-2 focus-visible:ring-primary"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="font-bold text-sm">تاريخ النهاية <span className="text-destructive">*</span></Label>
              <Input
                type="date"
                value={form.endDate}
                onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
                className="rounded-xl h-11 border-2 focus-visible:ring-primary"
              />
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
export default function OwnerDashboard() {
  const { user, logout, activeBranchId, setActiveBranchId, clearActiveBranch, refetch } = useAuth();
  const [, navigate] = useLocation();
  const restaurantId = activeBranchId ?? 0;

  const { data: restaurant, isLoading } = useGetRestaurant(restaurantId, {
    query: { enabled: restaurantId > 0, queryKey: getGetRestaurantQueryKey(restaurantId) },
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
  const [cuisinePopoverOpen, setCuisinePopoverOpen] = useState(false);
  const tomorrow = (() => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + 1); return d; })();
  const endOfMonthDate = new Date(tomorrow.getFullYear(), tomorrow.getMonth() + 1, 0);
  const daysUntilEndOfMonth = (() => {
    const eom = new Date(tomorrow.getFullYear(), tomorrow.getMonth() + 1, 0); eom.setHours(0, 0, 0, 0);
    return Math.max(1, Math.round((eom.getTime() - tomorrow.getTime()) / 86400000) + 1);
  })();
  const [subscriptionDays, setSubscriptionDays] = useState(() => {
    const tom = new Date(); tom.setHours(0, 0, 0, 0); tom.setDate(tom.getDate() + 1);
    const eom = new Date(tom.getFullYear(), tom.getMonth() + 1, 0); eom.setHours(0, 0, 0, 0);
    return Math.max(1, Math.round((eom.getTime() - tom.getTime()) / 86400000) + 1);
  });
  const [confirmPending, setConfirmPending] = useState(false);
  const [activationResult, setActivationResult] = useState<{ startsAt: string; endsAt: string; days: number } | null>(null);
  const subscriptionDailyRate = Number(localStorage.getItem("subscriptionDailyRate") ?? "25") || 25;

  // All useState/useRef MUST be above any early returns (Rules of Hooks)
  const updateBranchProfile = useUpdateOwnerBranchProfile();
  const [profileForm, setProfileForm] = useState({
    name: "",
    summary: "",
    phone: "",
    googleMapsUrl: "",
    cuisineType: "",
    venueType: "standalone" as "standalone" | "hotel",
    latitude: "",
    longitude: "",
    cityId: 0,
  });
  const [logoUrl, setLogoUrl] = useState("");
  const [editCrFileUrl, setEditCrFileUrl] = useState("");
  const [profileErrors, setProfileErrors] = useState<Record<string, boolean>>({});
  const isInit = useRef(false);

  // Reset init flag when the active branch changes so the new branch data is picked up
  useEffect(() => {
    isInit.current = false;
  }, [restaurantId]);

  // Initialize profile form from server data once (and whenever restaurantId changes)
  useEffect(() => {
    if (restaurant && !isInit.current) {
      setProfileForm({
        name: restaurant.name || "",
        summary: restaurant.summary || "",
        phone: restaurant.phone || "",
        googleMapsUrl: restaurant.googleMapsUrl || "",
        cuisineType: restaurant.cuisineType || "",
        venueType: (restaurant.venueType as "standalone" | "hotel") || "standalone",
        latitude: restaurant.latitude || "",
        longitude: restaurant.longitude || "",
        cityId: restaurant.cityId || 0,
      });
      setLogoUrl(restaurant.logoUrl || "");
      setEditCrFileUrl(restaurant.commercialRegImageUrl || "");
      isInit.current = true;
    }
  }, [restaurant]);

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
      const msg = (error as { response?: { data?: { error?: string } } })?.response?.data?.error ?? "";
      if (msg.includes("نشط بالفعل")) {
        toast({ variant: "destructive", title: "الاشتراك نشط", description: "الاشتراك الحالي لم ينته بعد. لا يمكن إرسال طلب جديد حتى يقترب الانتهاء." });
      } else {
        toast({ variant: "destructive", title: "طلب قيد المراجعة", description: "يوجد طلب تجديد اشتراك قيد المراجعة. يرجى انتظار معالجة الطلب الحالي." });
      }
      return;
    }
    toast({ variant: "destructive", title: "خطأ", description: "تعذّر تحديث الاشتراك، حاول مرة أخرى" });
  };

  // Show main account dashboard if no branch is selected
  if (!activeBranchId && user) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-8">
        <MainAccountDashboard
          branches={user.branches}
          onManageBranch={setActiveBranchId}
          onLogout={() => { void handleLogout(); }}
          onBranchAdded={() => void refetch()}
        />
      </div>
    );
  }
  const handleProfileSave = () => {
    const trimmedPhone = profileForm.phone.trim().replace(/\s/g, "");
    const trimmedMap   = profileForm.googleMapsUrl.trim();
    const trimmedSummary = profileForm.summary.trim();
    const errors: Record<string, boolean> = {};

    if (!profileForm.cuisineType) errors.cuisineType = true;

    if (trimmedPhone && !/^(05\d{8}|\+9665\d{8})$/.test(trimmedPhone)) errors.phone = true;

    if (trimmedMap && !/^https:\/\/(maps\.google\.com|goo\.gl\/maps|maps\.app\.goo\.gl)/.test(trimmedMap)) errors.googleMapsUrl = true;

    if (trimmedSummary.length > 500) errors.summary = true;

    if (Object.keys(errors).length > 0) {
      setProfileErrors(errors);
      const messages: string[] = [];
      if (errors.cuisineType)   messages.push("نوع المطبخ مطلوب");
      if (errors.phone)         messages.push("رقم الهاتف غير صالح (مثال: 05xxxxxxxx)");
      if (errors.googleMapsUrl) messages.push("رابط الخريطة غير صالح (يجب أن يكون من Google Maps)");
      if (errors.summary)       messages.push("الوصف يجب ألا يتجاوز 500 حرف");
      toast({ variant: "destructive", title: "يرجى تصحيح البيانات", description: messages.join(" • ") });
      return;
    }
    setProfileErrors({});
    updateBranchProfile.mutate(
      { branchId: restaurantId, data: {
        name: profileForm.name.trim() || undefined,
        summary: trimmedSummary || undefined,
        phone: trimmedPhone || undefined,
        googleMapsUrl: trimmedMap || undefined,
        logoUrl: logoUrl || undefined,
        commercialRegImageUrl: editCrFileUrl || undefined,
        cuisineType: profileForm.cuisineType || undefined,
        venueType: profileForm.venueType,
        latitude: profileForm.latitude.trim() || undefined,
        longitude: profileForm.longitude.trim() || undefined,
        cityId: profileForm.cityId || undefined,
      }},
      {
        onSuccess: () => {
          void queryClient.invalidateQueries({ queryKey: getGetRestaurantQueryKey(restaurantId) });
          void queryClient.invalidateQueries({ queryKey: getGetOwnerBranchQueryKey(restaurantId) });
          void refetch();
          toast({ title: "تم الحفظ ✓", description: "تم تحديث البيانات بنجاح" });
        },
        onError: () => toast({ variant: "destructive", title: "خطأ", description: "فشل حفظ البيانات" }),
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
            onClick={clearActiveBranch}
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
  const isSetupComplete = !!restaurant.logoUrl;
  const _subEndsAt        = restaurant.subscriptionEndsAt ? new Date(restaurant.subscriptionEndsAt) : null;
  const isReallyActive    = isActive && _subEndsAt !== null && _subEndsAt.getTime() >= Date.now();

  /* ── Header card (shared between wizard and normal dashboard) ── */
  const headerEl = (
    <div className="relative overflow-hidden rounded-[2rem] bg-[linear-gradient(135deg,hsl(var(--primary)/0.15),hsl(var(--primary)/0.06)_40%,hsl(var(--background))_100%)] border shadow-[0_16px_50px_-25px_hsl(var(--primary)/0.4)] p-6 md:p-8">
      <div className="absolute -top-10 left-10 h-32 w-32 rounded-full bg-primary/10 blur-3xl" />
      <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <button
              onClick={clearActiveBranch}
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
                onSelect={setActiveBranchId}
              />
            )}
          </div>
          <div className="flex items-center gap-4">
            {restaurant.logoUrl ? (
              <img src={restaurant.logoUrl} alt={restaurant.name ?? ""} className="w-14 h-14 rounded-2xl object-cover border border-border/40 shadow-sm shrink-0" />
            ) : null}
            <div>
              <h1 className="text-3xl font-black tracking-tight">{restaurant.name}</h1>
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
          <AddAdDialog
            branchId={restaurantId}
            trigger={
              <Button variant="outline" size="sm" disabled={isNotApproved} className="gap-2 rounded-xl text-primary border-primary/30 hover:border-primary/60 hover:bg-primary/5 disabled:opacity-50 disabled:cursor-not-allowed">
                <Megaphone className="h-4 w-4" /> اضافة اعلان
              </Button>
            }
          />
          <Button variant="outline" size="sm" onClick={() => { void handleLogout(); }}
            className="gap-2 rounded-xl text-muted-foreground hover:text-destructive hover:border-destructive/40">
            <LogOut className="h-4 w-4" /> خروج
          </Button>
        </div>
        <div className={`flex items-center gap-4 rounded-2xl border px-5 py-4 bg-card/80 backdrop-blur shadow-sm shrink-0 ${isPendingApproval ? "border-amber-200" : isActive ? "border-emerald-200" : "border-destructive/20"}`}>
          <div className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${isPendingApproval ? "bg-amber-100 text-amber-600" : isActive ? "bg-emerald-100 text-emerald-600" : "bg-destructive/10 text-destructive"}`}>
            {isPendingApproval ? <Clock className="w-6 h-6" /> : <CheckCircle2 className="w-6 h-6" />}
          </div>
          <div>
            <div className="text-xs text-muted-foreground font-medium">حالة الاشتراك</div>
            <div className={`font-black text-lg ${isPendingApproval ? "text-amber-600" : isActive ? "text-emerald-600" : "text-destructive"}`}>
              {isPendingApproval ? "معلقة" : isActive ? "نشط" : "غير مشترك"}
            </div>
          </div>
          {isActive && !isPendingApproval && restaurant.subscriptionEndsAt && (() => {
            const endsAt = new Date(restaurant.subscriptionEndsAt);
            const daysLeft = Math.ceil((endsAt.getTime() - Date.now()) / 86400000);
            const isExpired = daysLeft < 0;
            return (
              <div className="text-xs text-muted-foreground border-r border-border pr-4 mr-1">
                <span className="block">{isExpired ? "انتهى في" : "ينتهي في"}</span>
                <span className={`font-bold ${isExpired ? "text-destructive" : "text-foreground"}`}>{endsAt.toLocaleDateString("ar-SA")}</span>
                {isExpired ? (
                  <span className="block font-bold mt-0.5 text-destructive">انتهى الاشتراك</span>
                ) : daysLeft === 0 ? (
                  <span className="block font-bold mt-0.5 text-amber-600">ينتهي اليوم</span>
                ) : (
                  <span className={`block font-bold mt-0.5 ${daysLeft <= 7 ? "text-amber-600" : "text-emerald-600"}`}>
                    {daysLeft} يوم متبقي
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
          <div className="flex items-center gap-1.5 border-r border-border pr-4 mr-1">
            <input
              type="number"
              min={1}
              max={daysUntilEndOfMonth}
              value={subscriptionDays}
              onChange={(e) => setSubscriptionDays(Math.min(daysUntilEndOfMonth, Math.max(1, Number(e.target.value) || 1)))}
              disabled={isPendingApproval}
              className="h-9 w-12 rounded-xl border-2 border-border bg-white px-1 text-center text-xs font-black focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-50"
              title={`عدد الأيام (الحد الأقصى ${daysUntilEndOfMonth} يوم حتى نهاية الشهر)`}
            />
            <button
              onClick={() => { setConfirmPending(true); setActivationResult(null); }}
              disabled={updateOwnSubscription.isPending || isNotApproved || isReallyActive || isPendingApproval}
              title={isReallyActive ? "الاشتراك نشط بالفعل" : isPendingApproval ? "طلبك قيد المراجعة" : undefined}
              className="h-9 px-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-black transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
            >
              <Bell className="h-3 w-3" /> طلب اشتراك
            </button>
            <button
              onClick={() => {
                updateOwnSubscription.mutate(
                  { branchId: restaurantId, data: { action: "stop" } },
                  {
                    onSuccess: () => {
                      void queryClient.invalidateQueries({ queryKey: getGetRestaurantQueryKey(restaurantId) });
                      toast({ title: "تم الإيقاف", description: "تم إيقاف الاشتراك" });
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

      {/* ── Step 1: Confirm subscription request ── */}
      {confirmPending && !activationResult && (
        <div className="rounded-2xl border-2 border-amber-200 bg-amber-50 p-5 flex items-start gap-4 animate-in fade-in slide-in-from-bottom-2 duration-300" dir="rtl">
          <div className="w-11 h-11 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
            <Bell className="h-5 w-5 text-amber-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-black text-amber-800 text-base">تأكيد إرسال طلب الاشتراك</p>
            <p className="text-xs text-amber-700 mt-1 leading-relaxed">سيُرسَل طلبك للإدارة المركزية وسيُفعَّل الاشتراك بعد موافقتهم</p>
            <div className="mt-3 space-y-1">
              <div className="flex items-center gap-2 text-sm text-amber-700">
                <span className="font-bold">المدة المطلوبة:</span>
                <span>{subscriptionDays} {subscriptionDays === 1 ? "يوم" : "أيام"}</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-amber-700">
                <span className="font-bold">من:</span>
                <span>{tomorrow.toLocaleDateString("ar-SA", { year: "numeric", month: "long", day: "numeric" })}</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-amber-700">
                <span className="font-bold">إلى:</span>
                <span>{new Date(tomorrow.getTime() + subscriptionDays * 86400000).toLocaleDateString("ar-SA", { year: "numeric", month: "long", day: "numeric" })}</span>
              </div>
              <div className="mt-2 pt-2 border-t border-amber-200 space-y-1">
                <div className="flex items-center gap-2 text-sm text-amber-700">
                  <span className="font-bold">سعر اليوم:</span>
                  <span>{subscriptionDailyRate} ر.س</span>
                </div>
                {subscriptionDays > 1 && (
                  <div className="flex items-center gap-2 text-sm text-amber-700">
                    <span className="font-bold">الحساب:</span>
                    <span>{subscriptionDailyRate} × {subscriptionDays} يوم</span>
                  </div>
                )}
                <div className="flex items-center gap-2 text-base text-amber-800">
                  <span className="font-black">الإجمالي:</span>
                  <span className="font-black text-lg">{subscriptionDailyRate * subscriptionDays} ر.س</span>
                </div>
              </div>
              <p className="mt-2 text-xs text-amber-600 bg-amber-100 rounded-lg px-3 py-1.5 leading-relaxed">
                ينتهي الاشتراك بنهاية الشهر الحالي ليتزامن مع دورة إصدار الفواتير
              </p>
            </div>
            <div className="flex gap-2 mt-3">
              <button
                onClick={() => {
                  updateOwnSubscription.mutate(
                    { branchId: restaurantId, data: { action: "extend", days: subscriptionDays } },
                    {
                      onSuccess: () => {
                        void queryClient.invalidateQueries({ queryKey: getGetRestaurantQueryKey(restaurantId) });
                        setConfirmPending(false);
                        setActivationResult({ startsAt: new Date().toISOString(), endsAt: new Date(tomorrow.getTime() + subscriptionDays * 86400000).toISOString(), days: subscriptionDays });
                      },
                      onError: (error) => { setConfirmPending(false); handleSubscriptionError(error); },
                    }
                  );
                }}
                disabled={updateOwnSubscription.isPending}
                className="h-9 px-4 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-xl text-xs font-black transition-colors flex items-center gap-1.5"
              >
                {updateOwnSubscription.isPending
                  ? <><div className="w-3 h-3 rounded-full border-2 border-white/30 border-t-white animate-spin" /> جاري الإرسال…</>
                  : <><Send className="h-3 w-3" /> إرسال الطلب</>}
              </button>
              <button
                onClick={() => setConfirmPending(false)}
                disabled={updateOwnSubscription.isPending}
                className="h-9 px-4 rounded-xl bg-white border text-xs font-bold text-muted-foreground hover:bg-muted transition-colors"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Step 2: Request sent successfully ── */}
      {activationResult && (
        <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50 p-5 flex items-start gap-4 animate-in fade-in slide-in-from-bottom-2 duration-300" dir="rtl">
          <div className="w-11 h-11 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-black text-emerald-800 text-base">تم إرسال طلب الاشتراك ✓</p>
            <p className="text-xs text-emerald-700 mt-1 leading-relaxed">تم إرسال طلبك للإدارة المركزية — سيتم مراجعته وتفعيل الاشتراك قريباً</p>
            <div className="mt-2 space-y-1">
              <div className="flex items-center gap-2 text-sm text-emerald-700">
                <span className="font-bold">المدة المطلوبة:</span>
                <span>{activationResult.days} {activationResult.days === 1 ? "يوم" : "أيام"}</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-emerald-700">
                <span className="font-bold">من:</span>
                <span>{new Date(activationResult.startsAt).toLocaleDateString("ar-SA", { year: "numeric", month: "long", day: "numeric" })}</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-emerald-700">
                <span className="font-bold">إلى:</span>
                <span>{new Date(activationResult.endsAt).toLocaleDateString("ar-SA", { year: "numeric", month: "long", day: "numeric" })}</span>
              </div>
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
  const hasPackages     = restaurant.packages?.some((p) => p.isActive) ?? false;
  const hasMenu         = (restaurant.menuItems?.length ?? 0) > 0;
  const hasCuisineType  = !!(restaurant.cuisineType);
  const hasPhone        = !!(restaurant.phone?.trim());
  const hasMapsUrl      = !!(restaurant.googleMapsUrl?.trim());

  const allRequiredDone = hasLogo && hasPackages && hasMenu && hasCuisineType && hasPhone && hasMapsUrl;

  /* ── Draft setup checklist banner ── */
  const draftBanner = isDraft && (
    <div className="rounded-[1.5rem] border-2 border-primary/20 bg-primary/5 px-5 py-5 space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-primary/15 flex items-center justify-center shrink-0">
          <ClipboardList className="h-5 w-5 text-primary" />
        </div>
        <div>
          <p className="font-black text-base text-primary">أكمل إعداد الفرع قبل إرسال طلب الاعتماد</p>
          <p className="text-xs text-muted-foreground mt-0.5">يجب إكمال البنود الستة أدناه قبل إرسال الطلب</p>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {[
          { done: hasLogo,        label: "الهوية البصرية (اللوغو)" },
          { done: hasPackages,    label: "الباكيجات والعروض" },
          { done: hasMenu,        label: "المنيو التفصيلي" },
          { done: hasCuisineType, label: "نوع المطبخ" },
          { done: hasPhone,       label: "رقم الجوال / واتساب" },
          { done: hasMapsUrl,     label: "رابط خرائط جوجل" },
        ].map(({ done, label }) => (
          <div key={label} className={cn(
            "flex items-center gap-2 rounded-xl px-3 py-2.5 border text-sm font-bold",
            done
              ? "bg-emerald-50 border-emerald-200 text-emerald-700"
              : "bg-red-50 border-red-200 text-red-600"
          )}>
            <CheckCircle2 className={cn("h-4 w-4 shrink-0", done ? "text-emerald-600" : "text-red-300")} />
            {label}
          </div>
        ))}
      </div>
      <Button
        onClick={() => {
          requestApproval.mutate(
            { branchId: restaurantId },
            {
              onSuccess: () => {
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
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {[
          { done: hasLogo,        label: "الهوية البصرية (اللوغو)" },
          { done: hasPackages,    label: "الباكيجات والعروض" },
          { done: hasMenu,        label: "المنيو التفصيلي" },
          { done: hasCuisineType, label: "نوع المطبخ" },
          { done: hasPhone,       label: "رقم الجوال / واتساب" },
          { done: hasMapsUrl,     label: "رابط خرائط جوجل" },
        ].map(({ done, label }) => (
          <div key={label} className={cn(
            "flex items-center gap-2 rounded-xl px-3 py-2.5 border text-sm font-bold",
            done ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "bg-red-100 border-red-300 text-red-700"
          )}>
            <CheckCircle2 className={cn("h-4 w-4 shrink-0", done ? "text-emerald-600" : "text-red-300")} />
            {label}
          </div>
        ))}
      </div>
      <Button
        onClick={() => {
          requestApproval.mutate(
            { branchId: restaurantId },
            {
              onSuccess: () => {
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

  /* ── Setup wizard for new restaurants ── */
  if (!isSetupComplete) {
    return (
      <div className="space-y-8 animate-in fade-in duration-500 pb-20">
        {draftBanner}
        {rejectionBanner}
        {headerEl}
        <SetupWizard
          restaurant={restaurant}
          restaurantId={restaurantId}
          onComplete={() => {
            isInit.current = false;
            void queryClient.invalidateQueries({ queryKey: getGetRestaurantQueryKey(restaurantId) });
          }}
        />
      </div>
    );
  }

  const kindLabel: Record<string, string> = { restaurant: "مطعم", cafe: "كافيه / مقهى" };

  /* ── Normal dashboard ── */
  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-20 md:pb-0">
      {draftBanner}
      {rejectionBanner}
      {pendingReviewBanner}
      {headerEl}

      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="w-full md:w-auto inline-flex flex-wrap h-auto p-1.5 bg-background/85 backdrop-blur border rounded-[1.4rem] shadow-sm mb-6 gap-1">
          {[
            { value: "overview", icon: LayoutDashboard,    label: "نظرة عامة" },
            { value: "packages", icon: UtensilsCrossed,    label: "العروض" },
            { value: "menu",     icon: ClipboardList,      label: "المنيو" },
            { value: "gallery",  icon: GalleryHorizontal,  label: "صور المكان" },
            { value: "profile",  icon: UserCog,            label: "البيانات" },
          ].map(({ value, icon: Icon, label }) => (
            <TabsTrigger key={value} value={value}
              className="flex-1 md:flex-none rounded-[1rem] gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md data-[state=active]:shadow-primary/20 font-bold">
              <Icon className="h-4 w-4" />
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        {/* ── Overview ── */}
        <TabsContent value="overview" className="space-y-6">
          <AnalyticsOverviewTab restaurantId={restaurantId} analytics={restaurant.analytics ?? { visitClicks: 0, callClicks: 0, locationClicks: 0, shareClicks: 0 }} />
        </TabsContent>

        {/* ── Packages ── */}
        <TabsContent value="packages" className="space-y-8">
          <PackagesTab restaurantId={restaurantId} packages={restaurant.packages ?? []} kind={restaurant.kind} />
        </TabsContent>

        {/* ── Detailed Menu ── */}
        <TabsContent value="menu">
          <MenuEditor
            restaurantId={restaurantId}
            packages={restaurant.packages ?? []}
            menuItems={restaurant.menuItems ?? []}
          />
        </TabsContent>

        {/* ── Gallery ── */}
        <TabsContent value="gallery">
          <VenueGalleryEditor restaurantId={restaurantId} images={restaurant.venueGallery || []} />
        </TabsContent>

        {/* ── Profile ── */}
        <TabsContent value="profile" className="space-y-6">
          <Card className="rounded-[1.5rem] border-amber-200/60 bg-amber-50/40 shadow-sm">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-100 flex items-center justify-center">
                  <Lock className="h-4 w-4 text-amber-600" />
                </div>
                <div>
                  <CardTitle className="font-black text-base text-amber-800">بيانات محمية</CardTitle>
                  <CardDescription className="text-amber-600/80 text-xs mt-0.5">
                    هذه الحقول لا يمكن تعديلها — تُدار حصراً من قِبل الإدارة المركزية.{" "}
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
                <LockedField label="اسم المنشأة" value={restaurant.name} />
                <LockedField label="نوع المنشأة" value={kindLabel[restaurant.kind] ?? restaurant.kind} />
                <LockedField label="المدينة" value={restaurant.cityNameAr} />
              </div>
              {/* Commercial reg image — read-only, viewable by owner */}
              <div className="rounded-xl border border-amber-200 bg-white/60 p-3 space-y-2">
                <div className="flex items-center gap-2">
                  <Lock className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                  <span className="text-xs font-bold text-amber-700">صورة السجل التجاري</span>
                  <span className="text-[10px] text-amber-500 mr-auto">لا يُعدَّل إلا بطلب رسمي</span>
                </div>
                {(ownerBranchDetail?.commercialRegImageUrl || restaurant.commercialRegImageUrl) ? (
                  <a href={ownerBranchDetail?.commercialRegImageUrl || restaurant.commercialRegImageUrl!} target="_blank" rel="noopener noreferrer" className="block">
                    <img
                      src={ownerBranchDetail?.commercialRegImageUrl || restaurant.commercialRegImageUrl!}
                      alt="صورة السجل التجاري"
                      className="w-full max-h-40 object-contain rounded-lg border border-amber-100 bg-white"
                    />
                    <p className="text-[11px] text-primary font-bold mt-1.5 hover:underline">فتح الصورة في تبويب جديد ↗</p>
                  </a>
                ) : (
                  <p className="text-sm text-amber-900/50 italic">لم يتم رفع صورة السجل التجاري بعد</p>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-[1.5rem] border-border/60 shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="font-black text-xl">البيانات القابلة للتعديل</CardTitle>
              <CardDescription>هذه المعلومات تظهر للزوار في صفحة منشأتك — يمكنك تحديثها في أي وقت</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="flex items-center gap-4">
                <ImageUploadButton
                  onUploaded={(url) => setLogoUrl(url)}
                  existingUrl={logoUrl}
                  onRemove={() => setLogoUrl("")}
                  label="رفع"
                  compact
                  aspectRatio={1}
                  maxWidth={500}
                  maxHeight={500}
                />
                <div>
                  <p className="font-bold text-sm">الشعار</p>
                  <p className="text-xs text-muted-foreground mt-0.5">صورة مربّعة · PNG أو JPG</p>
                </div>
              </div>
              {/* Commercial registration image — owner can update, triggers re-approval */}
              <div className="space-y-2">
                <Label className="font-bold text-sm flex items-center gap-1.5">
                  صورة السجل التجاري
                  <span className="text-[10px] font-normal text-amber-600 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5">يستلزم إعادة مراجعة</span>
                </Label>
                <div className="flex items-center gap-3">
                  <ImageUploadButton
                    onUploaded={(url) => setEditCrFileUrl(url)}
                    existingUrl={editCrFileUrl}
                    onRemove={() => setEditCrFileUrl("")}
                    label="تحديث"
                    compact
                    aspectRatio={undefined}
                  />
                  {editCrFileUrl && (
                    <a href={editCrFileUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-primary font-bold hover:underline">
                      عرض الحالية ↗
                    </a>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground">تحديث صورة السجل التجاري يُرسل الفرع للمراجعة مجدداً</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="summary" className="font-bold">وصف قصير عن المنشأة</Label>
                <Textarea
                  id="summary"
                  value={profileForm.summary}
                  onChange={(e) => setProfileForm({ ...profileForm, summary: e.target.value.slice(0, 500) })}
                  className="rounded-xl resize-none min-h-[100px] border-2 focus-visible:ring-primary"
                  placeholder="اكتب وصفاً جذاباً يُعرّف بمنشأتك..."
                  maxLength={500}
                />
                {profileForm.summary.length > 350 && (
                  <p className="text-[10px] text-muted-foreground text-left">{profileForm.summary.length}/500</p>
                )}
              </div>
              {/* Venue type — standalone or hotel */}
              <div className="space-y-2">
                <Label className="font-bold">
                  {restaurant?.kind === "cafe" ? "تصنيف الكافيه" : "تصنيف المطعم"}
                </Label>
                <div className="grid grid-cols-2 gap-3">
                  {(restaurant?.kind === "cafe"
                    ? [{ value: "standalone", label: "كافيه مستقل", emoji: "☕" }, { value: "hotel", label: "كافيه داخل فندق", emoji: "🏨" }]
                    : [{ value: "standalone", label: "مطعم مستقل", emoji: "🍽️" }, { value: "hotel", label: "مطعم داخل فندق", emoji: "🏨" }]
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setProfileForm({ ...profileForm, venueType: opt.value as "standalone" | "hotel" })}
                      className={cn(
                        "flex items-center gap-2 rounded-xl h-12 px-4 border-2 font-bold text-sm transition-all",
                        profileForm.venueType === opt.value
                          ? "border-primary bg-primary/5 text-primary"
                          : "border-gray-200 text-gray-500 hover:border-gray-300"
                      )}
                    >
                      <span>{opt.emoji}</span>
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="cuisineType" className="font-bold">
                  نوع المطبخ <span className="text-red-500">*</span>
                </Label>
                <Popover open={cuisinePopoverOpen} onOpenChange={(o) => { setCuisinePopoverOpen(o); if (o) setProfileErrors((e) => ({ ...e, cuisineType: false })); }}>
                  <PopoverTrigger asChild>
                    <button
                      id="cuisineType"
                      type="button"
                      role="combobox"
                      aria-expanded={cuisinePopoverOpen}
                      className={cn(
                        "w-full flex items-center justify-between rounded-xl h-12 px-3 border-2 text-sm focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none",
                        profileErrors.cuisineType ? "border-red-500 bg-red-50" : ""
                      )}
                    >
                      <span className={cn(!profileForm.cuisineType && "text-muted-foreground")}>
                        {profileForm.cuisineType || "اختر نوع المطبخ / التخصص"}
                      </span>
                      <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                    <Command>
                      <CommandInput placeholder="ابحث عن نوع المطبخ..." />
                      <CommandList>
                        <CommandEmpty>لا توجد نتائج</CommandEmpty>
                        <CommandGroup>
                          {CUISINE_OPTIONS.map((c) => (
                            <CommandItem
                              key={c}
                              value={c}
                              onSelect={(value) => {
                                setProfileForm({ ...profileForm, cuisineType: value });
                                setCuisinePopoverOpen(false);
                              }}
                            >
                              <Check className={cn("h-4 w-4", profileForm.cuisineType === c ? "opacity-100" : "opacity-0")} />
                              {c}
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="phone" className="font-bold">رقم التواصل</Label>
                  <Input
                    id="phone" value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    className="rounded-xl h-12 text-left border-2 focus-visible:ring-primary" dir="ltr"
                    placeholder="05xxxxxxxx أو +966xxxxxxxxx"
                    maxLength={15}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="map" className="font-bold">رابط خرائط جوجل</Label>
                  <Input
                    id="map" value={profileForm.googleMapsUrl}
                    onChange={(e) => setProfileForm({ ...profileForm, googleMapsUrl: e.target.value })}
                    className="rounded-xl h-12 text-left border-2 focus-visible:ring-primary" dir="ltr"
                    placeholder="https://maps.google.com/..."
                    maxLength={500}
                  />
                </div>
              </div>
              {/* Name field (now editable via PATCH /owner/branches/:id) */}
              <div className="space-y-2">
                <Label htmlFor="branchName" className="font-bold">اسم المنشأة</Label>
                <Input
                  id="branchName" value={profileForm.name}
                  onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                  className="rounded-xl h-12 border-2 focus-visible:ring-primary"
                  placeholder="اسم المطعم أو الكافيه"
                  maxLength={100}
                />
                <p className="text-xs text-amber-600">⚠️ تغيير الاسم يعيد الفرع لقائمة الانتظار للمراجعة.</p>
              </div>
              {/* City selector */}
              <div className="space-y-2">
                <Label className="font-bold">المدينة</Label>
                <select
                  value={profileForm.cityId || ""}
                  onChange={(e) => setProfileForm({ ...profileForm, cityId: Number(e.target.value) })}
                  className="w-full rounded-xl h-12 border-2 px-3 bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  dir="rtl"
                >
                  <option value="">-- اختر المدينة --</option>
                  {cities?.map((c) => (
                    <option key={c.id} value={c.id}>{c.nameAr}</option>
                  ))}
                </select>
                <p className="text-xs text-amber-600">⚠️ تغيير المدينة يعيد الفرع لقائمة الانتظار للمراجعة.</p>
              </div>
              {/* Lat/Lon coordinates */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="latitude" className="font-bold text-xs text-muted-foreground">خط العرض (Latitude)</Label>
                  <Input
                    id="latitude" value={profileForm.latitude} dir="ltr"
                    onChange={(e) => setProfileForm({ ...profileForm, latitude: e.target.value })}
                    className="rounded-xl h-10 border-2 focus-visible:ring-primary text-sm"
                    placeholder="24.7136"
                    type="number"
                    step="any"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="longitude" className="font-bold text-xs text-muted-foreground">خط الطول (Longitude)</Label>
                  <Input
                    id="longitude" value={profileForm.longitude} dir="ltr"
                    onChange={(e) => setProfileForm({ ...profileForm, longitude: e.target.value })}
                    className="rounded-xl h-10 border-2 focus-visible:ring-primary text-sm"
                    placeholder="46.6753"
                    type="number"
                    step="any"
                  />
                </div>
              </div>
              <Button onClick={handleProfileSave} disabled={updateBranchProfile.isPending}
                className="rounded-2xl h-12 px-8 shadow-sm font-bold gap-2">
                {updateBranchProfile.isPending ? <><div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> جاري الحفظ...</> : <><Save className="ml-2 w-4 h-4" /> حفظ التغييرات</>}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* ================================================================== */
/* SETUP WIZARD                                                         */
/* ================================================================== */
interface MenuItem { name: string; price: string; }

function SetupWizard({
  restaurant,
  restaurantId,
  onComplete,
}: {
  restaurant: RestaurantDetail;
  restaurantId: number;
  onComplete: () => void;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  /* Step 1 state */
  const [logoUrl,      setLogoUrl]      = useState(restaurant.logoUrl || "");
  const [googleMapsUrl, setGoogleMapsUrl] = useState(restaurant.googleMapsUrl || "");
  const [summary,      setSummary]      = useState(restaurant.summary || "");
  const [gallery,      setGallery]      = useState<{ url: string; alt: string; sortOrder: number }[]>(restaurant.venueGallery || []);

  /* Step 2 state: per-package edits */
  const initPkgEdits = () => {
    const edits: Record<number, { title: string; imageUrl: string; shortDescription: string; price: string; isActive: boolean; }> = {};
    for (const pkg of restaurant.packages ?? []) {
      edits[pkg.id] = {
        title:            pkg.title || MEAL_TYPE_META[pkg.mealType]?.label || pkg.mealType,
        imageUrl:         pkg.imageUrl || "",
        shortDescription: pkg.shortDescription || "",
        price:            String(pkg.price || ""),
        isActive:         pkg.isActive ?? false,
      };
    }
    return edits;
  };
  const [pkgEdits, setPkgEdits] = useState(initPkgEdits);

  /* Classic menu items per meal type */
  const initMenuItems = () => {
    const m: Record<string, MenuItem[]> = {};
    for (const pkg of restaurant.packages ?? []) {
      m[pkg.mealType] = (restaurant.menuItems ?? [])
        .filter((i) => i.category === pkg.mealType)
        .map((i) => ({ name: i.name, price: String(i.price) }));
    }
    return m;
  };
  const [menuItems, setMenuItems] = useState<Record<string, MenuItem[]>>(initMenuItems);

  const updateProfile  = useUpdateRestaurantProfile();
  const replaceGallery = useReplaceRestaurantGallery();
  const updatePackage  = useUpdateMealPackage();
  const replaceItems   = useReplaceMenuItems();

  const { uploadFile, isUploading: isGalleryUploading } = useSecureImageUpload({
    onError: () => toast({ variant: "destructive", title: "خطأ في الرفع", description: "فشل رفع الصورة" }),
  });
  const fileInputRef = useRef<HTMLInputElement>(null);

  const WIZARD_MAX_GALLERY = 10;
  const WIZARD_MAX_MB      = 5;

  // Uploads gallery images sequentially, atomically reserving a slot per image
  // to prevent race conditions when multiple files are selected at once.
  const handleGalleryFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (fileInputRef.current) fileInputRef.current.value = "";

    const oversized = files.filter((f) => f.size > WIZARD_MAX_MB * 1024 * 1024);
    if (oversized.length > 0) {
      toast({ variant: "destructive", title: "حجم الصورة كبير جداً", description: `الحد الأقصى ${WIZARD_MAX_MB} ميجابايت لكل صورة` });
      return;
    }

    for (const file of files) {
      // Atomically check if a slot is available; reserve it or abort
      let reserved = false;
      setGallery((prev) => {
        if (prev.length >= WIZARD_MAX_GALLERY) return prev;
        reserved = true;
        return prev; // actual append happens after upload completes
      });
      if (!reserved) {
        toast({ variant: "destructive", title: "وصلت للحد الأقصى", description: `لا يمكن إضافة أكثر من ${WIZARD_MAX_GALLERY} صور في المعرض` });
        break;
      }
      const result = await uploadFile(file);
      if (result) {
        setGallery((prev) => {
          if (prev.length >= WIZARD_MAX_GALLERY) return prev; // guard again after await
          return [...prev, { url: `/api/storage${result.objectPath}`, alt: file.name, sortOrder: prev.length }];
        });
      }
    }
  };

  const isSavingStep1 = updateProfile.isPending || replaceGallery.isPending;
  const isSavingStep2 = updatePackage.isPending || replaceItems.isPending;

  const goToStep2 = async () => {
    if (!logoUrl) {
      toast({ title: "يرجى رفع شعار المنشأة أولاً", variant: "destructive" }); return;
    }
    const trimmedMap = googleMapsUrl.trim();
    if (!trimmedMap) {
      toast({ title: "يرجى إدخال رابط خرائط جوجل", variant: "destructive" }); return;
    }
    if (!/^https:\/\/(maps\.google\.com|goo\.gl\/maps|maps\.app\.goo\.gl)/.test(trimmedMap)) {
      toast({ title: "رابط الخريطة غير صالح", description: "يجب أن يكون الرابط من Google Maps (maps.google.com أو goo.gl/maps)", variant: "destructive" }); return;
    }

    await new Promise<void>((resolve, reject) => {
      updateProfile.mutate(
        { restaurantId, data: { logoUrl, googleMapsUrl: trimmedMap, summary: summary.trim() || "" } },
        { onSuccess: () => resolve(), onError: reject }
      );
    });

    if (gallery.length > 0) {
      await new Promise<void>((resolve, reject) => {
        replaceGallery.mutate(
          { restaurantId, data: { images: gallery } },
          { onSuccess: () => resolve(), onError: reject }
        );
      });
    }

    await queryClient.invalidateQueries({ queryKey: getGetRestaurantQueryKey(restaurantId) });
    setStep(2);
  };

  const completeSetup = async () => {
    const pkgs = restaurant.packages ?? [];

    // Validate: active packages must have a valid positive price
    const invalidActive = pkgs.filter((pkg: MealPackage) => {
      const edit = pkgEdits[pkg.id];
      const isActive = edit ? edit.isActive : pkg.isActive;
      const price = edit ? Number(edit.price) : pkg.price;
      return isActive && (!Number.isFinite(price) || price <= 0);
    });
    if (invalidActive.length > 0) {
      toast({
        variant: "destructive",
        title: "يرجى تحديد سعر صحيح",
        description: `الباقات التالية مفعَّلة بدون سعر: ${invalidActive.map((p: MealPackage) => p.title).join("، ")}`,
      });
      return;
    }

    await Promise.all(
      pkgs.map((pkg: MealPackage) => {
        const edit = pkgEdits[pkg.id];
        if (!edit) return Promise.resolve();
        return new Promise<void>((resolve, reject) => {
          updatePackage.mutate(
            {
              restaurantId,
              packageId: pkg.id,
              data: {
                title:            edit.title,
                imageUrl:         edit.imageUrl || undefined,
                shortDescription: edit.shortDescription,
                price:            Math.min(99999, Math.max(0, Number(edit.price) || 0)),
                isActive:         edit.isActive,
              },
            },
            { onSuccess: () => resolve(), onError: reject }
          );
        });
      })
    );

    const allItems: { category: string; name: string; price: number; sortOrder: number }[] = [];
    for (const [mealType, items] of Object.entries(menuItems)) {
      items.forEach((item, idx) => {
        if (item.name.trim()) {
          allItems.push({ category: mealType, name: item.name.trim(), price: Math.min(99999, Math.max(0, Number(item.price) || 0)), sortOrder: idx });
        }
      });
    }
    await new Promise<void>((resolve, reject) => {
      replaceItems.mutate(
        { restaurantId, data: { items: allItems } },
        { onSuccess: () => resolve(), onError: reject }
      );
    });

    toast({ title: "تم إكمال الإعداد ✓", description: "منشأتك جاهزة الآن للظهور على المنصة!" });
    onComplete();
  };

  const updatePkg = (id: number, field: string, val: string | boolean) =>
    setPkgEdits((prev) => ({ ...prev, [id]: { ...prev[id], [field]: val } }));

  const addMenuItem = (mealType: string) =>
    setMenuItems((prev) => ({ ...prev, [mealType]: [...(prev[mealType] ?? []), { name: "", price: "" }] }));

  const updateMenuItem = (mealType: string, idx: number, field: "name" | "price", val: string) =>
    setMenuItems((prev) => {
      const arr = [...(prev[mealType] ?? [])];
      arr[idx] = { ...arr[idx], [field]: val };
      return { ...prev, [mealType]: arr };
    });

  const removeMenuItem = (mealType: string, idx: number) =>
    setMenuItems((prev) => ({
      ...prev,
      [mealType]: (prev[mealType] ?? []).filter((_, i) => i !== idx),
    }));

  const packages = restaurant.packages ?? [];

  return (
    <div className="space-y-6 animate-in fade-in duration-500">

      {/* Progress Steps */}
      <div className="flex items-center gap-3">
        <div className={cn("flex items-center gap-2 px-4 py-2 rounded-full text-sm font-bold transition-colors",
          step === 1 ? "bg-primary text-white" : "bg-emerald-100 text-emerald-700")}>
          {step === 1 ? <span>1</span> : <CheckCircle2 className="h-4 w-4" />}
          الهوية البصرية
        </div>
        <div className="flex-1 h-px bg-border" />
        <div className={cn("flex items-center gap-2 px-4 py-2 rounded-full text-sm font-bold transition-colors",
          step === 2 ? "bg-primary text-white" : "bg-muted text-muted-foreground")}>
          <span>2</span>
          البكيجات والمنيو
        </div>
      </div>

      {/* ── Step 1: Visual Identity ── */}
      {step === 1 && (
        <div className="space-y-5">
          <Card className="rounded-[1.5rem] border-border/60 shadow-sm bg-primary/5 border-primary/20">
            <CardContent className="p-5 flex gap-3 items-start">
              <Sparkles className="h-5 w-5 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="font-black text-sm text-primary">خطوة 1: الهوية البصرية</p>
                <p className="text-xs text-muted-foreground mt-0.5 leading-5">
                  أضف شعار منشأتك وصورها وبيانات التواصل. هذه المعلومات ستظهر للزوار في صفحتك.
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Logo */}
          <Card className="rounded-[1.5rem] border-border/60 shadow-sm">
            <CardHeader className="border-b px-6 py-4 bg-muted/30">
              <CardTitle className="font-black text-base">الشعار (Logo) <span className="text-red-500 text-xs mr-1">*</span></CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              <ImageUploadButton
                onUploaded={setLogoUrl}
                existingUrl={logoUrl}
                onRemove={() => setLogoUrl("")}
                label="ارفع شعار منشأتك"
                required
                aspectRatio={1}
                maxWidth={500}
                maxHeight={500}
              />
            </CardContent>
          </Card>

          {/* Venue Gallery */}
          <Card className="rounded-[1.5rem] border-border/60 shadow-sm">
            <CardHeader className="border-b px-6 py-4 bg-muted/30">
              <div className="flex items-center justify-between">
                <CardTitle className="font-black text-base">صور المكان</CardTitle>
                <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}
                  disabled={isGalleryUploading} className="rounded-xl gap-1.5 text-xs font-bold border-primary/30 text-primary">
                  {isGalleryUploading ? (
                    <div className="w-3 h-3 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
                  ) : <Upload className="h-3.5 w-3.5" />}
                  إضافة صورة
                </Button>
                <input ref={fileInputRef} type="file" accept="image/*" multiple className="hidden"
                  onChange={(e) => { void handleGalleryFileChange(e); }} />
              </div>
            </CardHeader>
            <CardContent className="p-6">
              {gallery.length > 0 ? (
                <div className="grid grid-cols-3 md:grid-cols-4 gap-3">
                  {gallery.map((img, idx) => (
                    <div key={idx} className="relative group rounded-xl overflow-hidden aspect-square bg-muted">
                      <img src={img.url} alt={img.alt} className="w-full h-full object-cover" />
                      <button onClick={() => setGallery((prev) => prev.filter((_, i) => i !== idx).map((g, i) => ({ ...g, sortOrder: i })))}
                        className="absolute top-1 left-1 w-6 h-6 rounded-full bg-destructive text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                  <button onClick={() => fileInputRef.current?.click()} disabled={isGalleryUploading}
                    className="rounded-xl border-2 border-dashed border-primary/30 aspect-square flex flex-col items-center justify-center gap-1 text-primary/60 hover:bg-primary/5 transition-all">
                    <Upload className="w-5 h-5" />
                    <span className="text-[10px] font-bold">إضافة</span>
                  </button>
                </div>
              ) : (
                <button onClick={() => fileInputRef.current?.click()} disabled={isGalleryUploading}
                  className="w-full rounded-2xl border-2 border-dashed border-primary/30 py-10 flex flex-col items-center gap-3 text-muted-foreground hover:bg-primary/5 transition-all">
                  <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center">
                    <GalleryHorizontal className="w-6 h-6 text-primary" />
                  </div>
                  <p className="font-bold text-sm">اضغط لإضافة صور المكان</p>
                  <p className="text-xs opacity-60">JPG، PNG، WEBP</p>
                </button>
              )}
            </CardContent>
          </Card>

          {/* Maps + Summary */}
          <Card className="rounded-[1.5rem] border-border/60 shadow-sm">
            <CardHeader className="border-b px-6 py-4 bg-muted/30">
              <CardTitle className="font-black text-base">بيانات الموقع والوصف</CardTitle>
            </CardHeader>
            <CardContent className="p-6 space-y-4">
              <div className="space-y-1.5">
                <Label className="font-bold text-sm">
                  رابط خرائط جوجل <span className="text-red-500">*</span>
                </Label>
                <Input
                  value={googleMapsUrl} onChange={(e) => setGoogleMapsUrl(e.target.value)}
                  className="rounded-xl h-11 border-2 text-left" dir="ltr"
                  placeholder="https://maps.google.com/..."
                  maxLength={500}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="font-bold text-sm">وصف مختصر</Label>
                <Textarea
                  value={summary} onChange={(e) => setSummary(e.target.value.slice(0, 500))}
                  className="rounded-xl resize-none border-2 min-h-[80px]"
                  placeholder="نبذة جذابة عن منشأتك..."
                  maxLength={500}
                />
                {summary.length > 350 && (
                  <p className="text-[10px] text-muted-foreground text-left">{summary.length}/500</p>
                )}
              </div>
            </CardContent>
          </Card>

          <Button onClick={() => { void goToStep2(); }} disabled={isSavingStep1}
            className="h-12 px-10 rounded-2xl font-bold text-base shadow-lg shadow-primary/25 gap-2">
            {isSavingStep1 ? (
              <><div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> جاري الحفظ...</>
            ) : (
              <>التالي: البكيجات والمنيو <ChevronLeft className="h-4 w-4" /></>
            )}
          </Button>
        </div>
      )}

      {/* ── Step 2: Packages & Menu ── */}
      {step === 2 && (
        <div className="space-y-5">
          <Card className="rounded-[1.5rem] border-border/60 shadow-sm bg-primary/5 border-primary/20">
            <CardContent className="p-5 flex gap-3 items-start">
              <UtensilsCrossed className="h-5 w-5 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="font-black text-sm text-primary">خطوة 2: البكيجات والمنيو</p>
                <p className="text-xs text-muted-foreground mt-0.5 leading-5">
                  أعدّ كل بكيج بصورة ووصف وسعر، ثم أضف عناصر المنيو الكلاسيكي لكل وجبة.
                </p>
              </div>
            </CardContent>
          </Card>

          {packages.map((pkg: MealPackage) => {
            const meta = MEAL_TYPE_META[pkg.mealType] || { label: pkg.mealType, color: "bg-muted text-foreground" };
            const edit = pkgEdits[pkg.id] || { title: meta.label, imageUrl: "", shortDescription: "", price: "", isActive: false };
            const items = menuItems[pkg.mealType] ?? [];

            return (
              <Card key={pkg.id} className="rounded-[1.5rem] border-border/60 shadow-sm overflow-hidden">
                {/* Package header */}
                <CardHeader className="border-b px-6 py-4 bg-muted/30">
                  <div className="flex items-center gap-3">
                    <span className={cn("text-xs font-bold px-3 py-1 rounded-full", meta.color)}>{meta.label}</span>
                    <CardTitle className="font-black text-base">{meta.label}</CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="p-6 space-y-5">

                  {/* Package image */}
                  <div className="space-y-1.5">
                    <Label className="font-bold text-sm">صورة البكيج</Label>
                    <ImageUploadButton
                      onUploaded={(url) => updatePkg(pkg.id, "imageUrl", url)}
                      existingUrl={edit.imageUrl}
                      onRemove={() => updatePkg(pkg.id, "imageUrl", "")}
                      label="ارفع صورة البكيج"
                      aspectRatio={4 / 3}
                      maxWidth={800}
                      maxHeight={600}
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Title */}
                    <div className="space-y-1.5">
                      <Label className="font-bold text-sm">اسم البكيج</Label>
                      <Input
                        value={edit.title}
                        onChange={(e) => updatePkg(pkg.id, "title", e.target.value)}
                        className="rounded-xl h-11 border-2"
                        placeholder={meta.label}
                      />
                    </div>
                    {/* Price */}
                    <div className="space-y-1.5">
                      <Label className="font-bold text-sm">السعر (ريال)</Label>
                      <Input
                        type="number" value={edit.price}
                        onChange={(e) => updatePkg(pkg.id, "price", e.target.value)}
                        className="rounded-xl h-11 border-2 font-bold"
                        placeholder="0"
                      />
                    </div>
                  </div>

                  {/* Description */}
                  <div className="space-y-1.5">
                    <Label className="font-bold text-sm">الوصف</Label>
                    <Textarea
                      value={edit.shortDescription}
                      onChange={(e) => updatePkg(pkg.id, "shortDescription", e.target.value)}
                      className="rounded-xl resize-none border-2 min-h-[72px]"
                      placeholder={`وصف ${meta.label} ومحتوياتها...`}
                    />
                  </div>

                  {/* Active toggle */}
                  <div className="flex items-center justify-between py-1 border-t border-border/60 pt-4">
                    <div>
                      <Label className="font-bold text-sm cursor-pointer">تفعيل هذا البكيج؟</Label>
                      <p className="text-xs text-muted-foreground mt-0.5">يجعله ظاهراً للزوار فور الاعتماد</p>
                    </div>
                    <Switch checked={edit.isActive} onCheckedChange={(v) => updatePkg(pkg.id, "isActive", v)} />
                  </div>

                  {/* Classic Menu Items */}
                  <div className="border-t border-border/60 pt-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <Label className="font-bold text-sm">المنيو الكلاسيكي</Label>
                        <p className="text-xs text-muted-foreground">عناصر الطبق مع أسعارها (اختياري)</p>
                      </div>
                      <Button variant="outline" size="sm" onClick={() => addMenuItem(pkg.mealType)}
                        className="rounded-xl gap-1.5 text-xs font-bold border-primary/30 text-primary">
                        <Plus className="h-3.5 w-3.5" /> إضافة
                      </Button>
                    </div>
                    {items.length > 0 && (
                      <div className="space-y-2">
                        {items.map((item, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <Input
                              value={item.name}
                              onChange={(e) => updateMenuItem(pkg.mealType, idx, "name", e.target.value)}
                              className="rounded-xl h-10 border-2 text-sm flex-1"
                              placeholder="اسم الطبق"
                            />
                            <Input
                              type="number" value={item.price}
                              onChange={(e) => updateMenuItem(pkg.mealType, idx, "price", e.target.value)}
                              className="rounded-xl h-10 border-2 text-sm w-24 font-bold text-left"
                              placeholder="السعر" dir="ltr"
                            />
                            <button onClick={() => removeMenuItem(pkg.mealType, idx)}
                              className="w-9 h-9 rounded-xl flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors shrink-0">
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    {items.length === 0 && (
                      <p className="text-xs text-muted-foreground py-2">لا توجد عناصر — اضغط "إضافة" لإضافة أصناف من المنيو</p>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}

          <div className="flex gap-3">
            <Button onClick={() => { void completeSetup(); }} disabled={isSavingStep2}
              className="h-12 px-10 rounded-2xl font-bold text-base shadow-lg shadow-primary/25 gap-2">
              {isSavingStep2 ? (
                <><div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> جاري الحفظ...</>
              ) : (
                <><CheckCircle2 className="h-4 w-4" /> إتمام الإعداد</>
              )}
            </Button>
            <Button variant="outline" onClick={() => setStep(1)} className="h-12 px-6 rounded-2xl font-bold gap-2">
              <ChevronRight className="h-4 w-4" /> السابق
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ================================================================== */
/* LOCKED FIELD                                                         */
/* ================================================================== */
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
  const [analyticsFrom, setAnalyticsFrom] = useState("");
  const [analyticsTo, setAnalyticsTo] = useState("");
  const analyticsDateError = analyticsFrom && analyticsTo && analyticsFrom > analyticsTo ? "تاريخ البداية يجب أن يكون قبل تاريخ النهاية" : "";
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
          <label className="text-[11px] font-bold text-muted-foreground">من</label>
          <input type="date" value={analyticsFrom} onChange={(e) => setAnalyticsFrom(e.target.value)} className="rounded-xl border text-sm px-3 py-1.5 bg-background" />
        </div>
        <div className="flex items-center gap-2">
          <label className="text-[11px] font-bold text-muted-foreground">إلى</label>
          <input type="date" value={analyticsTo} onChange={(e) => setAnalyticsTo(e.target.value)} className="rounded-xl border text-sm px-3 py-1.5 bg-background" />
        </div>
        {(analyticsFrom || analyticsTo) && (
          <button onClick={() => { setAnalyticsFrom(""); setAnalyticsTo(""); }} className="text-xs text-muted-foreground hover:text-foreground underline">إعادة تعيين</button>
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

function PackagesTab({ restaurantId, packages, kind }: { restaurantId: number; packages: MealPackage[]; kind: string }) {
  const queryClient = useQueryClient();
  const createPackage = useCreateMealPackage();
  const { toast } = useToast();

  const mealTypes = MEAL_TYPES_BY_KIND[kind] ?? MEAL_TYPES_BY_KIND.restaurant;

  const handleAdd = (mealType: string) => {
    const meta = MEAL_TYPE_META[mealType] || { label: mealType };
    createPackage.mutate(
      { restaurantId, data: { mealType: mealType as MealType, title: meta.label, price: 0, shortDescription: "", imageUrl: "", isActive: false } },
      {
        onSuccess: () => {
          void queryClient.invalidateQueries({ queryKey: getGetRestaurantQueryKey(restaurantId) });
          toast({ title: "تمت الإضافة ✓", description: `تمت إضافة بكيج ${meta.label} جديد` });
        },
        onError: () => toast({ variant: "destructive", title: "خطأ", description: "فشل إنشاء البكيج" }),
      }
    );
  };

  return (
    <div className="space-y-8">
      {mealTypes.map((mealType) => {
        const meta = MEAL_TYPE_META[mealType] || { label: mealType, color: "bg-muted text-foreground" };
        const group = packages.filter((p) => p.mealType === mealType);

        return (
          <div key={mealType} className="space-y-4">
            {/* Group header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className={cn("text-xs font-bold px-3 py-1.5 rounded-full", meta.color)}>{meta.label}</span>
                <h3 className="font-black text-base">{meta.label}</h3>
                <Badge variant="secondary" className="text-xs font-bold rounded-full">{group.length} بكيج</Badge>
              </div>
              <Button
                variant="outline" size="sm"
                onClick={() => handleAdd(mealType)}
                disabled={createPackage.isPending}
                className="rounded-xl gap-1.5 text-xs font-bold border-primary/30 text-primary hover:bg-primary/5"
              >
                <Plus className="h-3.5 w-3.5" />
                إضافة بكيج
              </Button>
            </div>

            {/* Package cards */}
            {group.length === 0 ? (
              <button
                onClick={() => handleAdd(mealType)}
                disabled={createPackage.isPending}
                className="w-full rounded-2xl border-2 border-dashed border-primary/20 py-10 flex flex-col items-center gap-3 text-muted-foreground hover:bg-primary/5 hover:border-primary/40 transition-all disabled:opacity-50"
              >
                <div className="w-12 h-12 rounded-2xl bg-primary/8 flex items-center justify-center">
                  <Plus className="h-6 w-6 text-primary/60" />
                </div>
                <p className="font-bold text-sm">لا يوجد بكيج {meta.label} بعد</p>
                <p className="text-xs opacity-60">اضغط لإضافة أول بكيج</p>
              </button>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {group.map((pkg) => (
                  <PackageEditor key={pkg.id} pkg={pkg} restaurantId={restaurantId} />
                ))}
              </div>
            )}

            {/* Separator */}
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
function PackageEditor({ pkg, restaurantId }: { pkg: MealPackage; restaurantId: number }) {
  const [isActive,         setIsActive]         = useState<boolean>(pkg.isActive);
  const [title,            setTitle]            = useState<string>(pkg.title || "");
  const [price,            setPrice]            = useState<string>(String(pkg.price));
  const [shortDescription, setShortDescription] = useState<string>(pkg.shortDescription || "");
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
    shortDescription.trim() !== (pkg.shortDescription || "").trim() ||
    Number(price)           !== pkg.price                           ||
    imageUrl                !== (pkg.imageUrl || "");

  const handleSaveFields = () => {
    const parsedPrice = Number(price);
    if (!title.trim() || !shortDescription.trim() || !price || !Number.isFinite(parsedPrice) || parsedPrice <= 0 || parsedPrice > 99999) {
      const missing: string[] = [];
      if (!title.trim())            missing.push("اسم البكيج");
      if (!shortDescription.trim()) missing.push("الوصف");
      if (!price || !Number.isFinite(parsedPrice) || parsedPrice <= 0 || parsedPrice > 99999) missing.push("السعر (1–99,999)");
      toast({ variant: "destructive", title: "يرجى إكمال الحقول الإلزامية", description: missing.join(" • ") });
      return;
    }
    updatePackage.mutate(
      { restaurantId, packageId: pkg.id, data: { isActive, title: title.trim(), price: parsedPrice, shortDescription: shortDescription.trim(), imageUrl: imageUrl || undefined } },
      {
        onSuccess: (data) => {
          queryClient.setQueryData(getGetRestaurantQueryKey(restaurantId), (old: RestaurantDetail | undefined) => {
            if (!old) return old;
            return { ...old, packages: old.packages.map((p: MealPackage) => (p.id === pkg.id ? data : p)) };
          });
          toast({ title: "تم الحفظ ✓", description: "تم تحديث بيانات الباقة" });
        },
        onError: () => toast({ variant: "destructive", title: "خطأ", description: "فشل تحديث الباقة" }),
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
    const processed = await processImageForUpload(previewFile, { maxWidth: 800, maxHeight: 600, aspectRatio: 4 / 3 }).catch(() => previewFile);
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
        className="h-36 bg-muted relative shrink-0 overflow-hidden group cursor-pointer w-full text-right"
      >
        {imageUrl ? (
          <>
            <img src={imageUrl} aria-hidden className="absolute inset-0 w-full h-full object-cover scale-110 blur-md opacity-60" />
            <img src={imageUrl} alt={pkg.title} className="relative w-full h-full object-contain" />
          </>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-muted-foreground">
            <span className="text-3xl">📤</span>
            <span className="text-xs font-bold">رفع صورة هنا</span>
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
          <Label className="font-bold text-xs text-muted-foreground">اسم البكيج <span className="text-destructive">*</span></Label>
          <Input
            value={title} onChange={(e) => setTitle(e.target.value.slice(0, 100))}
            className={`rounded-xl h-10 border-2 text-sm font-bold ${!title.trim() ? "border-destructive/50" : ""}`}
            placeholder={meta.label}
            maxLength={100}
          />
        </div>

        <div className="mt-auto space-y-3 pt-3 border-t border-border/60">
          <div className="space-y-1.5">
            <Label className="font-bold text-xs text-muted-foreground">الوصف <span className="text-destructive">*</span></Label>
            <Textarea
              value={shortDescription} onChange={(e) => setShortDescription(e.target.value.slice(0, 300))}
              className={`rounded-xl resize-none text-sm border-2 min-h-[72px] ${!shortDescription.trim() ? "border-destructive/50" : ""}`}
              placeholder="وصف مختصر للباقة..."
              maxLength={300}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="font-bold text-sm">السعر (ريال) <span className="text-destructive">*</span></Label>
            <Input type="number" value={price} onChange={(e) => setPrice(e.target.value)}
              min="0.01" max="99999" step="0.01"
              className={`rounded-xl font-bold border-2 h-11 ${!price || Number(price) <= 0 ? "border-destructive/50" : ""}`} />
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
                if (val) {
                  const missing = [];
                  if (!title.trim()) missing.push("اسم البكيج");
                  if (!shortDescription.trim()) missing.push("الوصف");
                  const parsedPriceSwitch = Number(price);
                  if (!price || !Number.isFinite(parsedPriceSwitch) || parsedPriceSwitch <= 0 || parsedPriceSwitch > 99999) missing.push("السعر (1–99,999)");
                  if (!imageUrl) missing.push("صورة الباقة");
                  if (missing.length > 0) {
                    toast({ variant: "destructive", title: "يرجى إكمال الحقول الإلزامية", description: missing.join(" • ") });
                    return;
                  }
                }
                const parsedPriceFinal = Number.isFinite(Number(price)) ? Number(price) : 0;
                setIsActive(val);
                updatePackage.mutate(
                  { restaurantId, packageId: pkg.id, data: { isActive: val, title, price: parsedPriceFinal, shortDescription, imageUrl: imageUrl || undefined } },
                  {
                    onSuccess: (data) => {
                      queryClient.setQueryData(getGetRestaurantQueryKey(restaurantId), (old: RestaurantDetail | undefined) => {
                        if (!old) return old;
                        return { ...old, packages: old.packages.map((p: MealPackage) => (p.id === pkg.id ? data : p)) };
                      });
                    },
                    onError: () => toast({ variant: "destructive", title: "خطأ", description: "فشل تحديث الباقة" }),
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
              حذف هذا البكيج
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
  const [gallery, setGallery] = useState(images.map((img) => ({ ...img })));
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
      toast({ variant: "destructive", title: "حجم الصورة كبير جداً", description: `الحد الأقصى ${MAX_FILE_SIZE_MB} ميجابايت لكل صورة` });
      return;
    }

    // Gallery count guard
    const currentCount = gallery.length;
    const allowed = MAX_GALLERY_IMAGES - currentCount;
    if (allowed <= 0) {
      toast({ variant: "destructive", title: "وصلت للحد الأقصى", description: `لا يمكن إضافة أكثر من ${MAX_GALLERY_IMAGES} صورة في المعرض` });
      return;
    }
    const filesToUpload = files.slice(0, allowed);
    if (filesToUpload.length < files.length) {
      toast({ title: "تنبيه", description: `سيتم رفع ${filesToUpload.length} صورة فقط (الحد الأقصى ${MAX_GALLERY_IMAGES})` });
    }

    for (const file of filesToUpload) {
      const result = await uploadFile(file);
      if (result) {
        setGallery((prev) => [...prev, { url: `/api/storage${result.objectPath}`, alt: file.name, sortOrder: prev.length }]);
      }
    }
  };

  const removeImage = (idx: number) =>
    setGallery((prev) => prev.filter((_, i) => i !== idx).map((img, i) => ({ ...img, sortOrder: i })));

  const handleSave = () => {
    replaceGallery.mutate(
      { restaurantId, data: { images: gallery } },
      {
        onSuccess: (data) => {
          queryClient.setQueryData(getGetRestaurantQueryKey(restaurantId), data);
          toast({ title: "تم الحفظ ✓", description: "تم تحديث معرض صور المكان" });
        },
        onError: () => toast({ variant: "destructive", title: "خطأ", description: "فشل تحديث الصور" }),
      }
    );
  };

  return (
    <Card className="rounded-[1.5rem] border-border/60 shadow-sm">
      <CardHeader className="pb-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <CardTitle className="font-black text-xl">صور المكان</CardTitle>
            <CardDescription className="mt-1">الصور التي تظهر في معرض منشأتك للزوار</CardDescription>
          </div>
          <Button onClick={() => fileInputRef.current?.click()} disabled={isUploading} variant="outline"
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
        {gallery.length > 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {gallery.map((img, idx) => (
              <div key={idx} className="relative group rounded-2xl overflow-hidden aspect-square bg-muted">
                <img src={img.url} alt={img.alt || "صورة المكان"} className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all flex items-center justify-center opacity-0 group-hover:opacity-100">
                  <button onClick={() => removeImage(idx)}
                    className="w-9 h-9 rounded-full bg-destructive/90 text-white flex items-center justify-center shadow-lg hover:bg-destructive transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="absolute bottom-2 right-2 bg-black/50 text-white text-xs font-bold px-2 py-0.5 rounded-full">{idx + 1}</div>
              </div>
            ))}
            <button onClick={() => fileInputRef.current?.click()} disabled={isUploading}
              className="rounded-2xl border-2 border-dashed border-primary/30 aspect-square flex flex-col items-center justify-center gap-2 text-primary/60 hover:bg-primary/5 hover:border-primary/50 transition-all disabled:opacity-50">
              <Upload className="w-6 h-6" />
              <span className="text-xs font-bold">إضافة</span>
            </button>
          </div>
        ) : (
          <button onClick={() => fileInputRef.current?.click()} disabled={isUploading}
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
        <Button onClick={handleSave} disabled={replaceGallery.isPending}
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
interface MenuItemDraft { id?: number; name: string; price: string; }

function MenuEditor({
  restaurantId,
  menuItems,
}: {
  restaurantId: number;
  packages: MealPackage[];
  menuItems: { id: number; category: string; name: string; price: number; sortOrder: number }[];
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const replaceItems = useReplaceMenuItems();

  const buildDraft = (): MenuItemDraft[] =>
    [...menuItems]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((i) => ({ id: i.id, name: i.name, price: String(i.price) }));

  const [items, setItems] = useState<MenuItemDraft[]>(buildDraft);
  const [isDirty, setIsDirty] = useState(false);

  const addItem = () => {
    setItems((prev) => [...prev, { name: "", price: "" }]);
    setIsDirty(true);
  };

  const updateItem = (idx: number, field: "name" | "price", val: string) => {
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
    const payload = items
      .filter((r) => r.name.trim())
      .map((r, idx) => ({ category: "general", name: r.name.trim(), price: Math.min(99999, Math.max(0, Number(r.price) || 0)), sortOrder: idx }));

    replaceItems.mutate(
      { restaurantId, data: { items: payload } },
      {
        onSuccess: (data) => {
          queryClient.setQueryData(getGetRestaurantQueryKey(restaurantId), data);
          toast({ title: "تم الحفظ ✓", description: "تم تحديث المنيو التفصيلي بنجاح" });
          setIsDirty(false);
        },
        onError: () => toast({ variant: "destructive", title: "خطأ", description: "فشل حفظ المنيو" }),
      }
    );
  };

  const filledCount = items.filter((r) => r.name.trim()).length;

  return (
    <div className="space-y-6">

      {/* Header card */}
      <Card className="rounded-[1.5rem] border-border/60 shadow-sm bg-gradient-to-br from-primary/8 to-primary/3 border-primary/15">
        <CardContent className="p-6 flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-primary/15 flex items-center justify-center shrink-0">
            <ClipboardList className="h-6 w-6 text-primary" />
          </div>
          <div className="flex-1">
            <h2 className="font-black text-lg">المنيو التفصيلي للأصناف</h2>
            <p className="text-sm text-muted-foreground mt-0.5 leading-6">
              أضف أصناف منشأتك مع أسعارها. تظهر هذه القائمة للزوار في صفحة منشأتك.
            </p>
          </div>
          {filledCount > 0 && (
            <div className="shrink-0 text-center">
              <div className="text-2xl font-black text-primary">{filledCount}</div>
              <div className="text-xs text-muted-foreground font-medium">صنف</div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Items card */}
      <Card className="rounded-[1.5rem] border-border/60 shadow-sm overflow-hidden">
        <CardHeader className="border-b px-6 py-4 bg-muted/30">
          <div className="flex items-center justify-between">
            <CardTitle className="font-black text-base flex items-center gap-2">
              الأصناف
              {filledCount > 0 && (
                <Badge variant="secondary" className="text-xs font-bold rounded-full">{filledCount} صنف</Badge>
              )}
            </CardTitle>
            <Button
              variant="outline" size="sm"
              onClick={addItem}
              className="rounded-xl gap-1.5 text-xs font-bold border-primary/30 text-primary hover:bg-primary/5"
            >
              <Plus className="h-3.5 w-3.5" />
              إضافة صنف
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-6">
          {items.length === 0 ? (
            <button
              onClick={addItem}
              className="w-full rounded-2xl border-2 border-dashed border-primary/20 py-14 flex flex-col items-center gap-3 text-muted-foreground hover:bg-primary/5 hover:border-primary/40 transition-all"
            >
              <div className="w-14 h-14 rounded-2xl bg-primary/8 flex items-center justify-center">
                <Plus className="h-7 w-7 text-primary/60" />
              </div>
              <p className="font-bold text-sm">لا توجد أصناف بعد</p>
              <p className="text-xs opacity-60">اضغط لإضافة أول صنف في منيوك</p>
            </button>
          ) : (
            <div className="space-y-2">
              {/* Column headers */}
              <div className="grid grid-cols-[1fr_auto_auto] gap-3 px-1 pb-1">
                <span className="text-xs font-bold text-muted-foreground">اسم الصنف</span>
                <span className="text-xs font-bold text-muted-foreground w-28 text-center">السعر (ريال)</span>
                <span className="w-9" />
              </div>

              {items.map((item, idx) => (
                <div key={idx} className="grid grid-cols-[1fr_auto_auto] gap-3 items-center group">
                  <div className="relative">
                    <Input
                      value={item.name}
                      onChange={(e) => updateItem(idx, "name", e.target.value)}
                      className="rounded-xl h-11 border-2 text-sm pr-9 focus-visible:ring-primary"
                      placeholder="مثال: حمص بالزيت، كبسة دجاج..."
                      maxLength={100}
                    />
                    <GripVertical className="absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground/30 group-hover:text-muted-foreground/60 transition-colors pointer-events-none" />
                  </div>
                  <Input
                    type="number" min="0" max="99999"
                    value={item.price}
                    onChange={(e) => updateItem(idx, "price", e.target.value)}
                    className="rounded-xl h-11 border-2 text-sm font-bold text-left w-28 focus-visible:ring-primary"
                    placeholder="0"
                    dir="ltr"
                  />
                  <button
                    onClick={() => removeItem(idx)}
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors shrink-0"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}

              <button
                onClick={addItem}
                className="w-full mt-1 h-10 rounded-xl border-2 border-dashed border-primary/20 text-xs font-bold text-primary/60 hover:text-primary hover:border-primary/40 hover:bg-primary/5 transition-all flex items-center justify-center gap-1.5"
              >
                <Plus className="h-3.5 w-3.5" />
                إضافة صنف آخر
              </button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Save button */}
      <div className="flex items-center gap-4 sticky bottom-6">
        <Button
          onClick={handleSave}
          disabled={replaceItems.isPending || !isDirty}
          className="h-13 px-10 rounded-2xl font-bold text-base shadow-lg shadow-primary/25 gap-2"
        >
          {replaceItems.isPending ? (
            <><div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> جاري الحفظ...</>
          ) : (
            <><Save className="h-4 w-4" /> حفظ المنيو</>
          )}
        </Button>
        {!isDirty && filledCount > 0 && (
          <span className="text-sm text-emerald-600 font-bold flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" />
            المنيو محفوظ
          </span>
        )}
        {isDirty && (
          <span className="text-sm text-amber-600 font-medium">لديك تغييرات غير محفوظة</span>
        )}
      </div>
    </div>
  );
}
