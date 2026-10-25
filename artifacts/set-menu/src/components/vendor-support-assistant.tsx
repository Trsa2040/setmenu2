import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { MessageCircleQuestion, Minus, RotateCcw, Send, Trash2, X, Languages } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useLanguage, type AppLanguage } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Role = "user" | "assistant";
interface ChatMessage { role: Role; content: string }
interface ChatResponse { reply: string; knowledgeUpdatedAt: string; branchCount: number; menuItemCount: number }

const MAX_MESSAGES = 40;
const API_BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const L = {
  ar: {
    title: "مساعد الدعم",
    subtitle: "إجابات حول حسابك ومنشآتك",
    open: "فتح مساعد الدعم",
    minimize: "تصغير",
    close: "إغلاق",
    clear: "مسح المحادثة",
    switchLang: "English",
    switchLangLabel: "Switch assistant language to English",
    placeholder: "اكتب سؤالك... (Enter للإرسال، Shift+Enter لسطر جديد)",
    send: "إرسال",
    thinking: "يقرأ بيانات حسابك...",
    retry: "إعادة المحاولة",
    error: "تعذّر الحصول على رد.",
    disclosure: "يقرأ المساعد بيانات حسابك الحالية مع كل سؤال، وقد يخطئ. تحقق من المعلومات المهمة. الاشتراكات حاليًا مجانية ولا توجد فاتورة اشتراك شهرية.",
    empty: "كيف يمكنني مساعدتك اليوم؟",
    context: (b: number, m: number, d: string) => `السياق: ${b} منشأة، ${m} صنف — محدّث ${d}`,
    chips: [
      { label: "الفواتير", q: "متى تصدر الفاتورة؟ وهل اشتراكي مجاني؟" },
      { label: "الملفات الإلزامية", q: "ما الملفات الإلزامية المطلوبة وهل ينقصني شيء؟" },
      { label: "الخرائط", q: "كيف أضبط موقع منشأتي على الخريطة؟" },
      { label: "المنيو", q: "كيف أضيف أو أعدّل أصناف المنيو؟" },
      { label: "حالة الفرع", q: "ما حالة اعتماد فروعي حاليًا؟" },
    ],
  },
  en: {
    title: "Support assistant",
    subtitle: "Answers about your account and venues",
    open: "Open support assistant",
    minimize: "Minimize",
    close: "Close",
    clear: "Clear chat",
    switchLang: "عربي",
    switchLangLabel: "تغيير لغة المساعد إلى العربية",
    placeholder: "Type your question... (Enter to send, Shift+Enter for new line)",
    send: "Send",
    thinking: "Reading your account data...",
    retry: "Retry",
    error: "Could not get a reply.",
    disclosure: "The assistant reads your current account data with each question and may make mistakes. Verify important details. Subscriptions are currently free; there is no monthly subscription invoice.",
    empty: "How can I help you today?",
    context: (b: number, m: number, d: string) => `Context: ${b} venue(s), ${m} item(s) — updated ${d}`,
    chips: [
      { label: "Invoices", q: "When are invoices issued, and is my subscription free?" },
      { label: "Mandatory files", q: "Which mandatory files are required, and am I missing any?" },
      { label: "Maps", q: "How do I set my venue location on the map?" },
      { label: "Menu", q: "How do I add or edit menu items?" },
      { label: "Branch status", q: "What is the current approval status of my branches?" },
    ],
  },
} as const;

/** Convert Arabic-Indic / Persian digits to Western digits. */
function westernDigits(s: string) {
  return s
    .replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (c) => String(c.charCodeAt(0) - 0x06f0));
}

/** Plain text only: strip control chars and any tag-like markup. Rendered as text nodes, never HTML. */
function sanitize(s: string) {
  return westernDigits(String(s ?? ""))
    .replace(/<[^>]*>/g, "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
}

function storageKey(userId: number, branchId: number | null) {
  return `setmenu_support_chat:${userId}:${branchId ?? "all"}`;
}

function loadHistory(key: string): ChatMessage[] {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((m): m is ChatMessage => !!m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .map((m) => ({ role: m.role, content: sanitize(m.content) }))
      .slice(-MAX_MESSAGES);
  } catch {
    return [];
  }
}

function purgeOtherAccounts(userId: number) {
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const k = sessionStorage.key(i);
      if (k?.startsWith("setmenu_support_chat:") && !k.startsWith(`setmenu_support_chat:${userId}:`)) sessionStorage.removeItem(k);
    }
  } catch { /* ignore */ }
}

export function VendorSupportAssistant() {
  const { user, activeBranchId } = useAuth();
  if (!user) return null;
  return <AssistantInner key={`${user.id}:${activeBranchId ?? "all"}`} userId={user.id} branchId={activeBranchId} />;
}

