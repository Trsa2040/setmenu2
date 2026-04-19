import { Link } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, BarChart3, Store, ShieldCheck } from "lucide-react";

export default function ManagementHome() {
  return (
    <div className="min-h-[70dvh] grid items-center animate-in fade-in duration-500">
      <section className="grid lg:grid-cols-[1.1fr_.9fr] gap-8 items-center">
        <div className="space-y-6">
          <div className="inline-flex items-center rounded-full bg-primary/10 px-4 py-2 text-sm font-medium text-primary">
            موقع إلكتروني مستقل للإدارة
          </div>
          <div className="space-y-4">
            <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight leading-tight">
              إدارة سيت منيو منفصلة عن تطبيق العملاء
            </h1>
            <p className="text-lg text-muted-foreground max-w-2xl leading-8">
              هذا القسم مخصص لصاحب المطعم والإدارة الكبرى فقط. التطبيق العام يبقى للزوار لاكتشاف المطاعم وحفظ المفضلة، بينما تتم إدارة البيانات والاشتراكات والإحصائيات من هنا.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <Link href="/management/owner">
              <Button size="lg" className="rounded-xl w-full sm:w-auto">
                دخول صاحب المطعم
                <ArrowLeft className="mr-2 h-4 w-4" />
              </Button>
            </Link>
            <Link href="/management/admin">
              <Button size="lg" variant="outline" className="rounded-xl w-full sm:w-auto">
                دخول الإدارة الكبرى
              </Button>
            </Link>
          </div>
        </div>

        <div className="grid gap-4">
          <Card className="rounded-3xl border-border/50 shadow-sm bg-primary/5">
            <CardContent className="p-6 flex gap-4 items-start">
              <div className="w-12 h-12 rounded-2xl bg-background text-primary flex items-center justify-center shadow-sm">
                <Store className="h-6 w-6" />
              </div>
              <div>
                <h2 className="font-bold text-xl mb-2">لوحة صاحب المطعم</h2>
                <p className="text-muted-foreground leading-7">تعديل بيانات المطعم، الصور، بكيجات الفطور والغداء والعشاء، ومتابعة الاشتراك والإحصائيات.</p>
              </div>
            </CardContent>
          </Card>
          <Card className="rounded-3xl border-border/50 shadow-sm bg-card">
            <CardContent className="p-6 flex gap-4 items-start">
              <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                <h2 className="font-bold text-xl mb-2">لوحة الإدارة الكبرى</h2>
                <p className="text-muted-foreground leading-7">إدارة المدن، اعتماد المطاعم، تفعيل وإيقاف الاشتراكات، ومراجعة نقرات الاتصال والموقع.</p>
              </div>
            </CardContent>
          </Card>
          <Card className="rounded-3xl border-border/50 shadow-sm bg-card">
            <CardContent className="p-6 flex gap-4 items-start">
              <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
                <BarChart3 className="h-6 w-6" />
              </div>
              <div>
                <h2 className="font-bold text-xl mb-2">بيانات حقيقية قابلة للقياس</h2>
                <p className="text-muted-foreground leading-7">كل ضغط على الاتصال أو الموقع أو المشاركة يتم تسجيله ليظهر داخل لوحة الإدارة.</p>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  );
}
