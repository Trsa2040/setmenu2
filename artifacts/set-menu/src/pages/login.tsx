import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Eye, EyeOff, Store } from "lucide-react";
import { Link } from "wouter";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n";
import { PasswordWhitespaceHint } from "@/components/password-whitespace-hint";
import { trackEvent } from "@/lib/analytics";

const inputCls = "w-full h-11 rounded-xl border bg-background px-4 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30";

export default function LoginPage() {
  const { t, language } = useLanguage();
  const { login, user, loading } = useAuth();
  const [, navigate] = useLocation();
  const { toast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && user) navigate("/vendor");
  }, [loading, user, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      toast({ title: t("يرجى إدخال البريد الإلكتروني وكلمة المرور"), variant: "destructive" });
      return;
    }
    setSubmitting(true);
    try {
      const result = await login(email, password);
      if (result.error) {
        if (result.code === "EMAIL_NOT_VERIFIED") {
          navigate(`/vendor/verify-email?email=${encodeURIComponent(email.trim().toLowerCase())}`);
          return;
        }
        toast({ title: result.error, variant: "destructive" });
        return;
      }
      trackEvent("owner_logged_in", { source: "login_page" });
      navigate("/vendor");
    } catch {
      toast({ title: language === "en" ? "Could not connect to the server" : "تعذر الاتصال بالخادم", description: language === "en" ? "Check your connection before retrying." : "تحقق من الاتصال قبل المحاولة مجددًا.", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[85dvh] flex flex-col items-center justify-center px-4 animate-in fade-in duration-500">
      <div className="w-full max-w-sm space-y-6">

        {/* Logo / Brand */}
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto">
            <Store className="h-7 w-7 text-primary" />
          </div>
          <h1 className="text-2xl font-black">{t("لوحة تحكم المنشأة")}</h1>
          <p className="text-sm text-muted-foreground">{t("سجّل دخولك لإدارة منشأتك على سيت منيو")}</p>
        </div>

        {/* Form Card */}
        <Card className="rounded-[1.5rem] border-border/60 shadow-sm">
          <CardHeader className="pb-2 pt-6 px-6">
            <CardTitle className="text-base font-black">{t("تسجيل الدخول")}</CardTitle>
          </CardHeader>
          <CardContent className="px-6 pb-6">
            <form onSubmit={(e) => { void handleSubmit(e); }} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-muted-foreground">{t("البريد الإلكتروني")}</label>
                <input
                  className={inputCls}
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  maxLength={254}
                  dir="ltr"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-muted-foreground">{t("كلمة المرور")}</label>
                <div className="relative">
                  <input
                    className={cn(inputCls, "pl-10")}
                    type={showPass ? "text" : "password"}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    maxLength={128}
                    dir="ltr"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    tabIndex={-1}
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <PasswordWhitespaceHint password={password} />
              <Button
                type="submit"
                disabled={submitting || loading}
                className="w-full h-11 rounded-xl font-bold text-base shadow-lg shadow-primary/25 mt-2"
              >
                {submitting ? (
                  <><Loader2 className="h-4 w-4 animate-spin ml-2" />{t("جاري الدخول...")}</>
                ) : (
                  t("دخول")
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Register link */}
        <p className="text-center text-sm text-muted-foreground">
          {t("ليس لديك حساب؟")}{" "}
          <Link href="/vendor/register" className="text-primary font-bold hover:underline">
            {t("سجّل منشأتك")}
          </Link>
        </p>

        <div className="text-center">
          <Link href="/" className="text-xs text-muted-foreground hover:text-foreground">
            {t("← العودة للتطبيق")}
          </Link>
        </div>
      </div>
    </div>
  );
}
