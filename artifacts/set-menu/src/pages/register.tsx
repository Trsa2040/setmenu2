import { useRegisterOwnerAccount } from "@workspace/api-client-react";
import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import {
  Building2, ChevronLeft, Eye, EyeOff, Loader2, ShieldCheck,
  FileText, Phone, Mail, Lock, Hash, Receipt,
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
  const { refetch } = useAuth();
  const [, navigate] = useLocation();

  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [confirmBlurred, setConfirmBlurred] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [crFileUrl, setCrFileUrl] = useState("");

  const [form, setForm] = useState({
    companyName: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
    commercialRegNumber: "",
    vatNumber: "",
  });

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((p) => ({ ...p, [k]: e.target.value }));

  const handleSubmit = async () => {
    const trimmedEmail = form.email.trim().toLowerCase();
    const trimmedPhone = form.phone.trim().replace(/\s/g, "");
    const trimmedName  = form.companyName.trim();

    if (!trimmedName || !trimmedEmail || !trimmedPhone || !form.password) {
      toast({ title: "يرجى ملء جميع الحقول الإلزامية", variant: "destructive" });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      toast({ title: "البريد الإلكتروني غير صالح", variant: "destructive" });
      return;
    }
    if (!/^(\+?966|05)\d{8}$/.test(trimmedPhone)) {
      toast({ title: "رقم الهاتف غير صالح", description: "أدخل رقماً سعودياً صحيحاً (مثال: 05xxxxxxxx أو +966xxxxxxxxx)", variant: "destructive" });
      return;
    }
    if (form.password !== form.confirmPassword) {
      toast({ title: "كلمة المرور وتأكيدها غير متطابقتين", variant: "destructive" });
      return;
    }
    if (form.password.length < 8) {
      toast({ title: "كلمة المرور يجب أن تكون 8 أحرف على الأقل", variant: "destructive" });
      return;
    }
    if (!form.commercialRegNumber || form.commercialRegNumber.length !== 10) {
      toast({ title: "رقم السجل التجاري يجب أن يكون 10 أرقام", variant: "destructive" });
      return;
    }
    if (!crFileUrl) {
      toast({ title: "يرجى رفع صورة السجل التجاري", variant: "destructive" });
      return;
    }
    if (!termsAccepted) {
      toast({ title: "يرجى الموافقة على الشروط والأحكام", variant: "destructive" });
      return;
    }

    registerMutation.mutate(
      {
        data: {
          companyName: trimmedName,
          email: trimmedEmail,
          phone: trimmedPhone,
          password: form.password,
          commercialRegNumber: form.commercialRegNumber,
          vatNumber: form.vatNumber || undefined,
          commercialRegFileUrl: crFileUrl,
        },
      },
      {
        onSuccess: async () => {
          await refetch();
          navigate("/vendor");
        },
        onError: (err) => {
          const status = (err as { status?: number }).status;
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
                className={inputCls}
                placeholder="you@company.com"
                type="email"
                value={form.email}
                onChange={set("email")}
                dir="ltr"
                maxLength={254}
              />
            </Field>

            <Field label="رقم الجوال الرئيسي" required filled={!!form.phone} icon={Phone}
              hint="للتواصل وإرسال تنبيهات النظام">
              <input
                className={inputCls}
                placeholder="05XXXXXXXX"
                value={form.phone}
                onChange={set("phone")}
                dir="ltr"
                maxLength={15}
              />
            </Field>

            <Field label="كلمة المرور" required filled={!!form.password} icon={Lock}>
              <div className="relative">
                <input
                  className={cn(inputCls, "pl-10")}
                  placeholder="8 أحرف على الأقل"
                  type={showPass ? "text" : "password"}
                  value={form.password}
                  onChange={set("password")}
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

      {/* ── 2. البيانات التجارية والتوثيق ── */}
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

            <Field label="ملف السجل التجاري" required filled={!!crFileUrl} icon={FileText} col2
              hint="PDF أو صورة — للتحقق من قِبل الإدارة المركزية">
              <ImageUploadButton
                onUploaded={setCrFileUrl}
                existingUrl={crFileUrl}
                onRemove={() => setCrFileUrl("")}
                label="ارفع ملف السجل التجاري (PDF أو صورة)"
                required
              />
            </Field>
          </div>
        </CardContent>
      </Card>

      {/* ── 3. الشروط والأحكام ── */}
      <Card className="rounded-[1.5rem] border-border/60 shadow-sm">
        <CardContent className="p-5">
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

      {/* ── 4. Submit ── */}
      <div className="space-y-3">
        <Button
          onClick={() => { void handleSubmit(); }}
          disabled={registerMutation.isPending || !termsAccepted}
          className="w-full h-12 rounded-2xl font-bold text-base shadow-lg shadow-primary/25 gap-2"
        >
          {registerMutation.isPending ? (
            <><Loader2 className="h-4 w-4 animate-spin" /> جاري إنشاء الحساب...</>
          ) : (
            <><Building2 className="h-4 w-4" /> إنشاء حساب الإدارة الرئيسية</>
          )}
        </Button>

        <div className="rounded-xl bg-blue-50 border border-blue-200 p-4 text-sm text-blue-700 text-center leading-6">
          بعد إنشاء الحساب ستنتقل مباشرة للوحة التحكم حيث تُضيف فروعك ومنشآتك
        </div>

        <div className="text-center">
          <Link href="/vendor/login" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
            ← العودة لصفحة الإدارة
          </Link>
        </div>
      </div>

    </div>
  );
}
