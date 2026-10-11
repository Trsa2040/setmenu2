import { useGetOwnerRegistrationAgreement, useListCities, useRegisterOwnerAccount } from "@workspace/api-client-react";
import { useState, useEffect } from "react";
import { PasswordWhitespaceHint } from "@/components/password-whitespace-hint";
import { Link, useLocation } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import {
  Building2, ChevronLeft, Eye, EyeOff, Loader2, ShieldCheck,
  FileText, Phone, Mail, Lock, Hash, Receipt, MapPin, Image,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ImageUploadButton } from "@/components/image-upload";
import { useAuth } from "@/lib/auth";

const inputCls =
  "w-full h-11 rounded-xl border-2 border-border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/60 transition-colors";

const Field = ({
  label, required, filled, hint, icon: Icon, children, col2,
}: {
  label: string;
  required?: boolean;
  filled?: boolean;
  hint?: string;
  icon?: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
  col2?: boolean;
}) => (
  <div className={cn("space-y-1.5", col2 && "md:col-span-2")}>
    <label className="text-xs font-bold text-muted-foreground flex items-center gap-1.5">
      {Icon && <Icon className="h-3.5 w-3.5" />}
      {label}
      {required && <span className="text-red-500">*</span>}
      {filled && <span className="text-emerald-500 text-[10px] font-black">✓</span>}
    </label>
    {children}
    {hint && <p className="text-[11px] text-muted-foreground/70 leading-4">{hint}</p>}
  </div>
);

