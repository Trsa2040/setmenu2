import { useCreateRestaurant, useListCities } from "@workspace/api-client-react";
import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Store, Coffee, CheckCircle, ArrowRight, ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";

const cuisineOptions = [
  "مطبخ سعودي",
  "مطبخ عربي",
  "مطبخ بحريني",
  "مطبخ يمني",
  "شاورما وبروست",
  "مطبخ مكسيكي",
  "مطبخ إيطالي",
  "مطبخ هندي",
  "وجبات سريعة",
  "مأكولات بحرية",
  "مشويات",
  "حلويات",
];

export default function RegisterPage() {
  const [, navigate] = useLocation();
  const { data: cities } = useListCities();
  const { toast } = useToast();
  const createRestaurant = useCreateRestaurant();
  const [done, setDone] = useState(false);

  const [kind, setKind] = useState<"restaurant" | "cafe">("restaurant");
  const [form, setForm] = useState({
    cityId: "",
    name: "",
    logoUrl: "",
    summary: "",
    phone: "",
    googleMapsUrl: "",
    latitude: "",
    longitude: "",
    cuisineType: "",
    ownerName: "",
    ownerPhone: "",
  });

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((p) => ({ ...p, [k]: e.target.value }));

  const handleSubmit = () => {
    if (!form.cityId || !form.name || !form.phone || !form.googleMapsUrl) {
      toast({ title: "يرجى ملء الحقول الإلزامية", variant: "destructive" });
      return;
    }
    createRestaurant.mutate(
      {
        data: {
          cityId: Number(form.cityId),
          kind,
          name: form.name,
          logoUrl: form.logoUrl || "https://via.placeholder.com/200",
          summary: form.summary || "لا يوجد وصف",
          phone: form.phone,
          googleMapsUrl: form.googleMapsUrl,
          latitude: form.latitude || undefined,
          longitude: form.longitude || undefined,
          cuisineType: kind === "restaurant" ? (form.cuisineType || undefined) : undefined,
          ownerName: form.ownerName || undefined,
          ownerPhone: form.ownerPhone || undefined,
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
      <div className="min-h-[70dvh] flex flex-col items-center justify-center text-center gap-6 animate-in fade-in duration-500 px-4">
        <div className="w-20 h-20 rounded-full bg-emerald-100 flex items-center justify-center">
          <CheckCircle className="h-10 w-10 text-emerald-600" />
        </div>
        <div>
          <h1 className="text-2xl font-black">تم إرسال طلبك بنجاح!</h1>
          <p className="text-muted-foreground mt-2 text-sm leading-7">
            سيتم مراجعة بياناتك من قِبل فريق سيت منيو وسنتواصل معك قريباً لتفعيل حسابك.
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

  const Field = ({
    label,
    required,
    children,
    col2,
  }: {
    label: string;
    required?: boolean;
    children: React.ReactNode;
    col2?: boolean;
  }) => (
    <div className={cn("space-y-1.5", col2 && "md:col-span-2")}>
      <label className="text-xs font-bold text-muted-foreground">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      {children}
    </div>
  );

  const inputCls = "w-full h-10 rounded-xl border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30";

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-in fade-in duration-500 pb-20 md:pb-0">

      {/* Back */}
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
          <p className="text-muted-foreground text-sm">أدخل بيانات مطعمك أو كفيهك وسيتم مراجعتها من قِبل الإدارة.</p>
        </div>
      </div>

      {/* Kind selector */}
      <div className="grid grid-cols-2 gap-3">
        {[
          { value: "restaurant" as const, label: "مطعم", icon: Store, desc: "فطور، غداء، عشاء" },
          { value: "cafe" as const, label: "كفيه", icon: Coffee, desc: "قهوة، مشروبات، فطور" },
        ].map((opt) => {
          const Icon = opt.icon;
          return (
            <button
              key={opt.value}
              onClick={() => setKind(opt.value)}
              className={cn(
                "p-4 rounded-2xl border-2 text-right transition-all space-y-1",
                kind === opt.value ? "border-primary bg-primary/5" : "border-border bg-card hover:border-primary/40"
              )}
            >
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

      {/* Form */}
      <Card className="rounded-[1.5rem] border-border/60 shadow-sm">
        <CardHeader className="border-b px-6 py-4 bg-muted/30">
          <CardTitle className="font-black text-lg">بيانات المنشأة</CardTitle>
        </CardHeader>
        <CardContent className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

            <Field label="المدينة" required>
              <Select value={form.cityId} onValueChange={(v) => setForm((p) => ({ ...p, cityId: v }))}>
                <SelectTrigger className="rounded-xl h-10"><SelectValue placeholder="اختر المدينة" /></SelectTrigger>
                <SelectContent>
                  {(cities ?? []).map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.nameAr}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label={kind === "restaurant" ? "اسم المطعم" : "اسم الكفيه"} required>
              <input className={inputCls} placeholder="الاسم التجاري" value={form.name} onChange={set("name")} />
            </Field>

            <Field label="رقم الجوال" required>
              <input className={inputCls} placeholder="05xxxxxxxx" value={form.phone} onChange={set("phone")} dir="ltr" />
            </Field>

            <Field label="رابط خرائط Google" required>
              <input className={inputCls} placeholder="https://maps.google.com/..." value={form.googleMapsUrl} onChange={set("googleMapsUrl")} dir="ltr" />
            </Field>

            {kind === "restaurant" && (
              <Field label="نوع المطبخ">
                <Select value={form.cuisineType} onValueChange={(v) => setForm((p) => ({ ...p, cuisineType: v }))}>
                  <SelectTrigger className="rounded-xl h-10"><SelectValue placeholder="اختر نوع المطبخ" /></SelectTrigger>
                  <SelectContent>
                    {cuisineOptions.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
            )}

            <Field label="وصف مختصر" col2>
              <textarea
                className="w-full rounded-xl border bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none"
                rows={2}
                placeholder="نبذة مختصرة عن المنشأة وما تقدمه"
                value={form.summary}
                onChange={set("summary")}
              />
            </Field>

            <Field label="رابط الشعار (Logo URL)" col2>
              <input className={inputCls} placeholder="https://..." value={form.logoUrl} onChange={set("logoUrl")} dir="ltr" />
            </Field>

          </div>

          {/* Owner info section */}
          <div className="mt-6 pt-5 border-t space-y-4">
            <h3 className="font-black text-sm text-muted-foreground">بيانات صاحب المنشأة (اختياري)</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="اسم المالك">
                <input className={inputCls} placeholder="الاسم الكامل" value={form.ownerName} onChange={set("ownerName")} />
              </Field>
              <Field label="جوال التواصل">
                <input className={inputCls} placeholder="05xxxxxxxx" value={form.ownerPhone} onChange={set("ownerPhone")} dir="ltr" />
              </Field>
            </div>
          </div>

          <div className="flex gap-3 mt-6">
            <Button
              onClick={handleSubmit}
              disabled={createRestaurant.isPending}
              className="h-11 px-8 rounded-2xl font-bold text-base shadow-lg shadow-primary/25 gap-2"
            >
              {createRestaurant.isPending ? "جاري الإرسال..." : "إرسال الطلب"}
              <ArrowRight className="h-4 w-4" />
            </Button>
            <Link href="/management">
              <Button variant="outline" className="h-11 px-6 rounded-2xl font-bold">إلغاء</Button>
            </Link>
          </div>
        </CardContent>
      </Card>

    </div>
  );
}