function AssistantInner({ userId, branchId }: { userId: number; branchId: number | null }) {
  const { language, setLanguage } = useLanguage();
  const lang: AppLanguage = language;
  const s = L[lang];
  const key = storageKey(userId, branchId);
  const openKey = `${key}:open`;

  const [open, setOpen] = useState(() => { try { return sessionStorage.getItem(openKey) === "1"; } catch { return false; } });
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadHistory(key));
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [meta, setMeta] = useState<{ b: number; m: number; d: string } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const reqIdRef = useRef(0);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);

  useEffect(() => { purgeOtherAccounts(userId); }, [userId]);
  useEffect(() => () => { abortRef.current?.abort(); }, []);
  useEffect(() => {
    try { sessionStorage.setItem(key, JSON.stringify(messages.slice(-MAX_MESSAGES))); } catch { /* ignore */ }
  }, [key, messages]);
  useEffect(() => { try { sessionStorage.setItem(openKey, open ? "1" : "0"); } catch { /* ignore */ } }, [openKey, open]);
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, loading, error, open]);
  useEffect(() => { if (open) inputRef.current?.focus(); }, [open]);

  const minimize = useCallback(() => { setOpen(false); requestAnimationFrame(() => launcherRef.current?.focus()); }, []);

  const send = useCallback(async (text: string, base?: ChatMessage[]) => {
    const content = sanitize(text).slice(0, 2000);
    if (!content || loading) return;
    const history = (base ?? messages).slice(-MAX_MESSAGES);
    const next = [...history, { role: "user" as const, content }].slice(-MAX_MESSAGES);
    setMessages(next);
    setInput("");
    setError(null);
    setFailed(null);
    setLoading(true);
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const id = ++reqIdRef.current;
    try {
      const res = await fetch(`${API_BASE}/api/owner/support/chat`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        signal: ctrl.signal,
        body: JSON.stringify({
          message: content, language: lang, ...(branchId ? { branchId } : {}),
          history: history.slice(-12).map(({ role, content: previous }) => ({ role, content: previous.slice(0, 1800) })),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<ChatResponse> & { error?: string };
      if (id !== reqIdRef.current) return;
      if (!res.ok || typeof data.reply !== "string") throw new Error(sanitize(data.error ?? "") || s.error);
      setMessages((cur) => [...cur, { role: "assistant" as const, content: sanitize(data.reply!) }].slice(-MAX_MESSAGES));
      if (typeof data.branchCount === "number") {
        const d = data.knowledgeUpdatedAt ? new Date(data.knowledgeUpdatedAt) : null;
        const ds = d && !isNaN(d.getTime())
          ? d.toLocaleString(lang === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", { dateStyle: "short", timeStyle: "short" })
          : "";
        setMeta({ b: data.branchCount, m: data.menuItemCount ?? 0, d: westernDigits(ds) });
      }
    } catch (e) {
      if (ctrl.signal.aborted || id !== reqIdRef.current) return;
      setError(e instanceof Error && e.message ? sanitize(e.message) : s.error);
      setFailed(content);
      setMessages((cur) => cur.slice(0, -1));
      setInput(content);
    } finally {
      if (id === reqIdRef.current) setLoading(false);
    }
  }, [loading, messages, lang, branchId, s.error]);

  const clear = () => {
    abortRef.current?.abort();
    reqIdRef.current++;
    setLoading(false);
    setMessages([]);
    setError(null);
    setFailed(null);
    setInput("");
    setMeta(null);
    try { sessionStorage.removeItem(key); } catch { /* ignore */ }
    inputRef.current?.focus();
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(input); }
  };

  const dir = lang === "ar" ? "rtl" : "ltr";

  return (
    <div data-no-translate translate="no" dir={dir} lang={lang}
      className="fixed z-[60] bottom-[max(1rem,env(safe-area-inset-bottom))] end-4 sm:end-6 flex flex-col items-end gap-3 pointer-events-none">
      {open && (
        <section role="dialog" aria-modal="false" aria-labelledby="vsa-title"
          onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); minimize(); } }}
          data-testid="panel-support-assistant"
          className="pointer-events-auto flex flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-[0_24px_60px_-20px_hsl(var(--primary)/0.45)] w-[calc(100vw-2rem)] sm:w-[400px] h-[min(620px,calc(100dvh-6.5rem))] animate-in fade-in slide-in-from-bottom-4 duration-200">
          <header className="flex items-start gap-3 bg-primary/10 px-4 py-3 border-b border-border">
            <div className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
              <MessageCircleQuestion className="h-5 w-5" aria-hidden />
            </div>
            <div className="min-w-0 flex-1">
              <h2 id="vsa-title" className="text-sm font-black">{s.title}</h2>
              <p className="text-xs text-muted-foreground truncate">{s.subtitle}</p>
            </div>
            <div className="flex items-center gap-0.5">
              <IconBtn label={s.switchLangLabel} onClick={() => setLanguage(lang === "ar" ? "en" : "ar")} testId="button-assistant-language">
                <Languages className="h-4 w-4" aria-hidden /><span className="text-[11px] font-bold">{s.switchLang}</span>
              </IconBtn>
              <IconBtn label={s.clear} onClick={clear} disabled={!messages.length && !error && !loading} testId="button-assistant-clear"><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
              <IconBtn label={s.minimize} onClick={minimize} testId="button-assistant-minimize"><Minus className="h-4 w-4" aria-hidden /></IconBtn>
            </div>
          </header>

          <div ref={listRef} className="flex-1 overflow-y-auto overscroll-contain px-4 py-3 space-y-3" aria-live="polite" aria-busy={loading} data-testid="list-assistant-messages">
            <p className="rounded-xl border border-dashed border-primary/40 bg-primary/5 px-3 py-2 text-[11.5px] leading-relaxed text-muted-foreground">{s.disclosure}</p>
            {!messages.length && !loading && (
              <div className="pt-4 text-center">
                <p className="text-sm font-bold">{s.empty}</p>
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={cn("flex", m.role === "user" ? "justify-start" : "justify-end")}>
                <div data-testid={`text-assistant-message-${i}`}
                  className={cn("max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm leading-relaxed",
                    m.role === "user" ? "bg-primary text-primary-foreground rounded-es-md" : "bg-muted text-foreground rounded-ee-md")}
                  dir="auto">{m.content}</div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-end" role="status">
                <div className="flex items-center gap-2 rounded-2xl rounded-ee-md bg-muted px-3.5 py-2.5 text-xs text-muted-foreground">
                  <span className="flex gap-1" aria-hidden>
                    {[0, 150, 300].map((d) => <span key={d} className="h-1.5 w-1.5 rounded-full bg-primary animate-bounce" style={{ animationDelay: `${d}ms` }} />)}
                  </span>
                  {s.thinking}
                </div>
              </div>
            )}
            {error && (
              <div role="alert" className="flex items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive" data-testid="status-assistant-error">
                <span dir="auto">{error}</span>
                {failed && (
                  <button type="button" onClick={() => { setInput(""); void send(failed); }} data-testid="button-assistant-retry"
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-destructive px-2 py-1 font-bold text-destructive-foreground hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <RotateCcw className="h-3 w-3" aria-hidden />{s.retry}
                  </button>
                )}
              </div>
            )}
            {meta && <p className="text-center text-[10.5px] text-muted-foreground" data-testid="text-assistant-context">{s.context(meta.b, meta.m, meta.d)}</p>}
          </div>

          <div className="flex gap-1.5 overflow-x-auto px-3 pt-2 pb-1 border-t border-border [scrollbar-width:none]">
            {s.chips.map((c) => (
              <button key={c.label} type="button" disabled={loading} onClick={() => void send(c.q)} data-testid={`button-assistant-chip-${c.label}`}
                className="shrink-0 rounded-full border border-primary/40 bg-background px-3 py-1 text-xs font-semibold text-foreground transition hover:bg-primary/10 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {c.label}
              </button>
            ))}
          </div>

          <form className="flex items-end gap-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]" onSubmit={(e) => { e.preventDefault(); void send(input); }}>
            <textarea ref={inputRef} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={onKey}
              rows={1} maxLength={2000} aria-label={s.placeholder} placeholder={s.placeholder} dir="auto"
              data-testid="input-assistant-message"
              className="max-h-32 min-h-[42px] flex-1 resize-none rounded-xl border border-input bg-background px-3 py-2.5 text-sm placeholder:text-muted-foreground/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            <button type="submit" disabled={loading || !input.trim()} aria-label={s.send} data-testid="button-assistant-send"
              className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground transition hover:opacity-90 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Send className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
            </button>
          </form>
        </section>
      )}

      <button ref={launcherRef} type="button" onClick={() => (open ? minimize() : setOpen(true))}
        aria-expanded={open} aria-label={open ? s.minimize : s.open} data-testid="button-assistant-toggle"
        className="pointer-events-auto relative grid h-14 w-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30 transition-transform hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/50">
        {open ? <X className="h-6 w-6" aria-hidden /> : <MessageCircleQuestion className="h-6 w-6" aria-hidden />}
        {!open && messages.length > 0 && <span className="absolute -top-0.5 -end-0.5 h-3.5 w-3.5 rounded-full border-2 border-card bg-foreground" aria-hidden />}
      </button>
    </div>
  );
}

function IconBtn({ label, onClick, children, disabled, testId }: { label: string; onClick: () => void; children: React.ReactNode; disabled?: boolean; testId: string }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} data-testid={testId}
      className="inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-lg px-1.5 text-muted-foreground transition hover:bg-background hover:text-foreground disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      {children}
    </button>
  );
}
