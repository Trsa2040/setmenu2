import { useCreateRestaurant, useListCities } from "@workspace/api-client-react";
import { useState } from "react";
import { Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import {
  Store, Coffee, CheckCircle, ArrowRight, ChevronLeft,
  Eye, EyeOff, Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ImageUploadButton } from "@/components/image-upload";

const inputCls = "w-full h-10 rounded-xl border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30";

const Field = ({
  label, required, filled, children, col2,
}: {
  label: string; required?: boolean; filled?: boolean; children: React.ReactNode; col2?: boolean;
}) => (
  <div className={cn("space-y-1.5", col2 && "md:col-span-2")}>
    <label className="text-xs font-bold text-muted-foreground flex items-center gap-1.5">
      {label}
      {required && <span className="text-red-500">*</span>}
      {filled && <span className="text-emerald-500 text-[10px] font-black">✓</span>}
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
  const [showConfirm, setShowConfirm] = useState(false);
  const [confirmBlurred, setConfirmBlurred] = useState(false);

  const [kind, setKind] = useState<"restaurant" | "cafe">("restaurant");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [commercialRegUrl, setCommercialRegUrl] = useState("");

  const [form, setForm] = useState({
    cityId: "",
    name: "",
    phone: "",
    email: "",
    password: "",
    confirmPassword: "",
    commercialRegName: "",
    commercialRegNumber: "",
  });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((p) => ({ ...p, [k]: e.target.value }));

  const handleSubmit = () => {
    if (!form.cityId || !form.name || !form.phone) {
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
    if (!termsAccepted) {
      toast({ title: "يرجى الموافقة على الشروط والأحكام", variant: "destructive" }); return;
    }

    createRestaurant.mutate(
      {
        data: {
          cityId: Number(form.cityId),
          kind,
          name: form.name,
          phone: form.phone,
          email: form.email,
          password: form.password,
          commercialRegImageUrl: commercialRegUrl,
          commercialRegName: form.commercialRegName,
          commercialRegNumber: form.commercialRegNumber,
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
          <h1 className="text-2xl font-black">تم استلام طلبك!</h1>
          <p className="text-muted-foreground mt-3 text-sm leading-7">
            طلبك قيد المراجعة من قِبل الإدارة. سنتواصل معك على البريد الإلكتروني عند اعتماد حسابك، وبعدها ستتمكن من إكمال تهيئة منشأتك كاملاً.
          </p>
        </div>
        <div className="flex gap-3">
          <Link href="/"><Button className="rounded-2xl px-6">الذهاب للرئيسية</Button></Link>
          <Link href="/management"><Button variant="outline" className="rounded-2xl px-6">صفحة الإدارة</Button></Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto space-y-6 animate-in fade-in duration-500 pb-24">

      <Link href="/management" className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors w-fit">
        <ChevronLeft className="h-4 w-4" />
        العودة لصفحة الإدارة
      </Link>

      {/* Header */}
      <div className="relative overflow-hidden rounded-[2rem] bg-[linear-gradient(135deg,hsl(var(--primary)/0.15),hsl(var(--primary)/0.06)_40%,hsl(var(--background))_100%)] border p-6 md:p-8">
        <div className="absolute -top-10 left-10 h-32 w-32 rounded-full bg-primary/10 blur-3xl" />
        <div className="relative space-y-1">
          <Badge className="bg-primary/10 text-primary border-none rounded-full text-xs mb-2">تسجيل جديد</Badge>
          <h1 className="text-2xl font-black">سجّل منشأتك في سيت منيو</h1>
          <p className="text-muted-foreground text-sm leading-6">
            أكمل البيانات الأساسية لتقديم طلبك. بعد الاعتماد ستكمل الهوية البصرية والمنيو من لوحة التحكم.
          </p>
        </div>
      </div>

      {/* ── 1. نوع المنشأة ── */}
      <div className="grid grid-cols-2 gap-3">
        {[
          { value: "restaurant" as const, label: "مطعم", icon: Store, desc: "فطور · غداء · عشاء" },
          { value: "cafe" as const, label: "كفيه", icon: Coffee, desc: "فطور · قهوة مساء" },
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
            <Field label="رقم التواصل (واتساب / هاتف)" required filled={!!form.phone} col2>
              <input className={inputCls} placeholder="05xxxxxxxx" value={form.phone} onChange={set("phone")} dir="ltr" />
            </Field>
          </div>
        </CardContent>
      </Card>

      {/* ── 3. بيانات الاتصال والتوثيق ── */}
      <Card className="rounded-[1.5rem] border-border/60 shadow-sm">
        <CardHeader className="border-b px-6 py-4 bg-muted/30">
          <CardTitle className="font-black text-base">بيانات الدخول والتوثيق</CardTitle>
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
            <Field label="تأكيد كلمة المرور" required filled={!!form.confirmPassword && form.password === form.confirmPassword}>
              <div className="relative">
                <input
                  className={cn(inputCls, "pl-10",
                    confirmBlurred && form.confirmPassword && form.password !== form.confirmPassword ? "border-red-400" : "")}
                  placeholder="••••••••" type={showConfirm ? "text" : "password"}
                  value={form.confirmPassword} onChange={set("confirmPassword")} onBlur={() => setConfirmBlurred(true)} dir="ltr"
                />
                <button type="button" onClick={() => setShowConfirm(!showConfirm)} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {confirmBlurred && form.confirmPassword && form.password !== form.confirmPassword && (
                <p className="text-xs text-red-500 mt-1">كلمة المرور غير متطابقة</p>
              )}
            </Field>

            <div className="md:col-span-2 border-t pt-4 mt-1 space-y-4">
              <p className="text-xs font-black text-muted-foreground">بيانات السجل التجاري</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Field label="اسم السجل التجاري" required filled={!!form.commercialRegName}>
                  <input className={inputCls} placeholder="الاسم المسجل تجارياً" value={form.commercialRegName} onChange={set("commercialRegName")} />
                </Field>
                <Field label="رقم السجل التجاري" required filled={!!form.commercialRegNumber}>
                  <input className={inputCls} placeholder="1010xxxxxxx" value={form.commercialRegNumber} onChange={set("commercialRegNumber")} dir="ltr" />
                </Field>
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
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── 4. الشروط والأحكام ── */}
      <Card className="rounded-[1.5rem] border-border/60 shadow-sm">
        <CardContent className="p-6">
          <div className="flex items-start gap-3">
            <Checkbox id="terms" checked={termsAccepted} onCheckedChange={(v) => setTermsAccepted(!!v)} className="mt-0.5" />
            <label htmlFor="terms" className="text-sm leading-6 cursor-pointer select-none">
              أوافق على{" "}
              <span className="text-primary font-bold">الشروط والأحكام وسياسة الخصوصية</span>{" "}
              الخاصة بمنصة Set Menu.
            </label>
          </div>
        </CardContent>
      </Card>

      {/* ── 5. Submit ── */}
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
