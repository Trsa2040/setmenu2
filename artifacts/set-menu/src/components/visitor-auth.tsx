import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetVisitorMeQueryKey,
  getListVisitorFavoritesQueryKey,
  useGetVisitorMe,
  useRequestVisitorOtp,
  useVerifyVisitorOtp,
} from "@workspace/api-client-react";
import { Loader2, MessageSquareText, ShieldCheck, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

type VisitorAuthContextValue = {
  isVerified: boolean;
  phone?: string;
  requireVerification: (action: () => void | Promise<void>, message?: string) => void;
};

const VisitorAuthContext = createContext<VisitorAuthContextValue | null>(null);

export function useVisitorAuth() {
  const context = useContext(VisitorAuthContext);
  if (!context) throw new Error("useVisitorAuth must be used inside VisitorAuthProvider");
  return context;
}

export function VisitorAuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const visitor = useGetVisitorMe({ query: { queryKey: getGetVisitorMeQueryKey(), retry: false, staleTime: 5 * 60 * 1000 } });
  const requestOtp = useRequestVisitorOtp();
  const verifyOtp = useVerifyVisitorOtp();
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [pendingAction, setPendingAction] = useState<(() => void | Promise<void>) | null>(null);
  const [actionMessage, setActionMessage] = useState("يلزم التحقق من رقم جوالك لإكمال هذا الإجراء.");

  const requireVerification = useCallback((action: () => void | Promise<void>, message?: string) => {
    if (visitor.data) {
      void action();
      return;
    }
    setPendingAction(() => action);
    setActionMessage(message ?? "يلزم التحقق من رقم جوالك لإكمال هذا الإجراء.");
    setOpen(true);
  }, [visitor.data]);

  const requestCode = async () => {
    try {
      await requestOtp.mutateAsync({ data: { phone } });
      setStep("code");
      setCode("");
      toast({ title: "تم إرسال رمز التحقق", description: "تحقق من رسائلك النصية." });
    } catch (error) {
      toast({ title: "تعذر إرسال الرمز", description: error instanceof Error ? error.message : "حاول مرة أخرى.", variant: "destructive" });
    }
  };

  const verifyCode = async () => {
    try {
      await verifyOtp.mutateAsync({ data: { phone, code } });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getGetVisitorMeQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getListVisitorFavoritesQueryKey() }),
      ]);
      setOpen(false);
      const action = pendingAction;
      setPendingAction(null);
      if (action) await action();
      toast({ title: "تم التحقق من رقم الجوال بنجاح" });
    } catch (error) {
      toast({ title: "تعذر التحقق من الرمز", description: error instanceof Error ? error.message : "تحقق من الرمز وحاول مرة أخرى.", variant: "destructive" });
    }
  };

  const close = () => {
    if (requestOtp.isPending || verifyOtp.isPending) return;
    setOpen(false);
    setPendingAction(null);
    setStep("phone");
    setCode("");
  };

  return (
    <VisitorAuthContext.Provider value={{ isVerified: !!visitor.data, phone: visitor.data?.phone, requireVerification }}>
      {children}
      {open && (
        <div className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4" dir="rtl" role="dialog" aria-modal="true" aria-labelledby="visitor-otp-title">
          <div className="w-full max-w-md rounded-t-[2rem] sm:rounded-[2rem] bg-white px-6 py-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary"><ShieldCheck className="h-5 w-5" /></div>
                <div>
                  <h2 id="visitor-otp-title" className="font-black text-lg">{step === "phone" ? "تحقق من رقم الجوال" : "أدخل رمز التحقق"}</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">{actionMessage}</p>
                </div>
              </div>
              <button type="button" onClick={close} className="flex h-8 w-8 items-center justify-center rounded-full bg-muted text-muted-foreground hover:bg-muted/70" aria-label="إغلاق"><X className="h-4 w-4" /></button>
            </div>

            {step === "phone" ? (
              <form className="mt-6 space-y-4" onSubmit={(event) => { event.preventDefault(); void requestCode(); }}>
                <label className="block">
                  <span className="mb-2 block text-sm font-bold">رقم الجوال السعودي</span>
                  <div className="flex overflow-hidden rounded-2xl border border-gray-200 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15">
                    <span className="flex items-center bg-gray-50 px-3 text-sm font-bold text-muted-foreground" dir="ltr">+966</span>
                    <input
                      autoFocus
                      inputMode="numeric"
                      autoComplete="tel"
                      placeholder="05xxxxxxxx"
                      value={phone}
                      onChange={(event) => setPhone(event.target.value.replace(/[^\d+]/g, "").slice(0, 13))}
                      className="h-12 min-w-0 flex-1 px-3 text-left font-bold outline-none"
                      dir="ltr"
                    />
                  </div>
                </label>
                <button disabled={requestOtp.isPending || !/^(05\d{8}|\+9665\d{8})$/.test(phone)} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-primary font-black text-white shadow-sm shadow-primary/30 transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50">
                  {requestOtp.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : <MessageSquareText className="h-5 w-5" />}
                  إرسال الرمز
                </button>
              </form>
            ) : (
              <form className="mt-6 space-y-4" onSubmit={(event) => { event.preventDefault(); void verifyCode(); }}>
                <p className="rounded-xl bg-muted/50 px-3 py-2 text-center text-xs text-muted-foreground">أرسلنا رمزًا من 6 أرقام إلى <span dir="ltr" className="font-bold">{phone}</span></p>
                <input
                  autoFocus
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="h-14 w-full rounded-2xl border border-gray-200 text-center text-2xl font-black tracking-[0.5em] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                  dir="ltr"
                  placeholder="••••••"
                />
                <button disabled={verifyOtp.isPending || code.length !== 6} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-primary font-black text-white shadow-sm shadow-primary/30 transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50">
                  {verifyOtp.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : <ShieldCheck className="h-5 w-5" />}
                  تحقق وإكمال الإجراء
                </button>
                <button type="button" onClick={() => { setStep("phone"); setCode(""); }} className="w-full text-sm font-bold text-primary hover:underline">تعديل رقم الجوال أو إعادة إرسال الرمز</button>
              </form>
            )}
          </div>
        </div>
      )}
    </VisitorAuthContext.Provider>
  );
}