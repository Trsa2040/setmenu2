import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { AlertTriangle, CheckCircle2, Eye, EyeOff, Loader2, Lock, MailCheck, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { PasswordWhitespaceHint } from "@/components/password-whitespace-hint";

const inputCls = "w-full h-11 rounded-xl border bg-background px-4 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30";

type ConfirmationState = "idle" | "checking" | "verified" | "invalid";

export default function VerifyEmailPage() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const [params] = useState(() => new URLSearchParams(window.location.search));
  const [email, setEmail] = useState(() => params.get("email") ?? "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [credentialsRejected, setCredentialsRejected] = useState(false);
  const [state, setState] = useState<ConfirmationState>(params.get("token") ? "checking" : "idle");
  const [message, setMessage] = useState("");
  const [deliveryFeedback, setDeliveryFeedback] = useState(() =>
    params.get("registration") === "pending"
      ? { failed: true, text: "تم إنشاء حسابك وحفظ طلب التسجيل بنجاح، لكن لم تؤكد خدمة البريد إرسال رابط التفعيل. لا تعِد التسجيل. إذا وصلك رابط، افتحه؛ ويمكنك طلب رابط جديد أدناه." }
      : params.get("registration") === "sent"
        ? { failed: false, text: "تم إنشاء حسابك بنجاح وإرسال رابط التحقق إلى بريدك الإلكتروني. راجع صندوق الوارد والبريد غير المرغوب فيه." }
        : null,
  );

  useEffect(() => {
    const token = params.get("token");
    if (!token) return;

    const confirm = async () => {
      try {
        const response = await fetch("/api/auth/verify-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
        const data = await response.json() as { message?: string; error?: string };
        if (!response.ok) {
          setState("invalid");
          setMessage(data.error ?? "تعذر تأكيد البريد الإلكتروني.");
          return;
        }
        setState("verified");
        setMessage(data.message ?? "تم تأكيد بريدك الإلكتروني بنجاح.");
        window.history.replaceState({}, "", `${import.meta.env.BASE_URL}vendor/verify-email`);
      } catch {
        setState("invalid");
        setMessage("تعذر الاتصال بالخادم. حاول فتح الرابط مرة أخرى.");
      }
    };
    void confirm();
  }, [params]);

  const resend = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!email.trim() || !password) {
      toast({ title: "أدخل البريد الإلكتروني وكلمة المرور", variant: "destructive" });
      return;
    }
    setIsResending(true);
    setCredentialsRejected(false);
    try {
      const response = await fetch("/api/auth/resend-email-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      });
      const data = await response.json() as {
        message?: string;
        error?: string;
        verified?: boolean;
        retryAfterSeconds?: number;
        code?: string;
      };
      if (!response.ok) {
        setCredentialsRejected(response.status === 401 && data.code === "INVALID_CREDENTIALS");
        setDeliveryFeedback({
          failed: true,
          text: `${data.error ?? "تعذر إرسال الرابط. حاول لاحقًا."}${
            data.retryAfterSeconds && data.retryAfterSeconds > 0
              ? ` يمكنك المحاولة بعد ${data.retryAfterSeconds} ثانية.`
              : response.status === 503
                ? " حسابك محفوظ؛ لا يلزم حذفه أو إعادة التسجيل. يمكنك استخدام الرابط السابق إذا وصلك وما زال صالحًا."
                : ""
          }`,
        });
        return;
      }
      setPassword("");
      if (data.verified) {
        setState("verified");
        setMessage(data.message ?? "بريدك الإلكتروني مؤكد بالفعل.");
      } else {
        setDeliveryFeedback({ failed: false, text: data.message ?? "أرسلنا رابط تحقق جديدًا إلى بريدك الإلكتروني." });
      }
    } catch {
      setDeliveryFeedback({ failed: true, text: "تعذر الاتصال بالخادم. حاول لاحقًا؛ لا تعِد تسجيل حسابك." });
    } finally {
      setIsResending(false);
    }
  };

  if (state === "checking") {
    return <div className="min-h-[65dvh] flex items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> جارٍ تأكيد بريدك الإلكتروني...</div>;
  }

  return (
    <div className="min-h-[78dvh] flex items-center justify-center px-4 py-10" dir="rtl">
      <Card className="w-full max-w-md rounded-[1.5rem] border-border/60 shadow-sm">
        <CardHeader className="text-center space-y-3 pt-7">
          <div className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${state === "verified" ? "bg-emerald-100 text-emerald-600" : state === "invalid" ? "bg-amber-100 text-amber-700" : "bg-primary/10 text-primary"}`}>
            {state === "verified" ? <CheckCircle2 className="h-7 w-7" /> : state === "invalid" ? <AlertTriangle className="h-7 w-7" /> : <MailCheck className="h-7 w-7" />}
          </div>
          <CardTitle className="text-xl font-black">
            {state === "verified" ? "تم تأكيد البريد الإلكتروني" : state === "invalid" ? "تعذر تأكيد البريد" : "تأكيد البريد الإلكتروني"}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5 px-6 pb-7">
          {state === "verified" ? (
            <>
              <p className="text-center text-sm leading-6 text-muted-foreground">{message}</p>
               <Button className="w-full h-11 rounded-xl font-bold" onClick={() => navigate("/")}>العودة إلى الصفحة الرئيسية</Button>
            </>
          ) : (
            <>
              <p className="text-center text-sm leading-6 text-muted-foreground">
                {state === "invalid" ? message : "راجع بريدك الإلكتروني وافتح رابط التحقق لإكمال تفعيل حسابك."}
              </p>
              {deliveryFeedback && (
                <p role={deliveryFeedback.failed ? "alert" : "status"} className={`rounded-xl border p-3 text-sm leading-6 ${deliveryFeedback.failed ? "border-amber-200 bg-amber-50 text-amber-900" : "border-emerald-200 bg-emerald-50 text-emerald-900"}`}>
                  {deliveryFeedback.text}
                </p>
              )}
              <div className="border-t pt-5">
                <h2 className="mb-3 text-sm font-black">لم يصلك الرابط؟</h2>
                <form onSubmit={(event) => { void resend(event); }} className="space-y-3">
                  <input
                    className={inputCls}
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    autoComplete="email"
                    maxLength={254}
                    dir="ltr"
                  />
                  <div className="relative">
                    <Lock className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      className={`${inputCls} px-10`}
                      type={showPassword ? "text" : "password"}
                      placeholder="كلمة المرور"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      autoComplete="current-password"
                      maxLength={128}
                      dir="ltr"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((current) => !current)}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <PasswordWhitespaceHint password={password} />
                  {credentialsRejected && (
                    <p role="alert" className="text-xs leading-5 text-destructive">
                      تحقق من لغة لوحة المفاتيح والأحرف الكبيرة والمسافات. إذا لم تعد تعرف كلمة المرور المحفوظة، اطلب من إدارة المنصة إعادة تعيينها؛ لا يلزم حذف حسابك أو إعادة التسجيل.
                    </p>
                  )}
                  <Button type="submit" variant="outline" className="w-full h-11 rounded-xl font-bold" disabled={isResending}>
                    {isResending ? <><Loader2 className="ml-2 h-4 w-4 animate-spin" /> جارٍ الإرسال...</> : <><RotateCw className="ml-2 h-4 w-4" /> إرسال رابط جديد</>}
                  </Button>
                </form>
              </div>
              <p className="text-center text-xs text-muted-foreground">للحماية، تحتاج إلى إدخال كلمة مرور الحساب قبل طلب رابط جديد.</p>
            </>
          )}
          <Link href="/vendor/login" className="block text-center text-sm text-muted-foreground hover:text-foreground">← العودة إلى تسجيل الدخول</Link>
        </CardContent>
      </Card>
    </div>
  );
}