import { useCreateRestaurant, useListCities } from "@workspace/api-client-react";
import { useUpload } from "@workspace/object-storage-web";
import { useState, useRef } from "react";
import { Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import {
  Store, Coffee, CheckCircle, ArrowRight, ChevronLeft,
  Upload, X, ImageIcon, Loader2, Eye, EyeOff,
} from "lucide-react";
import { cn } from "@/lib/utils";

const cuisineOptions = [
  "مطبخ سعودي", "مطبخ عربي", "مطبخ بحريني", "مطبخ يمني",
  "شاورما وبروست", "مطبخ مكسيكي", "مطبخ إيطالي", "مطبخ هندي",
  "وجبات سريعة", "مأكولات بحرية", "مشويات", "حلويات",
];

const RESTAURANT_MEAL_TYPES = [
  { key: "breakfast" as const, label: "الفطور" },
  { key: "lunch" as const, label: "الغداء" },
  { key: "dinner" as const, label: "العشاء" },
];

const CAFE_MEAL_TYPES = [
  { key: "breakfast" as const, label: "الفطور" },
  { key: "evening" as const, label: "قهوة المساء" },
];

type MealKey = "breakfast" | "lunch" | "dinner" | "evening";

interface PackageData {
  imageUrls: string[];
  menuUrl: string;
  price: string;
  shortDescription: string;
  title: string;
}

function ImageUploadButton({
  onUploaded,
  existingUrl,
  onRemove,
  label,
  required,
  compact,
}: {
  onUploaded: (url: string) => void;
  existingUrl?: string;
  onRemove?: () => void;
  label?: string;
  required?: boolean;
  compact?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { uploadFile, isUploading, progress } = useUpload();
  const { toast } = useToast();

  const handleFile = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast({ title: "يرجى رفع صورة فقط", variant: "destructive" });
      return;
    }
    const res = await uploadFile(file);
    if (res) onUploaded(`/api/storage/objects${res.objectPath.replace(/^\/objects/, "")}`);
    else toast({ title: "فشل رفع الصورة، حاول مرة أخرى", variant: "destructive" });
  };

  if (existingUrl) {
    return (
      <div className={cn("relative rounded-xl overflow-hidden border", compact ? "h-24 w-24" : "h-36 w-full")}>
        <img src={existingUrl} alt="uploaded" className="w-full h-full object-cover" />
        {onRemove && (
          <button
            onClick={onRemove}
            className="absolute top-1 left-1 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ""; }} />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={isUploading}
        className={cn(
          "flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed transition-all",
          compact ? "h-24 w-24" : "w-full h-36",
          "border-border/60 bg-muted/30 hover:border-primary/50 hover:bg-primary/5 disabled:opacity-60"
        )}
      >
        {isUploading ? (
          <>
            <Loader2 className="h-5 w-5 text-primary animate-spin" />
            <span className="text-xs text-muted-foreground">{progress}%</span>
          </>
        ) : (
          <>
            <Upload className="h-5 w-5 text-muted-foreground" />
            {label && <span className="text-xs text-muted-foreground text-center px-2">{label}{required && " *"}</span>}
          </>
        )}
      </button>
    </>
  );
}

function MultiImageUpload({
  urls,
  onChange,
  label,
  required,
}: {
  urls: string[];
  onChange: (urls: string[]) => void;
  label?: string;
  required?: boolean;
}) {
  return (
    <div className="space-y-2">
      {label && (
        <label className="text-xs font-bold text-muted-foreground">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        {urls.map((url, i) => (
          <ImageUploadButton
            key={i}
            existingUrl={url}
            onUploaded={() => {}}
            onRemove={() => onChange(urls.filter((_, j) => j !== i))}
            compact
          />
        ))}
        <ImageUploadButton
          onUploaded={(url) => onChange([...urls, url])}
          compact
          label="إضافة"
        />
      </div>
      {urls.length === 0 && required && (
        <p className="text-xs text-muted-foreground">يجب رفع صورة واحدة على الأقل</p>
      )}
    </div>
  );
}

function SingleFileUpload({
  url,
  onChange,
  accept = "image/*",
  placeholder = "ارفع ملفاً",
}: {
  url: string;
  onChange: (url: string) => void;
  accept?: string;
  placeholder?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { uploadFile, isUploading, progress } = useUpload();
  const { toast } = useToast();

  const handleFile = async (file: File) => {
    const res = await uploadFile(file);
    if (res) onChange(`/api/storage/objects${res.objectPath.replace(/^\/objects/, "")}`);
    else toast({ title: "فشل رفع الملف، حاول مرة أخرى", variant: "destructive" });
  };

  const isPdf = url && url.toLowerCase().endsWith(".pdf");
  const isImage = url && !isPdf;

  if (url) {
    return (
      <div className="flex items-center gap-3 rounded-xl border bg-muted/30 px-4 py-3">
        {isImage ? (
          <img src={url} alt="منيو" className="h-12 w-12 rounded-lg object-cover border shrink-0" />
        ) : (
          <div className="h-12 w-12 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
            <span className="text-primary text-xs font-black">PDF</span>
          </div>
        )}
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold text-foreground truncate">{isPdf ? "ملف PDF" : "صورة المنيو"}</p>
          <p className="text-[10px] text-muted-foreground mt-0.5">تم الرفع بنجاح</p>
        </div>
        <button
          type="button"
          onClick={() => onChange("")}
          className="w-7 h-7 rounded-full bg-red-100 text-red-600 flex items-center justify-center hover:bg-red-200 shrink-0"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    );
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ""; }}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={isUploading}
        className="w-full flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border/60 bg-muted/30 hover:border-primary/50 hover:bg-primary/5 transition-all h-12 disabled:opacity-60"
      >
        {isUploading ? (
          <><Loader2 className="h-4 w-4 text-primary animate-spin" /><span className="text-xs text-muted-foreground">{progress}%</span></>
        ) : (
          <><Upload className="h-4 w-4 text-muted-foreground" /><span className="text-xs text-muted-foreground">{placeholder}</span></>
        )}
      </button>
    </>
  );
}

const inputCls = "w-full h-10 rounded-xl border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30";

const Field = ({
  label, required, filled, children, col2,
}: {
  label: string;
  required?: boolean;
  filled?: boolean;
  children: React.ReactNode;
  col2?: boolean;
}) => (
  <div className={cn("space-y-1.5", col2 && "md:col-span-2")}>
    <label className="text-xs font-bold text-muted-foreground flex items-center gap-1">
      {label}
      {required && !filled && <span className="text-red-500 text-[10px]">*</span>}
      {required && filled && (
        <span className="text-emerald-500 text-[10px] font-black">✓</span>
      )}
    </label>
    {children}
  </div>
);

export default function RegisterPage() {
  const { data: cities } = useListCities();
  const { toast } = useToast();
  const createRestaurant = useCreateRestaurant();
  const [done, setDone] = useState(false);
  const [showPass, setShowPass] = useState(false);

  const [kind, setKind] = useState<"restaurant" | "cafe">("restaurant");
  const [termsAccepted, setTermsAccepted] = useState(false);

  const [showConfirm, setShowConfirm] = useState(false);
  const [confirmBlurred, setConfirmBlurred] = useState(false);

  const [form, setForm] = useState({
    cityId: "",
    name: "",
    summary: "",
    phone: "",
    googleMapsUrl: "",
    cuisineType: "",
    email: "",
    password: "",
    confirmPassword: "",
    commercialRegName: "",
    commercialRegNumber: "",
  });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((p) => ({ ...p, [k]: e.target.value }));

  const [logoUrl, setLogoUrl] = useState("");
  const [commercialRegUrl, setCommercialRegUrl] = useState("");
  const [venueImages, setVenueImages] = useState<string[]>([]);

  const mealTypes = kind === "restaurant" ? RESTAURANT_MEAL_TYPES : CAFE_MEAL_TYPES;

  const emptyPkg = (): PackageData => ({ imageUrls: [], menuUrl: "", price: "", shortDescription: "", title: "" });
  const [packages, setPackages] = useState<Record<MealKey, PackageData>>({
    breakfast: emptyPkg(),
    lunch: emptyPkg(),
    dinner: emptyPkg(),
    evening: emptyPkg(),
  });
  const updatePkg = (key: MealKey, field: keyof PackageData, val: string | string[]) =>
    setPackages((p) => ({ ...p, [key]: { ...p[key], [field]: val } }));

  const handleSubmit = () => {
    if (!form.cityId || !form.name || !form.phone || !form.googleMapsUrl) {
      toast({ title: "يرجى ملء الحقول الإلزامية", variant: "destructive" }); return;
    }
    if (!form.email || !form.password) {
      toast({ title: "يرجى إدخال البريد الإلكتروني وكلمة المرور", variant: "destructive" }); return;
    }
    if (form.password !== form.confirmPassword) {
      toast({ title: "كلمة المرور وتأكيدها غير متطابقتين", variant: "destructive" }); return;
    }
    if (!form.commercialRegName || !form.commercialRegNumber) {
      toast({ title: "يرجى إدخال اسم السجل التجاري ورقمه", variant: "destructive" }); return;
    }
    if (!commercialRegUrl) {
      toast({ title: "يرجى رفع صورة السجل التجاري", variant: "destructive" }); return;
    }
    if (!logoUrl) {
      toast({ title: "يرجى رفع صورة الشعار", variant: "destructive" }); return;
    }
    if (venueImages.length === 0) {
      toast({ title: "يرجى رفع صورة واحدة على الأقل لمكان المنشأة", variant: "destructive" }); return;
    }
    for (const mt of mealTypes) {
      const pkg = packages[mt.key];
      if (pkg.imageUrls.length === 0 || !pkg.price || !pkg.shortDescription) {
        toast({ title: `يرجى إكمال بيانات ${mt.label} (صورة + وصف + سعر)`, variant: "destructive" }); return;
      }
    }
    if (!termsAccepted) {
      toast({ title: "يرجى الموافقة على الشروط والأحكام", variant: "destructive" }); return;
    }

    const pkgsPayload = mealTypes.map((mt) => ({
      mealType: mt.key,
      title: packages[mt.key].title || mt.label,
      imageUrls: packages[mt.key].imageUrls,
      menuUrl: packages[mt.key].menuUrl || undefined,
      price: Number(packages[mt.key].price) || 0,
      shortDescription: packages[mt.key].shortDescription,
    }));

    createRestaurant.mutate(
      {
        data: {
          cityId: Number(form.cityId),
          kind,
          name: form.name,
          logoUrl,
          summary: form.summary || "لا يوجد وصف",
          phone: form.phone,
          googleMapsUrl: form.googleMapsUrl,
          cuisineType: kind === "restaurant" ? (form.cuisineType || undefined) : undefined,
          email: form.email,
          password: form.password,
          commercialRegImageUrl: commercialRegUrl,
          commercialRegName: form.commercialRegName,
          commercialRegNumber: form.commercialRegNumber,
          venueImages,
          packages: pkgsPayload,
        },
      },
      {
        onSuccess: () => setDone(true),
        onError: () => toast({ title: "حدث خطأ، حاول مرة أخرى", variant: "destructive" }),
      }
    );
  };

  if (done) {
    return (
      <div className="min-h-[80dvh] flex flex-col items-center justify-center text-center gap-6 animate-in fade-in duration-500 px-4">
        <div className="w-20 h-20 rounded-full bg-emerald-100 flex items-center justify-center">
          <CheckCircle className="h-10 w-10 text-emerald-600" />
        </div>
        <div className="max-w-sm">
          <h1 className="text-2xl font-black">تم استلام طلبك المكتمل!</h1>
          <p className="text-muted-foreground mt-3 text-sm leading-7">
            طلبك قيد المراجعة التقنية والقانونية من قِبل الإدارة. سنتواصل معك على البريد الإلكتروني عند اعتماد حسابك.
          </p>
        </div>
        <div className="flex gap-3">
          <Link href="/">
            <Button className="rounded-2xl px-6">الذهاب للرئيسية</Button>
          </Link>
          <Link href="/management">
            <Button variant="outline" className="rounded-2xl px-6">صفحة الإدارة</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-in fade-in duration-500 pb-24">

      <Link href="/management" className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors w-fit">
        <ChevronLeft className="h-4 w-4" />
        العودة لصفحة الإدارة
      </Link>

      <div className="relative overflow-hidden rounded-[2rem] bg-[linear-gradient(135deg,hsl(var(--primary)/0.15),hsl(var(--primary)/0.06)_40%,hsl(var(--background))_100%)] border p-6 md:p-8">
        <div className="absolute -top-10 left-10 h-32 w-32 rounded-full bg-primary/10 blur-3xl" />
        <div className="relative space-y-1">
          <Badge className="bg-primary/10 text-primary border-none rounded-full text-xs mb-2">تسجيل جديد</Badge>
          <h1 className="text-2xl font-black">سجّل منشأتك في سيت منيو</h1>
          <p className="text-muted-foreground text-sm">أكمل جميع البيانات والصور لإرسال الطلب للمراجعة.</p>
        </div>
      </div>

      {/* ── 1. نوع المنشأة ── */}
      <div className="grid grid-cols-2 gap-3">
        {[
          { value: "restaurant" as const, label: "مطعم", icon: Store, desc: "فطور، غداء، عشاء" },
          { value: "cafe" as const, label: "كفيه", icon: Coffee, desc: "فطور، قهوة مساء" },
        ].map((opt) => {
          const Icon = opt.icon;
          return (
            <button key={opt.value} onClick={() => setKind(opt.value)}
              className={cn("p-4 rounded-2xl border-2 text-right transition-all space-y-1",
                kind === opt.value ? "border-primary bg-primary/5" : "border-border bg-card hover:border-primary/40")}>
              <div className="flex items-center gap-2">
                <div className={cn("w-8 h-8 rounded-xl flex items-center justify-center", kind === opt.value ? "bg-primary text-white" : "bg-muted")}>
                  <Icon className="h-4 w-4" />
                </div>
                <span className="font-black">{opt.label}</span>
              </div>
              <p className="text-xs text-muted-foreground">{opt.desc}</p>
            </button>
          );
        })}
      </div>

      {/* ── 2. بيانات المنشأة ── */}
      <Card className="rounded-[1.5rem] border-border/60 shadow-sm">
        <CardHeader className="border-b px-6 py-4 bg-muted/30">
          <CardTitle className="font-black text-base">بيانات المنشأة</CardTitle>
        </CardHeader>
        <CardContent className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="المدينة" required filled={!!form.cityId}>
              <Select value={form.cityId} onValueChange={(v) => setForm((p) => ({ ...p, cityId: v }))}>
                <SelectTrigger className="rounded-xl h-10"><SelectValue placeholder="اختر المدينة" /></SelectTrigger>
                <SelectContent>{(cities ?? []).map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.nameAr}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label={kind === "restaurant" ? "اسم المطعم" : "اسم الكفيه"} required filled={!!form.name}>
              <input className={inputCls} placeholder="الاسم التجاري" value={form.name} onChange={set("name")} />
            </Field>
            <Field label="رابط خرائط Google" required filled={!!form.googleMapsUrl} col2>
              <input className={inputCls} placeholder="https://maps.google.com/..." value={form.googleMapsUrl} onChange={set("googleMapsUrl")} dir="ltr" />
            </Field>
            <Field label="رقم التواصل (واتساب / هاتف)" required filled={!!form.phone} col2>
              <input className={inputCls} placeholder="05xxxxxxxx" value={form.phone} onChange={set("phone")} dir="ltr" />
            </Field>
            {kind === "restaurant" && (
              <Field label="نوع المطبخ" filled={!!form.cuisineType}>
                <Select value={form.cuisineType} onValueChange={(v) => setForm((p) => ({ ...p, cuisineType: v }))}>
                  <SelectTrigger className="rounded-xl h-10"><SelectValue placeholder="اختر نوع المطبخ" /></SelectTrigger>
                  <SelectContent>{cuisineOptions.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
            )}
            <Field label="وصف مختصر" filled={!!form.summary} col2>
              <textarea className="w-full rounded-xl border bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none"
                rows={2} placeholder="نبذة مختصرة عن المنشأة" value={form.summary} onChange={set("summary")} />
            </Field>
          </div>
        </CardContent>
      </Card>

      {/* ── 3. بيانات الاتصال والتوثيق ── */}
      <Card className="rounded-[1.5rem] border-border/60 shadow-sm">
        <CardHeader className="border-b px-6 py-4 bg-muted/30">
          <CardTitle className="font-black text-base">بيانات الاتصال والتوثيق</CardTitle>
        </CardHeader>
        <CardContent className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="البريد الإلكتروني" required filled={!!form.email} col2>
              <input className={inputCls} placeholder="you@example.com" type="email" value={form.email} onChange={set("email")} dir="ltr" />
            </Field>
            <Field label="كلمة المرور" required filled={!!form.password}>
              <div className="relative">
                <input className={cn(inputCls, "pl-10")} placeholder="••••••••" type={showPass ? "text" : "password"} value={form.password} onChange={set("password")} dir="ltr" />
                <button type="button" onClick={() => setShowPass(!showPass)} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </Field>
            <Field
              label="تأكيد كلمة المرور"
              required
              filled={!!form.confirmPassword && form.password === form.confirmPassword}
            >
              <div className="relative">
                <input
                  className={cn(
                    inputCls, "pl-10",
                    confirmBlurred && form.confirmPassword && form.password !== form.confirmPassword
                      ? "border-red-400 focus:ring-red-300"
                      : confirmBlurred && form.confirmPassword && form.password === form.confirmPassword
                      ? "border-emerald-400 focus:ring-emerald-300"
                      : ""
                  )}
                  placeholder="••••••••"
                  type={showConfirm ? "text" : "password"}
                  value={form.confirmPassword}
                  onChange={set("confirmPassword")}
                  onBlur={() => setConfirmBlurred(true)}
                  dir="ltr"
                />
                <button type="button" onClick={() => setShowConfirm(!showConfirm)} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {confirmBlurred && form.confirmPassword && form.password !== form.confirmPassword && (
                <p className="text-xs text-red-500 mt-1">كلمة المرور غير متطابقة</p>
              )}
            </Field>

            <div className="md:col-span-2 border-t pt-4 mt-1">
              <p className="text-xs font-black text-muted-foreground mb-3">بيانات السجل التجاري</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Field label="اسم السجل التجاري" required filled={!!form.commercialRegName}>
                  <input className={inputCls} placeholder="الاسم المسجل تجارياً" value={form.commercialRegName} onChange={set("commercialRegName")} />
                </Field>
                <Field label="رقم السجل التجاري" required filled={!!form.commercialRegNumber}>
                  <input className={inputCls} placeholder="1010xxxxxxx" value={form.commercialRegNumber} onChange={set("commercialRegNumber")} dir="ltr" />
                </Field>
              </div>
            </div>

            <Field label="صورة السجل التجاري" required filled={!!commercialRegUrl} col2>
              <ImageUploadButton
                onUploaded={setCommercialRegUrl}
                existingUrl={commercialRegUrl}
                onRemove={() => setCommercialRegUrl("")}
                label="ارفع صورة السجل التجاري"
                required
              />
            </Field>
          </div>
        </CardContent>
      </Card>

      {/* ── 4. الهوية البصرية ── */}
      <Card className="rounded-[1.5rem] border-border/60 shadow-sm">
        <CardHeader className="border-b px-6 py-4 bg-muted/30">
          <CardTitle className="font-black text-base">الهوية البصرية</CardTitle>
        </CardHeader>
        <CardContent className="p-6 space-y-5">
          <Field label="صورة الشعار (Logo)" required filled={!!logoUrl}>
            <ImageUploadButton
              onUploaded={setLogoUrl}
              existingUrl={logoUrl}
              onRemove={() => setLogoUrl("")}
              label="ارفع شعار المنشأة"
              required
            />
          </Field>
          <MultiImageUpload
            urls={venueImages}
            onChange={setVenueImages}
            label="صور المكان (معرض الصور)"
            required
          />
        </CardContent>
      </Card>

      {/* ── 5. البكيجات والصور ── */}
      <Card className="rounded-[1.5rem] border-border/60 shadow-sm">
        <CardHeader className="border-b px-6 py-4 bg-muted/30">
          <CardTitle className="font-black text-base flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-primary" />
            {kind === "restaurant" ? "بكيجات الوجبات" : "بكيجات القهوة والفطور"}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-6 divide-y">
          {mealTypes.map((mt) => {
            const pkg = packages[mt.key];
            return (
              <div key={mt.key} className="py-5 first:pt-0 last:pb-0 space-y-4">
                <h3 className="font-black text-sm flex items-center gap-2">
                  <span className="w-6 h-6 rounded-lg bg-primary/10 text-primary flex items-center justify-center text-xs">
                    {mt.label.charAt(0)}
                  </span>
                  {mt.label}
                  <span className="text-red-500 text-xs mr-1">* إجباري</span>
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-muted-foreground">اسم البكيج</label>
                    <input
                      className={inputCls}
                      placeholder={`مثال: ${mt.label} للفرد`}
                      value={pkg.title}
                      onChange={(e) => updatePkg(mt.key, "title", e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-muted-foreground">السعر (ريال) <span className="text-red-500">*</span></label>
                    <input
                      className={inputCls}
                      type="number"
                      placeholder="0"
                      value={pkg.price}
                      onChange={(e) => updatePkg(mt.key, "price", e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5 md:col-span-2">
                    <label className="text-xs font-bold text-muted-foreground">الوصف <span className="text-red-500">*</span></label>
                    <textarea
                      className="w-full rounded-xl border bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none"
                      rows={2}
                      placeholder={`وصف ${mt.label} ومحتوياتها`}
                      value={pkg.shortDescription}
                      onChange={(e) => updatePkg(mt.key, "shortDescription", e.target.value)}
                    />
                  </div>
                </div>
                <MultiImageUpload
                  urls={pkg.imageUrls}
                  onChange={(urls) => updatePkg(mt.key, "imageUrls", urls)}
                  label={`صور ${mt.label}`}
                  required
                />
                {/* قائمة المنيو — اختيارية */}
                <div className="space-y-1.5 pt-1">
                  <label className="text-xs font-bold text-muted-foreground flex items-center gap-1">
                    قائمة المنيو
                    <span className="text-[10px] text-muted-foreground/60 font-normal">(اختياري — صورة أو PDF)</span>
                  </label>
                  <SingleFileUpload
                    url={pkg.menuUrl ?? ""}
                    onChange={(url) => updatePkg(mt.key, "menuUrl", url)}
                    accept="image/*,application/pdf"
                    placeholder="ارفع صورة المنيو أو ملف PDF"
                  />
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* ── 6. الشروط والأحكام ── */}
      <Card className="rounded-[1.5rem] border-border/60 shadow-sm">
        <CardContent className="p-6">
          <div className="flex items-start gap-3">
            <Checkbox
              id="terms"
              checked={termsAccepted}
              onCheckedChange={(v) => setTermsAccepted(!!v)}
              className="mt-0.5"
            />
            <label htmlFor="terms" className="text-sm leading-6 cursor-pointer select-none">
              أوافق على{" "}
              <span className="text-primary font-bold">الشروط والأحكام وسياسة الخصوصية</span>{" "}
              الخاصة بمنصة Set Menu.
            </label>
          </div>
        </CardContent>
      </Card>

      {/* ── 7. Submit ── */}
      <div className="flex gap-3">
        <Button
          onClick={handleSubmit}
          disabled={createRestaurant.isPending || !termsAccepted}
          className="h-12 px-8 rounded-2xl font-bold text-base shadow-lg shadow-primary/25 gap-2"
        >
          {createRestaurant.isPending ? (
            <><Loader2 className="h-4 w-4 animate-spin" /> جاري الإرسال...</>
          ) : (
            <><ArrowRight className="h-4 w-4" /> إرسال الطلب</>
          )}
        </Button>
        <Link href="/management">
          <Button variant="outline" className="h-12 px-6 rounded-2xl font-bold">إلغاء</Button>
        </Link>
      </div>

    </div>
  );
}
