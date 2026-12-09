import { useState } from "react";
import { useCreateVisitorReport } from "@workspace/api-client-react";
import { CheckCircle2, Lightbulb, MessageCircleQuestion, Send, ShieldAlert, Sparkles } from "lucide-react";
import { ImageUploadButton } from "@/components/image-upload";
import { useToast } from "@/hooks/use-toast";
import { useVisitorAuth } from "@/components/visitor-auth";
import { useLanguage } from "@/lib/i18n";
import { trackEvent } from "@/lib/analytics";

type ReportType = "content_violation" | "complaint" | "suggestion";

const cards: Array<{ type: ReportType; title: string; description: string; icon: typeof ShieldAlert; tone: string }> = [
  { type: "content_violation", title: "بلاغ عن محتوى أو منشأة", description: "أبلغ عن بيانات غير دقيقة، محتوى مخالف، أو مشكلة في منشأة.", icon: ShieldAlert, tone: "bg-primary/10 text-primary" },
  { type: "complaint", title: "شكوى أو استفسار", description: "نستمع إلى ملاحظاتك حول تجربة استخدام المنصة.", icon: MessageCircleQuestion, tone: "bg-primary/10 text-primary" },
  { type: "suggestion", title: "اقتراح لتحسين سيت منيو", description: "شاركنا فكرة تساعدنا على جعل التجربة أفضل.", icon: Lightbulb, tone: "bg-primary/10 text-primary" },
];

export default function Contact() {
  const { direction } = useLanguage();
  const { requireVerification, isVerified } = useVisitorAuth();
  const { toast } = useToast();
  const createReport = useCreateVisitorReport();
  const [reportType, setReportType] = useState<ReportType>("content_violation");
  const [subject, setSubject] = useState("");
  const [details, setDetails] = useState("");
  const [imageUrl, setImageUrl] = useState<string | undefined>();
  const [sent, setSent] = useState(false);

  const submit = async () => {
    if (subject.trim().length < 2 || details.trim().length < 5) {
      toast({ title: "أكمل الموضوع والتفاصيل", description: "نحتاج تفاصيل كافية لمتابعة طلبك.", variant: "destructive" });
      return;
    }
    try {
      await createReport.mutateAsync({ data: { reportType, subject: subject.trim(), details: details.trim(), imageUrl } });
      trackEvent("contact_report_submitted", { report_type: reportType, has_image: Boolean(imageUrl) });
      setSent(true);
      setSubject("");
      setDetails("");
      setImageUrl(undefined);
      toast({ title: "تم إرسال طلبك", description: "شكرًا لمساعدتنا على تحسين سيت منيو." });
    } catch (error) {
      toast({ title: "تعذر إرسال الطلب", description: error instanceof Error ? error.message : "حاول مرة أخرى.", variant: "destructive" });
    }
  };

  return (
    <div data-testid="contact-page" className="min-h-screen bg-[#f8f8f8] text-gray-900 opacity-100" dir={direction}>
      <section data-testid="contact-banner" className="overflow-hidden rounded-b-[2rem] bg-gradient-to-br from-primary via-primary/90 to-primary/80 px-5 py-10 text-white sm:px-9">
        <div className="mx-auto max-w-4xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold backdrop-blur"><Sparkles className="h-3.5 w-3.5" /> نسعد بتواصلك</div>
          <h1 className="max-w-xl text-3xl font-black leading-tight sm:text-4xl">كيف يمكننا مساعدتك؟</h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-white/90">يمكنك إرسال بلاغ أو شكوى أو اقتراح مباشرة لفريق سيت منيو. نطلب التحقق من رقم الجوال لحماية المنصة ومتابعة الطلبات بشكل موثوق.</p>
        </div>
      </section>

      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
        <div className="grid gap-3 md:grid-cols-3">
          {cards.map((card) => {
            const Icon = card.icon;
            const selected = reportType === card.type;
            return <button key={card.type} data-testid={`button-contact-${card.type}`} aria-pressed={selected} type="button" onClick={() => { setReportType(card.type); setSent(false); }} className={`rounded-2xl border bg-white p-4 text-start text-gray-900 shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${selected ? "border-primary ring-2 ring-primary/15" : "border-gray-200 hover:border-primary/30"}`}>
              <span className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl ${card.tone}`}><Icon className="h-5 w-5" /></span>
              <h2 className="font-black text-sm">{card.title}</h2>
              <p className="mt-1 text-xs leading-5 text-gray-700">{card.description}</p>
            </button>;
          })}
        </div>

        {sent ? (
          <div className="mt-6 rounded-[1.5rem] bg-white p-8 text-center shadow-sm">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"><CheckCircle2 className="h-8 w-8" /></div>
            <h2 className="mt-4 text-xl font-black">وصل طلبك بنجاح</h2>
            <p className="mt-2 text-sm text-muted-foreground">شكرًا لك. سيطّلع فريقنا على التفاصيل ويتخذ الإجراء المناسب.</p>
            <button onClick={() => setSent(false)} className="mt-5 h-11 rounded-xl bg-primary px-6 text-sm font-black text-white">إرسال طلب آخر</button>
          </div>
        ) : (
          <form data-testid="contact-form" className="mt-6 rounded-[1.5rem] bg-white p-5 text-gray-900 shadow-sm sm:p-7" onSubmit={(event) => { event.preventDefault(); requireVerification(submit, "تحقق من رقم جوالك لإرسال البلاغات والاقتراحات."); }}>
            <div className="mb-5 flex items-center gap-3 border-b pb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Send className="h-5 w-5" /></div>
              <div><h2 className="font-black">أرسل لنا التفاصيل</h2><p className="text-xs text-gray-700">{isVerified ? "رقم جوالك موثّق ويمكنك الإرسال." : "سيُطلب منك التحقق برقم الجوال قبل الإرسال."}</p></div>
            </div>
            <div className="space-y-4">
              <label className="block"><span className="mb-1.5 block text-sm font-bold">الموضوع</span><input value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={120} placeholder="اكتب عنوانًا مختصرًا" className="h-11 w-full rounded-xl border border-gray-200 px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" /></label>
              <label className="block"><span className="mb-1.5 block text-sm font-bold">التفاصيل</span><textarea value={details} onChange={(event) => setDetails(event.target.value)} maxLength={3000} rows={6} placeholder="اشرح لنا ما حدث أو ما تقترحه…" className="w-full resize-none rounded-xl border border-gray-200 p-3 text-sm leading-6 outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" /></label>
              {reportType === "content_violation" && <div><p className="mb-2 text-sm font-bold">صورة توضيحية <span className="font-normal text-muted-foreground">(اختياري)</span></p><ImageUploadButton existingUrl={imageUrl} onUploaded={setImageUrl} onRemove={() => setImageUrl(undefined)} label="أرفق صورة للبلاغ" maxWidth={1600} maxHeight={1600} /></div>}
              <button disabled={createReport.isPending} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-black text-white shadow-sm shadow-primary/25 transition hover:bg-primary/90 disabled:opacity-50"><Send className="h-4 w-4" /> {createReport.isPending ? "جارٍ الإرسال…" : "إرسال الطلب"}</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}