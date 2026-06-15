import { Link } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, BarChart3, Store, ShieldCheck, Sparkles, TrendingUp, PlusCircle, Coffee } from "lucide-react";
import { Badge } from "@/components/ui/badge";

const features = [
  {
    icon: Store,
    title: "لوحة صاحب المطعم",
    desc: "تعديل بيانات المطعم، الصور، بكيجات الفطور والغداء والعشاء، ومتابعة الاشتراك والإحصائيات.",
    color: "bg-primary/10 text-primary",
    href: "/management/owner",
  },
  {
    icon: ShieldCheck,
    title: "لوحة الإدارة الكبرى",
    desc: "إدارة المطاعم والكفيهات، الاعتماد، الاشتراكات، الإعلانات، والفواتير.",
    color: "bg-indigo-100 text-indigo-600",
    href: "/management/admin",
  },
  {
    icon: PlusCircle,
    title: "تسجيل مطعم أو كفيه جديد",
    desc: "أصحاب المنشآت الجدد يمكنهم تسجيل بياناتهم مباشرة. الطلب يُرسل للمراجعة والاعتماد.",
    color: "bg-emerald-100 text-emerald-600",
    href: "/management/register",
  },
  {
    icon: BarChart3,
    title: "بيانات حقيقية قابلة للقياس",
    desc: "كل ضغط على الاتصال أو الموقع أو المشاركة يتم تسجيله ليظهر داخل لوحة الإدارة.",
    color: "bg-amber-100 text-amber-600",
    href: null,
  },
];

export default function ManagementHome() {
  return (
    <div className="min-h-[80dvh] grid items-center animate-in fade-in duration-500">
      <section className="grid lg:grid-cols-[1.2fr_1fr] gap-12 items-center">

        {/* Left / Hero */}
        <div className="space-y-8">
          <Badge className="bg-primary/10 text-primary border-none rounded-full px-4 py-1.5 gap-2 text-xs font-bold shadow-sm">
            <Sparkles className="h-3 w-3" />
            موقع إلكتروني مستقل للإدارة
          </Badge>

          <div className="space-y-5">
            <h1 className="text-4xl md:text-6xl font-black tracking-tight leading-tight">
              إدارة{" "}
              <span className="bg-gradient-to-l from-primary via-amber-500 to-orange-500 bg-clip-text text-transparent">
                سيت منيو
              </span>
              <br />
              منفصلة عن تطبيق العملاء
            </h1>
            <p className="text-lg text-muted-foreground max-w-xl leading-8">
              هذا القسم مخصص لصاحب المطعم والإدارة الكبرى فقط. التطبيق العام يبقى للزوار لاكتشاف المطاعم وحفظ المفضلة، بينما تتم إدارة البيانات والاشتراكات والإحصائيات من هنا.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <Link href="/management/owner">
              <Button size="lg" className="rounded-2xl w-full sm:w-auto h-14 px-8 text-base font-bold shadow-lg shadow-primary/25 gap-2">
                دخول صاحب المطعم
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/management/admin">
              <Button size="lg" variant="outline" className="rounded-2xl w-full sm:w-auto h-14 px-8 text-base font-bold border-2">
                دخول الإدارة الكبرى
              </Button>
            </Link>
          </div>

          <div className="flex items-center gap-6 text-sm text-muted-foreground">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" />
              <span>تحليلات فورية</span>
            </div>
            <div className="w-px h-4 bg-border" />
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>إدارة متكاملة</span>
            </div>
          </div>
        </div>

        {/* Right / Feature Cards */}
        <div className="grid gap-4">
          {features.map((f) => {
            const Icon = f.icon;
            const card = (
              <Card
                key={f.title}
                className={`rounded-[1.5rem] border-border/60 shadow-sm bg-card/90 backdrop-blur transition-all duration-300 ${f.href ? "hover:shadow-xl hover:-translate-y-1 cursor-pointer" : ""}`}
              >
                <CardContent className="p-6 flex gap-5 items-start">
                  <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${f.color}`}>
                    <Icon className="h-7 w-7" />
                  </div>
                  <div className="space-y-2">
                    <h2 className="font-black text-lg tracking-tight">{f.title}</h2>
                    <p className="text-muted-foreground leading-7 text-sm">{f.desc}</p>
                  </div>
                </CardContent>
              </Card>
            );
            return f.href ? <Link key={f.title} href={f.href}>{card}</Link> : card;
          })}
        </div>
      </section>
    </div>
  );
}