export default function RegisterPage() {
  const { toast } = useToast();
  const registerMutation = useRegisterOwnerAccount();
  const agreementQuery = useGetOwnerRegistrationAgreement();
  const { data: cities = [], isLoading: citiesLoading } = useListCities();
  const { user } = useAuth();
  const [, navigate] = useLocation();

  // Redirect already-authenticated owners to their dashboard
  useEffect(() => {
    if (user) navigate("/vendor", { replace: true });
  }, [user]);

  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [confirmBlurred, setConfirmBlurred] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [crFileUrl, setCrFileUrl] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [isUploadingCr, setIsUploadingCr] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [form, setForm] = useState({
    companyName: "",
    establishmentName: "",
    cityId: "",
    kind: "restaurant" as "restaurant" | "cafe",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
    commercialRegNumber: "",
    vatNumber: "",
  });
  const passwordChecks = {
    minimumLength: form.password.length >= 8,
    hasDigit: /[0-9]/.test(form.password),
    hasSpecialCharacter: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>/?]/.test(form.password),
  };
  const passwordIsStrong = Object.values(passwordChecks).every(Boolean);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((p) => ({ ...p, [k]: e.target.value }));

  const handleSubmit = async () => {
    const trimmedEmail = form.email.trim().toLowerCase();
    const trimmedPhone = form.phone.trim().replace(/\s/g, "");
    const trimmedName  = form.companyName.trim();
    const trimmedEstablishmentName = form.establishmentName.trim();
    const registrationAgreement = agreementQuery.data;

    const errs: Record<string, string> = {};
    if (!trimmedName)      errs.companyName = "اسم الشركة مطلوب";
    if (!trimmedEstablishmentName) errs.establishmentName = "اسم المنشأة مطلوب";
    if (!form.cityId) errs.cityId = "اختر المدينة";
    if (!logoUrl) errs.logoUrl = "يرجى رفع شعار المنشأة";
    if (!trimmedEmail)     errs.email = "البريد الإلكتروني مطلوب";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) errs.email = "البريد الإلكتروني غير صالح";
    if (!trimmedPhone)     errs.phone = "رقم الهاتف مطلوب";
    else if (!/^(05\d{8}|\+9665\d{8})$/.test(trimmedPhone)) errs.phone = "أدخل رقماً سعودياً (05XXXXXXXX أو +9665XXXXXXXX)";
    if (!form.password)    errs.password = "كلمة المرور مطلوبة";
    else if (form.password.length < 8) errs.password = "8 أحرف على الأقل";
    else if (form.password.length > 128) errs.password = "كلمة المرور طويلة جداً";
    else if (!/[0-9]/.test(form.password)) errs.password = "يجب أن تحتوي على رقم واحد على الأقل";
    else if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>/?]/.test(form.password)) errs.password = "يجب أن تحتوي على رمز خاص واحد على الأقل";
    if (form.password && form.confirmPassword && form.password !== form.confirmPassword) errs.confirmPassword = "كلمتا المرور غير متطابقتين";
    if (!form.commercialRegNumber || form.commercialRegNumber.length !== 10) errs.commercialRegNumber = "السجل التجاري يجب أن يكون 10 أرقام";
    if (!crFileUrl)        errs.crFile = "يرجى رفع صورة السجل التجاري";
    if (agreementQuery.isError || !registrationAgreement) errs.terms = "تعذّر تحميل اتفاقية التسجيل. أعد المحاولة قبل المتابعة.";
    else if (!termsAccepted) errs.terms = "يرجى قراءة اتفاقية التسجيل والموافقة عليها";

    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;
    if (!registrationAgreement) return;

    registerMutation.mutate(
      {
        data: {
          companyName: trimmedName,
          establishmentName: trimmedEstablishmentName,
          cityId: Number(form.cityId),
          kind: form.kind,
          logoUrl,
          email: trimmedEmail,
          phone: trimmedPhone,
          password: form.password,
          commercialRegNumber: form.commercialRegNumber,
          vatNumber: form.vatNumber || undefined,
          commercialRegFileUrl: crFileUrl,
          agreementVersion: registrationAgreement.version,
          agreementAccepted: true,
        },
      },
      {
        onSuccess: () => {
          navigate(`/vendor/verify-email?email=${encodeURIComponent(trimmedEmail)}`);
        },
        onError: (err) => {
          const status = (err as { status?: number }).status;
          if (status === 503) {
            toast({ title: "تم إنشاء الحساب، لكن تعذر إرسال الرابط. يمكنك طلب رابط جديد من صفحة التحقق.", variant: "destructive" });
            navigate(`/vendor/verify-email?email=${encodeURIComponent(trimmedEmail)}`);
            return;
          }
          const msg =
            status === 409
              ? "البريد الإلكتروني مسجّل مسبقاً — يمكنك تسجيل الدخول مباشرةً"
              : status === 400
              ? "بيانات غير صالحة — يرجى مراجعة جميع الحقول"
              : "حدث خطأ في الاتصال، حاول مرة أخرى";
          toast({ title: msg, variant: "destructive" });
        },
      }
    );
  };

  return (
    <div className="max-w-xl mx-auto space-y-6 animate-in fade-in duration-500 pb-24" dir="rtl">

      <Link href="/vendor/login" className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors w-fit">
        <ChevronLeft className="h-4 w-4" />
        العودة لصفحة الإدارة
      </Link>

      {/* ── Header ── */}
      <div className="relative overflow-hidden rounded-[2rem] bg-[linear-gradient(135deg,hsl(var(--primary)/0.15),hsl(var(--primary)/0.06)_40%,hsl(var(--background))_100%)] border p-6 md:p-8">
        <div className="absolute -top-10 left-10 h-32 w-32 rounded-full bg-primary/10 blur-3xl" />
        <div className="relative space-y-2">
          <Badge className="bg-primary/10 text-primary border-none rounded-full text-xs mb-1">تسجيل حساب جديد</Badge>
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-primary/15 flex items-center justify-center shrink-0">
              <Building2 className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-black leading-tight">إنشاء حساب الإدارة الرئيسية</h1>
              <p className="text-muted-foreground text-sm">سجّل شركتك أو مؤسستك وابدأ في إدارة فروعك</p>
            </div>
          </div>
        </div>
      </div>

      {/* Progress indicator */}
      <div className="flex items-center gap-3 text-sm">
        <div className="flex items-center gap-2 text-primary font-bold">
          <div className="w-6 h-6 rounded-full bg-primary text-white flex items-center justify-center text-xs font-black">1</div>
          إنشاء الحساب
        </div>
        <div className="flex-1 h-px bg-border" />
        <div className="flex items-center gap-2 text-muted-foreground">
          <div className="w-6 h-6 rounded-full bg-muted flex items-center justify-center text-xs font-bold">2</div>
          إضافة الفروع
        </div>
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void handleSubmit();
        }}
        className="space-y-6"
      >
        {/* ── 1. بيانات الحساب والاتصال ── */}
        <Card className="rounded-[1.5rem] border-border/60 shadow-sm">
        <CardHeader className="border-b px-6 py-4 bg-muted/30">
          <CardTitle className="font-black text-base flex items-center gap-2">
            <Mail className="h-4 w-4 text-primary" />
            بيانات الحساب والاتصال
          </CardTitle>
        </CardHeader>
        <CardContent className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="اسم الشركة / المؤسسة التجاري" required filled={!!form.companyName} icon={Building2} col2
              hint="الاسم الرسمي المسجل — يُعتمد كاسم رئيسي للحساب في اللوحة">
              <input
                className={inputCls}
                placeholder="مثال: شركة الأفق للمطاعم"
                value={form.companyName}
                onChange={set("companyName")}
                maxLength={100}
              />
            </Field>

            <Field label="البريد الإلكتروني" required filled={!!form.email} icon={Mail}
              hint="للدخول واستلام الفواتير والإشعارات القانونية">
              <input
                className={cn(inputCls, fieldErrors.email && "border-red-400 focus:border-red-400")}
                placeholder="you@company.com"
                type="email"
                value={form.email}
                onChange={(e) => { set("email")(e); if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: "" })); }}
                dir="ltr"
                maxLength={254}
              />
              {fieldErrors.email && <p className="text-xs text-red-500 mt-1">{fieldErrors.email}</p>}
            </Field>

            <Field label="رقم الجوال الرئيسي" required filled={!!form.phone} icon={Phone}
              hint="للتواصل وإرسال تنبيهات النظام">
              <input
                className={cn(inputCls, fieldErrors.phone && "border-red-400 focus:border-red-400")}
                placeholder="05XXXXXXXX"
                value={form.phone}
                onChange={(e) => { set("phone")(e); if (fieldErrors.phone) setFieldErrors((p) => ({ ...p, phone: "" })); }}
                dir="ltr"
                maxLength={15}
              />
              {fieldErrors.phone && <p className="text-xs text-red-500 mt-1">{fieldErrors.phone}</p>}
            </Field>

            <Field label="كلمة المرور" required filled={passwordIsStrong} icon={Lock}>
              <div className="relative">
                <input
                  className={cn(inputCls, "pl-10", fieldErrors.password && "border-red-400 focus:border-red-400")}
                  placeholder="8 أحرف على الأقل + رقم + رمز خاص"
                  type={showPass ? "text" : "password"}
                  value={form.password}
                  onChange={(e) => { set("password")(e); if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: "" })); }}
                  maxLength={128}
                  dir="ltr"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <ul className="space-y-1 pt-1 text-[11px]" aria-live="polite">
                <li className={cn(passwordChecks.minimumLength ? "text-emerald-600" : "text-muted-foreground")}>
                  {passwordChecks.minimumLength ? "✓" : "○"} 8 أحرف على الأقل
                </li>
                <li className={cn(passwordChecks.hasDigit ? "text-emerald-600" : "text-muted-foreground")}>
                  {passwordChecks.hasDigit ? "✓" : "○"} رقم واحد على الأقل
                </li>
                <li className={cn(passwordChecks.hasSpecialCharacter ? "text-emerald-600" : "text-muted-foreground")}>
                  {passwordChecks.hasSpecialCharacter ? "✓" : "○"} رمز خاص واحد على الأقل
                </li>
              </ul>
              <PasswordWhitespaceHint password={form.password} />
              {fieldErrors.password && <p className="text-xs text-red-500 mt-1">{fieldErrors.password}</p>}
            </Field>

            <Field
              label="تأكيد كلمة المرور"
              required
              filled={!!form.confirmPassword && form.password === form.confirmPassword}
              icon={Lock}
            >
              <div className="relative">
                <input
                  className={cn(
                    inputCls, "pl-10",
                    confirmBlurred && form.confirmPassword && form.password !== form.confirmPassword
                      ? "border-red-400 focus:border-red-400"
                      : ""
                  )}
                  placeholder="••••••••"
                  type={showConfirm ? "text" : "password"}
                  value={form.confirmPassword}
                  onChange={set("confirmPassword")}
                  onBlur={() => setConfirmBlurred(true)}
                  dir="ltr"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm(!showConfirm)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {confirmBlurred && form.confirmPassword && form.password !== form.confirmPassword && (
                <p className="text-xs text-red-500 mt-1">كلمة المرور غير متطابقة</p>
              )}
            </Field>
          </div>
        </CardContent>
        </Card>

        {/* ── 2. بيانات المنشأة الأولى ── */}
        <Card className="rounded-[1.5rem] border-border/60 shadow-sm">
          <CardHeader className="border-b px-6 py-4 bg-muted/30">
            <CardTitle className="font-black text-base flex items-center gap-2">
              <Building2 className="h-4 w-4 text-primary" />
              بيانات المنشأة الأولى
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="اسم المنشأة" required filled={!!form.establishmentName} icon={Building2}>
                <input
                  className={cn(inputCls, fieldErrors.establishmentName && "border-red-400")}
                  placeholder="مثال: مطعم الأفق"
                  value={form.establishmentName}
                  onChange={(event) => {
                    set("establishmentName")(event);
                    if (fieldErrors.establishmentName) setFieldErrors((current) => ({ ...current, establishmentName: "" }));
                  }}
                  maxLength={100}
                />
                {fieldErrors.establishmentName && <p className="text-xs text-red-500 mt-1">{fieldErrors.establishmentName}</p>}
              </Field>

              <Field label="المدينة" required filled={!!form.cityId} icon={MapPin}>
                <select
                  className={cn(inputCls, fieldErrors.cityId && "border-red-400")}
                  value={form.cityId}
                  onChange={(event) => {
                    setForm((current) => ({ ...current, cityId: event.target.value }));
                    if (fieldErrors.cityId) setFieldErrors((current) => ({ ...current, cityId: "" }));
                  }}
                  disabled={citiesLoading}
                >
                  <option value="">{citiesLoading ? "جارٍ تحميل المدن..." : "اختر المدينة"}</option>
                  {cities.map((city) => <option key={city.id} value={city.id}>{city.nameAr}</option>)}
                </select>
                {fieldErrors.cityId && <p className="text-xs text-red-500 mt-1">{fieldErrors.cityId}</p>}
              </Field>

              <Field label="نوع المنشأة" required filled icon={Building2}>
                <select
                  className={inputCls}
                  value={form.kind}
                  onChange={(event) => setForm((current) => ({
                    ...current,
                    kind: event.target.value as "restaurant" | "cafe",
                  }))}
                >
                  <option value="restaurant">مطعم</option>
                  <option value="cafe">مقهى</option>
                </select>
              </Field>

              <Field label="شعار المنشأة" required filled={!!logoUrl} icon={Image}>
                <ImageUploadButton
                  onUploaded={(url) => {
                    setLogoUrl(url);
                    setIsUploadingLogo(false);
                    if (fieldErrors.logoUrl) setFieldErrors((current) => ({ ...current, logoUrl: "" }));
                  }}
                  existingUrl={logoUrl}
                  onRemove={() => setLogoUrl("")}
                  onUploadStart={() => setIsUploadingLogo(true)}
                  label="ارفع شعار المنشأة"
                  required
                  aspectRatio={1}
                  maxWidth={800}
                  maxHeight={800}
                  fit="contain"
                />
                {fieldErrors.logoUrl && <p className="text-xs text-red-500 mt-1">{fieldErrors.logoUrl}</p>}
              </Field>
            </div>
          </CardContent>
        </Card>

        {/* ── 3. البيانات التجارية والتوثيق ── */}
        <Card className="rounded-[1.5rem] border-border/60 shadow-sm">
        <CardHeader className="border-b px-6 py-4 bg-muted/30">
          <CardTitle className="font-black text-base flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            البيانات التجارية والتوثيق
          </CardTitle>
        </CardHeader>
        <CardContent className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field
              label="رقم السجل التجاري (CR Number)"
              required
              filled={!!form.commercialRegNumber && form.commercialRegNumber.length === 10}
              icon={Hash}
              hint="10 خانات إلزامية حسب النظام السعودي"
            >
              <input
                className={cn(
                  inputCls,
                  form.commercialRegNumber && form.commercialRegNumber.length !== 10
                    ? "border-amber-400"
                    : ""
                )}
                placeholder="1010XXXXXX"
                value={form.commercialRegNumber}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, "").slice(0, 10);
                  setForm((p) => ({ ...p, commercialRegNumber: v }));
                }}
                maxLength={10}
                inputMode="numeric"
                dir="ltr"
              />
              {form.commercialRegNumber && form.commercialRegNumber.length !== 10 && (
                <p className="text-xs text-amber-600 mt-1">
                  {form.commercialRegNumber.length}/10 خانات
                </p>
              )}
            </Field>

            <Field
              label="الرقم الضريبي (VAT Number)"
              filled={!!form.vatNumber && form.vatNumber.length === 15}
              icon={Receipt}
              hint="اختياري — 15 خانة"
            >
              <input
                className={inputCls}
                placeholder="3XXXXXXXXXXX003"
                value={form.vatNumber}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, "").slice(0, 15);
                  setForm((p) => ({ ...p, vatNumber: v }));
                }}
                maxLength={15}
                inputMode="numeric"
                dir="ltr"
              />
            </Field>

            <Field label="صورة السجل التجاري" required filled={!!crFileUrl} icon={FileText} col2
              hint="صورة JPEG أو PNG أو WebP — للتحقق من قِبل الإدارة المركزية">
              <ImageUploadButton
                purpose="commercial_register"
                onUploaded={(url) => { setCrFileUrl(url); setIsUploadingCr(false); if (fieldErrors.crFile) setFieldErrors((p) => ({ ...p, crFile: "" })); }}
                existingUrl={crFileUrl}
                onRemove={() => setCrFileUrl("")}
                onUploadStart={() => setIsUploadingCr(true)}
                label="ارفع صورة السجل التجاري"
                required
              />
              {fieldErrors.crFile && <p className="text-xs text-red-500 mt-1">{fieldErrors.crFile}</p>}
            </Field>
          </div>
        </CardContent>
        </Card>

        {/* ── 4. اتفاقية التسجيل ── */}
        <Card className="rounded-[1.5rem] border-border/60 shadow-sm">
        <CardHeader className="border-b px-6 py-4 bg-muted/30">
          <CardTitle className="font-black text-base flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            اتفاقية التسجيل
          </CardTitle>
        </CardHeader>
        <CardContent className="p-5 space-y-4">
          {agreementQuery.isLoading ? (
            <div className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">جارٍ تحميل اتفاقية التسجيل...</div>
          ) : agreementQuery.isError || !agreementQuery.data ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              تعذّر تحميل الاتفاقية.{" "}
              <button type="button" onClick={() => void agreementQuery.refetch()} className="font-black underline">إعادة المحاولة</button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3 rounded-xl bg-primary/5 px-4 py-3 text-sm">
                <span className="font-black text-primary">اتفاقية التسجيل — الإصدار {agreementQuery.data.version}</span>
                <span className="text-xs text-muted-foreground">يجب الموافقة على هذا الإصدار لإكمال التسجيل</span>
              </div>
              <div className="max-h-52 overflow-y-auto whitespace-pre-wrap rounded-xl border bg-muted/30 p-4 text-sm leading-7 text-foreground">
                {agreementQuery.data.text}
              </div>
              <div className="flex items-start gap-3">
                <Checkbox
                  id="terms"
                  checked={termsAccepted}
                  onCheckedChange={(v) => { setTermsAccepted(!!v); if (fieldErrors.terms) setFieldErrors((p) => ({ ...p, terms: "" })); }}
                  className="mt-0.5"
                />
                <label htmlFor="terms" className="text-sm leading-6 cursor-pointer select-none">
                  قرأت اتفاقية التسجيل أعلاه وأوافق عليها وعلى الإصدار{" "}
                  <span className="text-primary font-bold">{agreementQuery.data.version}</span>.
                </label>
              </div>
            </>
          )}
          {fieldErrors.terms && <p className="text-xs text-red-500">{fieldErrors.terms}</p>}
        </CardContent>
        </Card>

        {/* ── 5. Submit ── */}
        <div className="space-y-3">
          <Button
            type="submit"
            disabled={registerMutation.isPending || !termsAccepted || !passwordIsStrong || isUploadingCr || isUploadingLogo || citiesLoading || agreementQuery.isLoading || agreementQuery.isError || !agreementQuery.data}
            className="w-full h-12 rounded-2xl font-bold text-base shadow-lg shadow-primary/25 gap-2"
          >
            {registerMutation.isPending ? (
              <><Loader2 className="h-4 w-4 animate-spin" /> جاري إنشاء الحساب...</>
            ) : (
              <><Building2 className="h-4 w-4" /> إنشاء حساب الإدارة الرئيسية</>
            )}
          </Button>

          <div className="rounded-xl bg-blue-50 border border-blue-200 p-4 text-sm text-blue-700 text-center leading-6">
            بعد إنشاء الحساب والمنشأة سنرسل رابط تأكيد إلى بريدك الإلكتروني. بعد تأكيد البريد انتظر موافقة الإدارة، وسيصلك القرار عبر البريد.
          </div>

          <div className="text-center">
            <Link href="/vendor/login" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
              ← العودة لصفحة الإدارة
            </Link>
          </div>
        </div>
      </form>

    </div>
  );
}
